// @vitest-environment jsdom
import { StrictMode } from "react";
import { MemoryRouter } from "react-router-dom";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import TrialView from "../src/research/TrialView.jsx";
import { createTrial, executeTtfr, ttfrPlan, ttfrMetadata } from "../src/research/ttfr.js";
import { serialize } from "../src/research/export.js";
import { apiRequest } from "../src/api/apiClient.js";

vi.mock("../src/hooks/useAuth.js", () => ({ useAuth: () => ({ token: "secret" }) }));
vi.mock("../src/api/apiClient.js", () => ({ apiRequest: vi.fn() }));
vi.mock("../src/components/analytics/SalesDynamicsChart", () => ({ default: () => null }));
vi.mock("../src/components/analytics/SalesByCategoryChart", () => ({ default: () => null }));
vi.mock("../src/components/analytics/BestSalesDays", () => ({ default: () => null }));
vi.mock("../src/components/analytics/RevenueConcentrationChart", () => ({ default: () => null }));

const dataset = {
    info: {
        datasetId: "D1",
        filename: "D1.csv",
        datasetChecksum: "abc",
        rowCount: 1,
        customerCount: 1,
        calendarDays: 1
    },
    rows: [{ raw: "private" }],
    columns: ["Date"],
    validation: {
        report: {},
        integrity: { status: "passed" },
        analysisEligibility: { overallNetSales: { status: "available" } }
    }
};
const config = { datasetIds: ["D1"], modes: ["client", "server"], warmups: 2, repetitions: 5 };
const plan = ttfrPlan(config);
const experiment = {
    deviceId: "phone",
    experimentId: "series",
    frontendCommit: null,
    backendCommit: null,
    coreCommit: "1234567"
};
const eda = { totalRevenue: "1234.560000", averageOrderValue: null };
const services = () => ({
    runTask: vi.fn(),
    progress: vi.fn(),
    cancelAll: vi.fn(),
    shouldStop: () => false,
    token: "secret"
});
beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
        width: 100,
        height: 20,
        left: 1,
        top: 1
    });
    document.elementFromPoint = () => document.querySelector(".kpi-card-value");
});
afterEach(() => {
    cleanup();
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.clearAllMocks();
    delete document.elementFromPoint;
});

it.each([0, 1])(
    "clicks Continue, launches the complete workload once and observes mounted Total Sales for mode %i",
    async (i) => {
        const svc = services();
        const response = Promise.withResolvers();
        svc.runTask.mockImplementation(async (type) =>
            type === "CALCULATE_EDA"
                ? response.promise
                : { result: { forecast: {}, segmentation: {} } }
        );
        apiRequest.mockImplementation(async (endpoint) =>
            endpoint.endsWith("eda") ? response.promise : { forecast: {}, segmentation: {} }
        );
        const trial = createTrial(plan[i], dataset, experiment, svc);
        render(
            <StrictMode>
                <MemoryRouter initialEntries={["/research/benchmark"]}>
                    <TrialView trial={trial} />
                </MemoryRouter>
            </StrictMode>
        );
        expect(screen.getByText("Continue to Analysis")).toBeTruthy();
        await screen.findByText(/Calculating EDA/, {}, { timeout: 15000 });
        await waitFor(() => expect(i ? apiRequest : svc.runTask).toHaveBeenCalledTimes(i ? 3 : 4));
        expect(svc.progress).not.toHaveBeenCalled();
        if (i)
            for (const [, options] of apiRequest.mock.calls) {
                expect(options.token).toBe("secret");
                expect(options.body).not.toHaveProperty("sessionKey");
            }
        response.resolve(i ? { eda } : { result: eda });
        await screen.findByText("1,234.56");
        await waitFor(() => expect(svc.progress).toHaveBeenCalledTimes(1));
        expect((await trial.done).ttfrMs).toBeGreaterThan(0);
        expect(trial.record.status).toBe("success");
        expect(svc.runTask).toHaveBeenCalledWith("BUILD_FORECAST_HISTORY", expect.anything());
    },
    25000
);

it("halts on invalid EDA even if other analyses succeed", async () => {
    const svc = services();
    svc.runTask.mockResolvedValue({
        result: { ...eda, totalRevenue: null, forecast: {}, segmentation: {} }
    });
    const trial = createTrial(plan[0], dataset, experiment, svc);
    render(
        <MemoryRouter initialEntries={["/research/benchmark"]}>
            <TrialView trial={trial} />
        </MemoryRouter>
    );
    await waitFor(() => expect(svc.progress).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(await trial.done).toMatchObject({
        status: "failed",
        ttfrMs: null,
        errorCategory: "eda_error"
    });
    expect(screen.queryByText("Total Sales")).toBeNull();
}, 10000);

it("excludes preparation and rejects placeholders, occlusion and stale callbacks after cancellation", async () => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockImplementation(() => Date.now());
    const svc = services();
    const node = document.createElement("p");
    node.className = "kpi-card-value";
    document.body.append(node);
    const first = createTrial(plan[0], dataset, experiment, svc);
    vi.advanceTimersByTime(512);
    first.begin();
    node.textContent = "Not available";
    first.valueRef(node);
    vi.advanceTimersByTime(64);
    expect(svc.progress).not.toHaveBeenCalled();
    first.finish("cancelled");
    const retry = createTrial(plan[0], dataset, experiment, svc);
    vi.advanceTimersByTime(512);
    retry.begin();
    expect(retry.begin()).toBe(false);
    node.textContent = "0.00";
    document.elementFromPoint = () => null;
    retry.valueRef(node);
    vi.advanceTimersByTime(48);
    expect(svc.progress).toHaveBeenCalledTimes(1);
    document.elementFromPoint = () => node;
    vi.advanceTimersByTime(16);
    expect((await retry.done).ttfrMs).toBe(64);
    expect(first.record.ttfrMs).toBeNull();
    expect(first.record.runId).not.toBe(retry.record.runId);
    node.remove();
});

it.each(["timeout", "unmounted", "eda_error", "cancelled"])(
    "halts on %s and drains outstanding work before unlocking",
    async (category) => {
        vi.useFakeTimers();
        const svc = services();
        const pending = Promise.withResolvers();
        const mount = vi.fn((trial) => {
            if (!trial) return;
            trial.begin();
            trial.launch(
                () => true,
                () => pending.promise
            );
            queueMicrotask(() => {
                if (category !== "timeout") trial.finish(category);
            });
        });
        const result = executeTtfr(plan, [dataset], experiment, { ...svc, mount });
        await vi.advanceTimersByTimeAsync(90001);
        expect(mount).toHaveBeenCalledTimes(1);
        expect(svc.progress.mock.calls[0][0][0]).toMatchObject({
            ttfrMs: null,
            errorCategory: category
        });
        pending.resolve();
        expect(await result).toHaveLength(1);
        expect(mount).toHaveBeenLastCalledWith(null);
    }
);

it("serializes paired trials in actual order with measured-only counts and no payloads", async () => {
    const full = ttfrPlan({ ...config, datasetIds: ["D1", "D2", "D3", "D4", "D5"] });
    expect(full).toHaveLength(70);
    expect(full.filter((r) => !r.isWarmup)).toHaveLength(50);
    const node = document.createElement("p");
    node.className = "kpi-card-value";
    node.textContent = "12.00";
    document.body.append(node);
    let active = false;
    const records = await executeTtfr(plan.slice(0, 6), [dataset], experiment, {
        ...services(),
        mount: (trial) => {
            if (!trial) {
                active = false;
                return;
            }
            expect(active).toBe(false);
            active = true;
            trial.begin();
            trial.valueRef(node);
        }
    });
    node.remove();
    expect(records.map((r) => r.mode)).toEqual([
        "client",
        "server",
        "server",
        "client",
        "client",
        "server"
    ]);
    expect(records.map((r) => r.executionOrder)).toEqual([1, 2, 3, 4, 5, 6]);
    const meta = ttfrMetadata(experiment, config, [dataset], false);
    expect(JSON.parse(serialize("metadata", records, meta))).toMatchObject({
        protocolVersion: "1.0-draft",
        summary: { successful: 2, warmups: 4 }
    });
    expect(JSON.parse(serialize("json", records))).toEqual(records);
    const csv = serialize("csv", records);
    expect(records[0]).toMatchObject({
        cacheHit: null,
        operationComputeMs: null,
        computationMs: null,
        operationLatencyMs: null,
        preparationMs: null,
        requestBytes: null,
        consistencyStatus: null
    });
    expect(csv).toContain("ttfrMs");
    expect(csv.split("\r\n")).toHaveLength(7);
    expect(csv).not.toMatch(/secret|private|totalRevenue/);
});
