import { describe, it, expect, vi, afterEach } from "vitest";
import { matrix, execute, summary, operations, modes } from "../src/research/runner.js";
import {
    loadDatasets,
    verifyChecksum,
    datasets,
    mapping,
    formats,
    options
} from "../src/research/datasets.js";
import { identify, metadata, serialize } from "../src/research/export.js";
import { compareResults } from "../src/research/consistency.js";
import { apiRequest } from "../src/api/apiClient.js";

vi.mock("../src/api/apiClient.js", () => ({ apiRequest: vi.fn() }));
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    apiRequest.mockReset();
});

const config = { datasetIds: ["D1"], operations, modes, warmups: 0, repetitions: 1 };
const data = {
    info: {
        datasetId: "D1",
        datasetChecksum: "abc",
        rowCount: 1000,
        calendarDays: 365,
        customerCount: 200
    },
    validation: { secret: "private" },
    rows: [{ Amount: "private" }],
    columns: ["Amount"]
};
const experiment = identify("test-01");
const services = { token: "private-token", shouldStop: () => false };
const eda = {
    totalRevenue: "100.00",
    averageOrderValue: "50.00",
    numberOfOrders: 2,
    uniqueCustomers: 2,
    dailySales: [{ date: "2025-01-01", revenue: 100 }],
    monthlySales: [{ month: "2025-01", revenue: 100 }],
    salesByCategory: [{ category: "A", revenue: 100 }],
    dailySalesByCategory: [{ date: "2025-01-01", category: "A", revenue: 100 }],
    monthlySalesByCategory: [{ month: "2025-01", category: "A", revenue: 100 }]
};
const points = Array.from({ length: 7 }, (_, i) => ({
    date: "2026-01-0" + (i + 1),
    predictedRevenue: 12.34
}));
const scores = {
    regression: { metrics: { mae: 1, rmse: 2 } },
    naive: { metrics: { mae: 3, rmse: 4 } }
};
const forecast = {
    evaluation: { validation: scores, test: scores },
    finalForecast: { regression: points, naive: points }
};
const segmentation = {
    settings: { k: 3 },
    clusterSizes: [1, 1, 1],
    customers: [0, 1, 2].map((cluster) => ({ customerId: "C" + cluster, cluster })),
    centroids: [
        [1, 2, 3],
        [2, 3, 4],
        [4, 5, 6]
    ],
    metrics: { converged: true, silhouetteScore: 0.75, inertia: 2 }
};
const outputs = { eda, forecast, segmentation };
const client = async (type) => ({
    result: type === "CALCULATE_EDA" ? eda : outputs,
    metrics: {
        operationComputeMs: 3,
        computationMs: 9,
        totalTimeMs: 10,
        preparationMs: type === "CALCULATE_EDA" ? null : 5
    }
});
const run = (settings = {}, extra = {}) =>
    execute(matrix({ ...config, ...settings }), [data], experiment, {
        ...services,
        runTask: client,
        ...extra
    });

describe("research runs", () => {
    it.each([89999, 90000, 90001])(
        "classifies elapsed latency %i even if the timer did not fire",
        async (latency) => {
            vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValueOnce(latency);
            const [row] = await run({ operations: ["eda"], modes: ["client"] });
            expect(row).toMatchObject({
                operationLatencyMs: latency,
                operationComputeMs: 3,
                computationMs: 9,
                status: latency < 90000 ? "success" : "incomplete",
                errorCategory: latency < 90000 ? null : "timeout"
            });
        }
    );
    it("builds a stable matrix with alternating paired modes and separate warm-ups", () => {
        const all = {
            ...config,
            datasetIds: datasets.map((x) => x.id),
            warmups: 2,
            repetitions: 5
        };
        const plan = matrix(all);
        expect(plan).toHaveLength(210);
        expect(plan).toEqual(matrix({ ...all, datasetIds: [...all.datasetIds].reverse() }));
        expect(summary(plan)).toMatchObject({ measured: 150, warmups: 60 });
        expect(plan.slice(0, 8).map((x) => x.mode)).toEqual([
            ...modes,
            "server",
            "client",
            ...modes,
            "server",
            "client"
        ]);
        expect(plan[4]).toMatchObject({ repetition: 1, isWarmup: false, executionOrder: 5 });
    });

    it("awaits fresh, uncached segmentation calls and keeps every attempt", async () => {
        let active = 0,
            peak = 0;
        const runTask = vi.fn(async (type) => {
            peak = Math.max(peak, ++active);
            await new Promise((resolve) => setTimeout(resolve, 2));
            active--;
            return client(type);
        });
        const records = await run(
            { operations: ["segmentation"], modes: ["client"], warmups: 2, repetitions: 3 },
            { runTask }
        );
        expect(peak).toBe(1);
        expect(runTask).toHaveBeenCalledTimes(5);
        expect(summary(records)).toMatchObject({ measured: 3, successful: 3, warmups: 2 });
        expect(new Set(records.map((r) => r.runId)).size).toBe(5);
        expect(records[0]).toMatchObject({
            operationComputeMs: 3,
            cacheHit: null,
            ttfrMs: null,
            selectedFirstKpi: null,
            computationMs: 9,
            totalTimeMs: 10,
            preparationMs: 5,
            requestBytes: null,
            consistencyStatus: "not_evaluated"
        });
    });

    it("uses production payloads, authenticated endpoints, named timings and no history", async () => {
        const runTask = vi.fn(client);
        apiRequest.mockResolvedValue({
            ...outputs,
            metrics: { edaMs: 1, forecastMs: 2, segmentationMs: 3, totalMs: 888, preparationMs: 4 }
        });
        const records = await run({}, { runTask });
        expect(runTask).toHaveBeenCalledTimes(3);
        expect(runTask).toHaveBeenCalledWith("CALCULATE_EDA", {
            result: data.validation,
            fullRows: data.rows,
            mapping,
            columns: data.columns
        });
        expect(apiRequest).toHaveBeenCalledTimes(3);
        for (const [index, operation] of operations.entries()) {
            const body = {
                rows: data.rows,
                columns: data.columns,
                mapping,
                formats,
                ...(index === 2 ? { options } : {})
            };
            expect(apiRequest).toHaveBeenCalledWith("/analyses/" + operation, {
                method: "POST",
                token: services.token,
                body
            });
            expect(records[2 * index + 1]).toMatchObject({
                operationComputeMs: index + 1,
                preparationMs: 4,
                totalMs: 888,
                requestBytes: new TextEncoder().encode(JSON.stringify(body)).length,
                operationLatencyMs: expect.any(Number)
            });
        }
        expect(records.every((r) => r.consistencyStatus === "passed")).toBe(true);
    });

    it("preserves unavailable timings and annotates both mismatched attempts", async () => {
        apiRequest.mockResolvedValue({
            eda: { ...eda, totalRevenue: "100.01" },
            metrics: { totalMs: 42, preparationMs: Infinity, edaMs: NaN }
        });
        const records = await run({ operations: ["eda"] });
        expect(records[1]).toMatchObject({
            operationComputeMs: null,
            preparationMs: null,
            timingUnavailable: true
        });
        expect(records.map((r) => r.consistencyStatus)).toEqual(["failed", "failed"]);
    });

    it("stops after the current attempt without creating a fictitious pair", async () => {
        let stop = false;
        const records = await run(
            {},
            {
                shouldStop: () => stop,
                runTask: async (type) => {
                    stop = true;
                    return client(type);
                }
            }
        );
        expect(records).toHaveLength(1);
        expect(records[0].consistencyStatus).toBe("not_evaluated");
    });

    it("terminates a timed-out Worker before halting", async () => {
        vi.useFakeTimers();
        const cancelAll = vi.fn();
        const pending = run({}, { cancelAll, runTask: () => new Promise(() => {}) });
        await vi.advanceTimersByTimeAsync(90000);
        const records = await pending;
        expect(cancelAll).toHaveBeenCalledOnce();
        expect(records).toHaveLength(1);
        expect(records[0]).toMatchObject({
            status: "incomplete",
            errorCategory: "timeout",
            operationLatencyMs: null
        });
        expect(apiRequest).not.toHaveBeenCalled();
    });

    it.each([
        [0, "incomplete", "network"],
        [401, "failed", "http_401"]
    ])("retains a partial series on API failure %i", async (status, state, errorCategory) => {
        apiRequest.mockRejectedValue(Object.assign(new Error("private"), { status }));
        const records = await run();
        expect(records).toHaveLength(2);
        expect(records[1]).toMatchObject({
            status: state,
            errorCategory,
            consistencyStatus: "not_evaluated"
        });
        expect(JSON.stringify(records)).not.toContain("private");
    });

    it("exports a stable schema and safe environment and dataset metadata", async () => {
        const records = await run({ modes: ["client"] });
        const meta = metadata(
            experiment,
            config,
            [data],
            true,
            "Mozilla/5.0 (Android 13; private) Chrome/123.0"
        );
        const json = serialize("json", records, meta);
        const csv = serialize("csv", records, meta);
        const details = serialize("metadata", records, meta);
        expect(JSON.parse(json)).toEqual(records);
        expect(csv.split("\r\n")).toHaveLength(4);
        expect(csv.split("\r\n")[0].split(",")).toEqual(Object.keys(records[0]));
        expect(JSON.parse(details)).toMatchObject({
            protocolVersion: "1.0-draft",
            datasets: [data.info],
            environment: { os: "Android", browser: "Chrome/123" },
            config
        });
        expect(json + csv + details).not.toMatch(/private|totalRevenue|centroids/);
    });
});

describe("fixture and comparison checks", () => {
    it("requires the actual digest and optional matching imported entry", async () => {
        const file = new File(["abc"], "D1.csv");
        const ref = {
            id: "D1",
            csvBytes: 3,
            rowCount: 1,
            sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        };
        expect(await verifyChecksum(file, ref, { datasets: [ref] })).toBe(ref.sha256);
        await expect(verifyChecksum(file, ref, { datasets: [] })).rejects.toThrow("manifest");
        await expect(verifyChecksum(new File(["abd"], "D1.csv"), ref)).rejects.toThrow("SHA-256");
        await expect(loadDatasets([file])).rejects.toThrow("byte size");
        await expect(loadDatasets([new File([], "D9.csv")])).rejects.toThrow("D1.csv");
    });
    it("rejects incorrect parsed counts before validation", async () => {
        const ref = datasets[0];
        vi.spyOn(crypto.subtle, "digest").mockResolvedValue(
            Uint8Array.from(ref.sha256.match(/../g), (h) => parseInt(h, 16)).buffer
        );
        const file = new File([new Uint8Array(ref.csvBytes)], "D1.csv");
        const runTask = vi
            .fn()
            .mockResolvedValue({ result: { rows: [], columns: Object.values(mapping) } });
        await expect(loadDatasets([file], null, runTask)).rejects.toThrow("row count");
        expect(runTask).toHaveBeenCalledOnce();
    });
    it("handles permutations, changed centroids and incomplete evidence", () => {
        const reordered = {
            ...segmentation,
            customers: segmentation.customers.map((x) => ({ ...x, cluster: 2 - x.cluster })),
            centroids: [...segmentation.centroids].reverse()
        };
        expect(compareResults("segmentation", segmentation, reordered)).toBe("passed");
        expect(
            compareResults("segmentation", segmentation, {
                ...reordered,
                centroids: segmentation.centroids
            })
        ).toBe("failed");
        expect(compareResults("segmentation", { settings: { k: 3 } }, { settings: { k: 3 } })).toBe(
            "not_evaluated"
        );
        expect(compareResults("eda", eda, { ...eda, totalRevenue: 100, id: 55 })).toBe("passed");
        expect(compareResults("eda", eda, { ...eda, totalRevenue: "100.000001" })).toBe("failed");
        const changed = structuredClone(forecast);
        changed.evaluation.test.naive.metrics.rmse += 1e-9;
        expect(compareResults("forecast", forecast, changed)).toBe("passed");
        changed.evaluation.test.naive.metrics.rmse += 1;
        expect(compareResults("forecast", forecast, changed)).toBe("failed");
    });
});
