// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useSegmentationAnalysis } from "../src/hooks/useSegmentationAnalysis.js";
import { requestSegmentation } from "../src/api/segmentationApi.js";

// Mock the backend API without sending real HTTP requests.
vi.mock("../src/api/segmentationApi.js", () => ({
    requestSegmentation: vi.fn()
}));

// Create a controllable asynchronous Worker response.
function createDeferred() {
    let resolve;
    let reject;

    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });

    return { promise, resolve, reject };
}

// Create a successful response with an identifiable cluster count.
function createResponse(k, mode = "manual") {
    return {
        result: {
            segmentation: {
                settings: { mode, k },
                customers: [],
                profiles: []
            }
        },
        metrics: {
            computationMs: 10
        }
    };
}

// Create a stable, validated dataset for hook tests.
function createUpload(runTask, overrides = {}) {
    return {
        analysisVersion: 1,
        fullRows: [
            {
                Date: "2026-01-01",
                Sales: "100",
                CustomerID: "C1",
                OrderID: "O1"
            },
            {
                Date: "2026-01-02",
                Sales: "200",
                CustomerID: "C2",
                OrderID: "O2"
            }
        ],
        columns: ["Date", "Sales", "CustomerID", "OrderID"],
        confirmedMapping: {
            date: "Date",
            amount: "Sales",
            customerId: "CustomerID",
            orderId: "OrderID"
        },
        formats: {
            date: "YMD_DASH",
            amount: "dot",
            twoDigitYearCentury: 2000
        },
        validationResult: {
            integrity: { status: "passed" }
        },
        processingMode: "client",
        runTask,
        ...overrides
    };
}

describe("useSegmentationAnalysis lifecycle", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("calculates segmentation and stores the result", async () => {
        const runTask = vi.fn().mockResolvedValue(createResponse(2));
        const upload = createUpload(runTask);

        const { result } = renderHook(() =>
            useSegmentationAnalysis({
                upload,
                token: null,
                enabled: true,
                mode: "manual",
                k: 2
            })
        );

        await waitFor(() => {
            expect(result.current.segmentation?.settings.k).toBe(2);
        });

        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBeNull();
        expect(runTask).toHaveBeenCalledTimes(1);
        expect(runTask).toHaveBeenCalledWith(
            "CALCULATE_SEGMENTATION",
            expect.objectContaining({
                options: { mode: "manual", k: 2, seed: 42 }
            })
        );
    });

    it("reuses cached results when returning to a previous K", async () => {
        const runTask = vi
            .fn()
            .mockImplementation((_type, payload) =>
                Promise.resolve(createResponse(payload.options.k, payload.options.mode))
            );

        const upload = createUpload(runTask);

        const { result, rerender } = renderHook(
            ({ k }) =>
                useSegmentationAnalysis({
                    upload,
                    token: null,
                    enabled: true,
                    mode: "manual",
                    k
                }),
            {
                initialProps: { k: 2 }
            }
        );

        await waitFor(() => {
            expect(result.current.segmentation?.settings.k).toBe(2);
        });

        rerender({ k: 3 });

        await waitFor(() => {
            expect(result.current.segmentation?.settings.k).toBe(3);
        });

        expect(runTask).toHaveBeenCalledTimes(2);

        rerender({ k: 2 });

        await waitFor(() => {
            expect(result.current.segmentation?.settings.k).toBe(2);
        });

        // K=2 must be restored from memory, not recalculated.
        expect(runTask).toHaveBeenCalledTimes(2);
    });

    it("keeps automatic and manual configurations in separate caches", async () => {
        const runTask = vi
            .fn()
            .mockImplementation((_type, payload) =>
                Promise.resolve(createResponse(payload.options.k ?? 2, payload.options.mode))
            );

        const upload = createUpload(runTask);

        const { result, rerender } = renderHook(
            ({ mode, k }) =>
                useSegmentationAnalysis({
                    upload,
                    token: null,
                    enabled: true,
                    mode,
                    k
                }),
            {
                initialProps: { mode: "auto", k: 2 }
            }
        );

        await waitFor(() => {
            expect(result.current.segmentation?.settings.mode).toBe("auto");
        });

        rerender({ mode: "manual", k: 2 });

        await waitFor(() => {
            expect(result.current.segmentation?.settings.mode).toBe("manual");
        });

        expect(runTask).toHaveBeenCalledTimes(2);

        rerender({ mode: "auto", k: 2 });

        await waitFor(() => {
            expect(result.current.segmentation?.settings.mode).toBe("auto");
        });

        expect(runTask).toHaveBeenCalledTimes(2);
    });

    it("invalidates the cache when the dataset version changes", async () => {
        const runTask = vi.fn().mockResolvedValue(createResponse(2));
        const upload = createUpload(runTask);

        const { result, rerender } = renderHook(
            ({ currentUpload }) =>
                useSegmentationAnalysis({
                    upload: currentUpload,
                    token: null,
                    enabled: true,
                    mode: "manual",
                    k: 2
                }),
            {
                initialProps: { currentUpload: upload }
            }
        );

        await waitFor(() => {
            expect(result.current.segmentation).not.toBeNull();
        });

        expect(runTask).toHaveBeenCalledTimes(1);

        const newUpload = {
            ...upload,
            analysisVersion: 2,
            fullRows: [...upload.fullRows]
        };

        rerender({ currentUpload: newUpload });

        await waitFor(() => {
            expect(runTask).toHaveBeenCalledTimes(2);
        });

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
            expect(result.current.segmentation).not.toBeNull();
        });
    });

    it("ignores an outdated calculation after changing K", async () => {
        const firstRequest = createDeferred();
        const secondRequest = createDeferred();

        const runTask = vi
            .fn()
            .mockReturnValueOnce(firstRequest.promise)
            .mockReturnValueOnce(secondRequest.promise);

        const upload = createUpload(runTask);

        const { result, rerender } = renderHook(
            ({ k }) =>
                useSegmentationAnalysis({
                    upload,
                    token: null,
                    enabled: true,
                    mode: "manual",
                    k
                }),
            {
                initialProps: { k: 2 }
            }
        );

        expect(runTask).toHaveBeenCalledTimes(1);

        rerender({ k: 3 });

        expect(runTask).toHaveBeenCalledTimes(2);

        await act(async () => {
            secondRequest.resolve(createResponse(3));
            await secondRequest.promise;
        });

        await waitFor(() => {
            expect(result.current.segmentation?.settings.k).toBe(3);
        });

        // The earlier K=2 response arrives after K=3.
        await act(async () => {
            firstRequest.resolve(createResponse(2));
            await firstRequest.promise;
        });

        expect(result.current.segmentation?.settings.k).toBe(3);
    });

    it("uses a separate backend request for server-side processing", async () => {
        const runTask = vi.fn();
        requestSegmentation.mockResolvedValue(createResponse(2));

        const upload = createUpload(runTask, {
            processingMode: "server"
        });

        const { result } = renderHook(() =>
            useSegmentationAnalysis({
                upload,
                token: "test-token",
                enabled: true,
                mode: "manual",
                k: 2
            })
        );

        await waitFor(() => {
            expect(result.current.segmentation?.settings.k).toBe(2);
        });

        expect(requestSegmentation).toHaveBeenCalledTimes(1);
        expect(requestSegmentation).toHaveBeenCalledWith(
            expect.objectContaining({
                options: { mode: "manual", k: 2, seed: 42 }
            }),
            "test-token"
        );

        expect(runTask).not.toHaveBeenCalled();
    });
});
