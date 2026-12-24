// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/apiClient.js";
import { useAnalysisExecution } from "../src/hooks/useAnalysisExecution.js";
import { useEdaAnalysis } from "../src/hooks/useEdaAnalysis.js";
import { useForecastAnalysis } from "../src/hooks/useForecastAnalysis.js";
import { useSegmentationAnalysis } from "../src/hooks/useSegmentationAnalysis.js";

// Keep the endpoint-specific API wrappers and all four hooks real.
vi.mock("../src/api/apiClient.js", () => ({ apiRequest: vi.fn() }));

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    apiRequest.mockReset();
});

const payload = {
    rows: [{ Date: "2026-01-01", Sales: "100", Customer: "C1", Order: "O1" }],
    columns: ["Date", "Sales", "Customer", "Order"],
    mapping: { date: "Date", amount: "Sales", customerId: "Customer", orderId: "Order" },
    formats: { date: "YMD_DASH", amount: "dot", twoDigitYearCentury: 2000 }
};

function createUpload(overrides = {}) {
    return {
        analysisVersion: 1,
        fullRows: payload.rows,
        columns: payload.columns,
        confirmedMapping: payload.mapping,
        formats: payload.formats,
        validationResult: { integrity: { status: "passed" } },
        processingMode: "client",
        runTask: vi.fn(),
        ...overrides
    };
}

const eda = { totalSales: 100 };
const forecast = { horizon: 7 };
const points = [{ date: "2026-01-01", revenue: 100 }];
const segmentation = { settings: { mode: "auto", k: 2 } };
const metrics = { computationMs: 8 };
const finished = (result) => waitFor(() => expect(result.current.loading).toBe(false));

describe("useAnalysisExecution", () => {
    it.each(["client", "server"])(
        "ends %s forecast latency before chart history",
        async (processingMode) => {
            let time = 50;
            vi.spyOn(performance, "now").mockImplementation(() => time);
            const upload = createUpload({ processingMode });
            const respond = async () => {
                time += 13;
                return {
                    forecast,
                    metrics: { operationComputeMs: 4, forecastMs: 6, preparationMs: 2, totalMs: 11 }
                };
            };
            apiRequest.mockImplementation(respond);
            upload.runTask.mockImplementation(async (type) => {
                if (type === "CALCULATE_FORECAST") return respond();
                time += 100;
                return { result: points, metrics: { preparationMs: 80 } };
            });
            const { result } = renderHook(() =>
                useForecastAnalysis({ upload, token: "token", enabled: true })
            );
            await finished(result);
            expect(result.current.metrics).toMatchObject({
                mode: processingMode,
                operationLatencyMs: 13,
                operationComputeMs: processingMode === "client" ? 4 : 6,
                preparationMs: 2,
                totalMs: 11
            });
            expect(time).toBe(163);
        }
    );

    it("selects only the endpoint-specific server timing and preserves raw fields", async () => {
        const upload = createUpload({ processingMode: "server" });
        upload.runTask.mockResolvedValue({ result: points });
        const timings = {
            totalMs: 90,
            edaMs: 0,
            forecastMs: 4,
            segmentationMs: 8,
            preparationMs: 3
        };
        apiRequest.mockResolvedValue({ eda, forecast, segmentation, metrics: timings });
        const { result } = renderHook(() => useAnalysisExecution({ upload, token: "token" }));
        await finished(result);
        for (const [key, operationComputeMs] of [
            ["eda", 0],
            ["forecast", 4],
            ["segmentation", 8]
        ]) {
            expect(result.current[key].metrics).toMatchObject({
                ...timings,
                mode: "server",
                operationComputeMs,
                operationLatencyMs: expect.any(Number)
            });
        }
    });

    it("leaves missing and invalid server durations unavailable even with totals", async () => {
        const upload = createUpload({ processingMode: "server" });
        upload.runTask.mockResolvedValue({ result: points });
        apiRequest.mockResolvedValue({
            eda,
            forecast,
            segmentation,
            metrics: { totalMs: 50, forecastMs: NaN, segmentationMs: Infinity, preparationMs: "3" }
        });
        const { result } = renderHook(() => useAnalysisExecution({ upload, token: "token" }));
        await finished(result);
        for (const key of ["eda", "forecast", "segmentation"]) {
            expect(result.current[key].metrics).toMatchObject({
                operationComputeMs: null,
                preparationMs: null,
                totalMs: 50
            });
        }
    });

    it("reports distinct fallback errors for Worker failures without messages", async () => {
        const upload = createUpload();
        upload.runTask.mockRejectedValue(new Error());
        const { result } = renderHook(() => useAnalysisExecution({ upload }));
        await finished(result);
        expect(result.current.eda.error).toBe("Failed to calculate EDA.");
        expect(result.current.forecast.error).toBe("Failed to calculate the sales forecast.");
        expect(result.current.segmentation.error).toBe(
            "Failed to calculate customer segmentation."
        );
        expect(upload.runTask).toHaveBeenCalledTimes(3);
    });

    it("starts all three Worker tasks and stays busy until forecast history finishes", async () => {
        const history = Promise.withResolvers();
        const upload = createUpload();
        const responses = {
            CALCULATE_EDA: { result: eda, metrics },
            CALCULATE_FORECAST: { result: { forecast }, metrics },
            CALCULATE_SEGMENTATION: { result: { segmentation } },
            BUILD_FORECAST_HISTORY: history.promise
        };
        upload.runTask.mockImplementation(async (type) => responses[type]);
        const { result } = renderHook(() => useAnalysisExecution({ upload }));
        expect(result.current.loading).toBe(true);
        expect(upload.runTask).toHaveBeenCalledWith("CALCULATE_EDA", {
            result: upload.validationResult,
            mapping: payload.mapping,
            columns: payload.columns,
            fullRows: payload.rows
        });
        expect(upload.runTask).toHaveBeenCalledWith("CALCULATE_FORECAST", payload);
        expect(upload.runTask).toHaveBeenCalledWith("CALCULATE_SEGMENTATION", {
            ...payload,
            options: { mode: "auto", seed: 42 }
        });
        await waitFor(() => expect(result.current.eda.loading).toBe(false));
        expect(result.current.eda).toMatchObject({
            eda,
            metrics: {
                edaMs: 8,
                computationMs: 8,
                operationComputeMs: null,
                preparationMs: null,
                mode: "client",
                elapsedMs: expect.any(Number)
            }
        });
        expect(result.current.segmentation).toMatchObject({ segmentation, loading: false });
        expect(upload.runTask).toHaveBeenCalledWith("BUILD_FORECAST_HISTORY", payload);
        expect(result.current.forecast.loading).toBe(true);
        expect(result.current.loading).toBe(true);
        await act(async () => history.resolve({ result: points }));
        expect(result.current.forecast).toMatchObject({
            forecast,
            historicalPoints: points,
            metrics,
            loading: false
        });
        expect(result.current.loading).toBe(false);
        expect(upload.runTask).toHaveBeenCalledTimes(4);
        expect(apiRequest).not.toHaveBeenCalled();
    });

    it("posts the same dataset to three endpoints and only reruns segmentation for manual K", async () => {
        const upload = createUpload({
            processingMode: "server",
            historySessionKey: "session",
            file: { name: "sales.csv" }
        });
        const body = { ...payload, sessionKey: "session", filename: "sales.csv" };
        const post = { method: "POST", token: "token", body };
        upload.runTask.mockResolvedValue({ result: points });
        apiRequest.mockImplementation(async (path, request) => {
            if (path === "/analyses/eda") return { eda, metrics };
            if (path === "/analyses/forecast") return { forecast, metrics };
            return { segmentation: { settings: request.body.options } };
        });
        const { result } = renderHook(() => useAnalysisExecution({ upload, token: "token" }));
        await finished(result);
        expect(apiRequest).toHaveBeenCalledWith("/analyses/eda", post);
        expect(apiRequest).toHaveBeenCalledWith("/analyses/forecast", post);
        expect(apiRequest).toHaveBeenCalledWith("/analyses/segmentation", {
            ...post,
            body: { ...body, options: { mode: "auto", seed: 42 } }
        });
        expect(result.current.eda).toMatchObject({ eda, metrics: { ...metrics, mode: "server" } });
        expect(result.current.forecast).toMatchObject({
            forecast,
            historicalPoints: points,
            metrics
        });
        expect(result.current.segmentationK).toBe(3);
        expect(result.current.segmentationMode).toBe("auto");
        act(() => {
            result.current.setSegmentationMode("manual");
            result.current.setSegmentationK(4);
        });
        await finished(result);
        const options = { mode: "manual", k: 4, seed: 42 };
        expect(apiRequest).toHaveBeenLastCalledWith("/analyses/segmentation", {
            ...post,
            body: { ...body, options }
        });
        expect(result.current.segmentation.segmentation.settings).toEqual(options);
        expect(apiRequest).toHaveBeenCalledTimes(4);
        expect(upload.runTask).toHaveBeenCalledExactlyOnceWith("BUILD_FORECAST_HISTORY", payload);
    });

    it.each(["server", "unsupported"])(
        "rejects %s without credentials or client fallback",
        async (processingMode) => {
            const upload = createUpload({ processingMode });
            const { result } = renderHook(() => useAnalysisExecution({ upload }));
            await finished(result);
            const message =
                processingMode === "server" ? /sign in|Authentication is required/ : /Unsupported/;
            for (const analysis of [
                result.current.eda,
                result.current.forecast,
                result.current.segmentation
            ]) {
                expect(analysis.error).toMatch(message);
                expect(analysis.metrics).toBeNull();
            }
            expect(apiRequest).not.toHaveBeenCalled();
            expect(upload.runTask).not.toHaveBeenCalled();
        }
    );

    it.each([
        ["validation", { validationResult: null }],
        ["mapping", { confirmedMapping: null }],
        ["rows", { fullRows: [] }],
        ["date", { formats: { ...payload.formats, date: "" } }],
        ["amount", { formats: { ...payload.formats, amount: "" } }]
    ])("blocks all calculations without %s", (_, overrides) => {
        const upload = createUpload(overrides);
        const { result } = renderHook(() => useAnalysisExecution({ upload }));
        expect(result.current.loading).toBe(false);
        expect(result.current.eda.error).toMatch(/complete CSV validation/);
        expect(result.current.forecast.error).toMatch(/validate a CSV file before forecasting/);
        expect(result.current.segmentation.error).toMatch(
            /validate a CSV file before segmentation/
        );
        expect(upload.runTask).not.toHaveBeenCalled();
        expect(apiRequest).not.toHaveBeenCalled();
    });

    it("isolates a server failure and retries only EDA without optional metadata", async () => {
        const upload = createUpload({ processingMode: "server" });
        apiRequest.mockImplementation(async (path) => {
            if (path === "/analyses/eda") throw new Error("Server unavailable");
            return path === "/analyses/forecast"
                ? { result: { result: { forecast } } }
                : { segmentation };
        });
        upload.runTask.mockResolvedValue({ result: points });
        const { result } = renderHook(() => useAnalysisExecution({ upload, token: "token" }));
        await finished(result);
        expect(result.current.eda.error).toBe("Server unavailable");
        expect(result.current.forecast.forecast).toEqual(forecast);
        expect(result.current.segmentation.segmentation).toEqual(segmentation);
        apiRequest.mockResolvedValueOnce({ eda });
        act(() => result.current.eda.retry());
        expect(result.current.eda).toMatchObject({ loading: true, error: "" });
        await finished(result);
        expect(result.current.eda.eda).toEqual(eda);
        expect(apiRequest).toHaveBeenCalledTimes(4);
        expect(apiRequest).toHaveBeenLastCalledWith("/analyses/eda", {
            method: "POST",
            token: "token",
            body: payload
        });
    });
});

describe("useEdaAnalysis", () => {
    it("waits for enablement and clears previous data and timings during recalculation", async () => {
        const upload = createUpload();
        upload.runTask
            .mockResolvedValueOnce({ result: eda })
            .mockResolvedValueOnce({ result: null });
        const { result, rerender } = renderHook((enabled) => useEdaAnalysis({ upload, enabled }), {
            initialProps: false
        });
        expect(upload.runTask).not.toHaveBeenCalled();
        rerender(true);
        await finished(result);
        expect(result.current).toMatchObject({ eda, metrics: { edaMs: null } });
        act(() => result.current.retry());
        expect(result.current).toMatchObject({ eda: null, metrics: null, loading: true });
        await finished(result);
        expect(result.current.error).toMatch(/no EDA results/);
    });

    it.each(["success", "failure"])(
        "ignores stale %s while the replacement request is pending",
        async (outcome) => {
            const old = Promise.withResolvers();
            const current = Promise.withResolvers();
            const upload = createUpload();
            upload.runTask.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
            const { result, rerender } = renderHook((data) => useEdaAnalysis({ upload: data }), {
                initialProps: upload
            });
            rerender({ ...upload, fullRows: [{ ...payload.rows[0], Sales: "200" }] });
            await act(async () => {
                if (outcome === "success") old.resolve({ result: eda });
                else old.reject(new Error("obsolete"));
            });
            expect(result.current).toMatchObject({
                loading: true,
                eda: null,
                error: "",
                metrics: null
            });
            await act(async () => current.resolve({ result: { totalSales: 200 } }));
            expect(result.current).toMatchObject({
                loading: false,
                eda: { totalSales: 200 },
                error: ""
            });
        }
    );
});

describe("useForecastAnalysis", () => {
    it("skips history if the forecast arrives after unmount", async () => {
        const pending = Promise.withResolvers();
        const upload = createUpload();
        upload.runTask.mockReturnValueOnce(pending.promise);
        const { unmount } = renderHook(() => useForecastAnalysis({ upload, enabled: true }));
        unmount();
        await act(async () => pending.resolve({ result: { forecast } }));
        expect(upload.runTask).toHaveBeenCalledExactlyOnceWith("CALCULATE_FORECAST", payload);
    });

    it("waits for enablement, handles an empty response and resets successful results on retry", async () => {
        const upload = createUpload();
        upload.runTask
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({ result: forecast, metrics })
            .mockResolvedValueOnce({ result: points })
            .mockRejectedValueOnce(new Error("Worker offline"));
        const { result, rerender } = renderHook((enabled) =>
            useForecastAnalysis({ upload, enabled })
        );
        expect(upload.runTask).not.toHaveBeenCalled();
        rerender(true);
        await finished(result);
        expect(result.current.error).toMatch(/response is empty/);
        expect(upload.runTask).toHaveBeenCalledTimes(1);
        act(() => result.current.retry());
        expect(result.current.error).toBeNull();
        await finished(result);
        expect(result.current).toMatchObject({ forecast, historicalPoints: points, metrics });
        act(() => result.current.retry());
        expect(result.current).toMatchObject({
            loading: true,
            forecast: null,
            historicalPoints: [],
            metrics: null
        });
        await finished(result);
        expect(result.current.error).toBe("Worker offline");
    });

    it("does not start local history for a superseded server forecast", async () => {
        const old = Promise.withResolvers();
        const upload = createUpload({ processingMode: "server" });
        apiRequest.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ forecast });
        upload.runTask.mockResolvedValue({ result: points });
        const { result, rerender } = renderHook(
            (token) => useForecastAnalysis({ upload, enabled: true, token }),
            { initialProps: "old" }
        );
        rerender("new");
        await finished(result);
        await act(async () => old.resolve({ forecast: { horizon: 1 } }));
        expect(result.current.forecast).toEqual(forecast);
        expect(upload.runTask).toHaveBeenCalledExactlyOnceWith("BUILD_FORECAST_HISTORY", payload);
    });

    it.each(["success", "failure"])(
        "ignores late history %s after validation is lost",
        async (outcome) => {
            const history = Promise.withResolvers();
            const upload = createUpload();
            upload.runTask
                .mockResolvedValueOnce({ result: { forecast } })
                .mockReturnValueOnce(history.promise);
            const { result, rerender } = renderHook(
                (data) => useForecastAnalysis({ upload: data, enabled: true }),
                { initialProps: upload }
            );
            await waitFor(() => expect(upload.runTask).toHaveBeenCalledTimes(2));
            rerender({ ...upload, validationResult: { integrity: { status: "failed" } } });
            await act(async () => {
                if (outcome === "success") history.resolve({ result: points });
                else history.reject(new Error("obsolete"));
            });
            expect(result.current).toMatchObject({
                forecast: null,
                metrics: null,
                historicalPoints: [],
                loading: false
            });
            expect(result.current.error).toMatch(/validate a CSV/);
        }
    );

    it("reports cancellation of history preparation without exposing partial results", async () => {
        const upload = createUpload();
        upload.runTask
            .mockResolvedValueOnce({ result: { forecast }, metrics })
            .mockRejectedValueOnce(new DOMException("Stopped", "AbortError"));
        const { result } = renderHook(() => useForecastAnalysis({ upload, enabled: true }));
        await finished(result);
        expect(result.current).toMatchObject({
            error: "The analysis was canceled.",
            forecast: null,
            metrics: null,
            historicalPoints: []
        });
    });
});

describe("useSegmentationAnalysis recovery", () => {
    it.each(["customerId", "orderId"])("requires %s before starting RFM", (field) => {
        const upload = createUpload({ confirmedMapping: { ...payload.mapping, [field]: "" } });
        const { result } = renderHook(() => useSegmentationAnalysis({ upload, enabled: true }));
        expect(result.current.error).toMatch(/Customer ID and Order ID/);
        expect(result.current.loading).toBe(false);
        expect(upload.runTask).not.toHaveBeenCalled();
    });

    it("bypasses cached results on retry and keeps the last success after cancellation", async () => {
        const upload = createUpload();
        upload.runTask
            .mockResolvedValueOnce({ result: { segmentation }, metrics })
            .mockRejectedValueOnce(new DOMException("Stopped", "AbortError"))
            .mockResolvedValueOnce({ result: { segmentation: { settings: { k: 5 } } } });
        const { result } = renderHook(() => useSegmentationAnalysis({ upload, enabled: true }));
        await finished(result);
        act(() => result.current.retry());
        expect(result.current).toMatchObject({ loading: true, segmentation, metrics });
        await finished(result);
        expect(result.current).toMatchObject({
            error: "The analysis was canceled.",
            segmentation,
            metrics
        });
        act(() => result.current.retry());
        await finished(result);
        expect(result.current).toMatchObject({
            segmentation: { settings: { k: 5 } },
            error: null,
            metrics: {
                mode: "client",
                operationComputeMs: null,
                preparationMs: null,
                operationLatencyMs: expect.any(Number)
            }
        });
        expect(upload.runTask).toHaveBeenCalledTimes(3);
    });

    it("discards cached results when credentials change and ignores the old session's rejection", async () => {
        const upload = createUpload({ processingMode: "server" });
        const old = Promise.withResolvers();
        const current = Promise.withResolvers();
        apiRequest
            .mockResolvedValueOnce({ segmentation, metrics })
            .mockReturnValueOnce(old.promise)
            .mockReturnValueOnce(current.promise);
        const { result, rerender } = renderHook(
            (token) => useSegmentationAnalysis({ upload, enabled: true, token }),
            { initialProps: "old" }
        );
        await finished(result);
        expect(result.current.segmentation).toEqual(segmentation);
        act(() => result.current.retry());
        rerender("new");
        await act(async () => old.reject(new Error("obsolete")));
        expect(result.current).toMatchObject({
            loading: true,
            segmentation: null,
            metrics: null,
            error: null
        });
        await act(async () => current.resolve({}));
        expect(result.current.error).toBe("The segmentation response is empty.");
        expect(result.current.loading).toBe(false);
        expect(apiRequest).toHaveBeenLastCalledWith(
            "/analyses/segmentation",
            expect.objectContaining({ token: "new" })
        );
    });
});
