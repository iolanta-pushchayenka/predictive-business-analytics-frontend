// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/apiClient.js";
import { useSavedAnalysis } from "../src/hooks/useSavedAnalysis.js";

// Keep the real history client and adapter, replacing only the HTTP transport.
vi.mock("../src/api/apiClient.js", () => ({ apiRequest: vi.fn() }));

const first = "550e8400-e29b-41d4-a716-446655440000";
const second = "550e8400-e29b-41d4-a716-446655440001";
const props = { analysisId: first, token: "test-token" };
const detail = {
    analysis: { id: first },
    results: { eda: { eda: { totalRevenue: 42 } }, forecast: null, segmentation: null }
};

afterEach(() => {
    cleanup();
    vi.resetAllMocks();
});

it("loads and adapts a saved analysis with an authenticated GET", async () => {
    apiRequest.mockResolvedValue(detail);
    const { result, rerender } = renderHook(useSavedAnalysis, { initialProps: props });
    expect(result.current).toMatchObject({ loading: true, data: null, error: null });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data).toMatchObject({
        metadata: detail.analysis,
        eda: { totalRevenue: "42" },
        availableTabs: ["eda"]
    });
    rerender({ ...props });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith(`/analyses/history/${first}`, {
        method: "GET",
        token: props.token
    });
});

it.each([
    [undefined, props.token, /invalid analysis ID/i],
    ["bad-id", props.token, /invalid analysis ID/i],
    [first, null, /sign in/i],
    [first, "  ", /sign in/i]
])("skips invalid input (%s, %s)", (analysisId, token, message) => {
    const { result } = renderHook(() => useSavedAnalysis({ analysisId, token }));
    expect(result.current).toMatchObject({ data: null, loading: false });
    expect(result.current.error).toMatch(message);
    expect(apiRequest).not.toHaveBeenCalled();
});

it.each([
    [401, /sign in/i],
    [403, /permission/i],
    [404, /not found/i],
    [0, /connection/i],
    [500, /failed to load/i]
])("reports request failure with status %i", async (status, message) => {
    apiRequest.mockRejectedValue({ status });
    const { result } = renderHook(useSavedAnalysis, { initialProps: props });
    await waitFor(() => expect(result.current.error).toMatch(message));
    expect(result.current).toMatchObject({ data: null, loading: false });
});

it.each([
    null,
    { analysis: detail.analysis },
    { analysis: { id: second }, results: {} },
    { analysis: detail.analysis, results: { eda: { eda: { dailySales: [null] } } } }
])("handles invalid responses and adapter errors (%j)", async (response) => {
    apiRequest.mockResolvedValue(response);
    const { result } = renderHook(useSavedAnalysis, { initialProps: props });
    await waitFor(() => expect(result.current.error).toMatch(/could not be read/i));
    expect(result.current).toMatchObject({ loading: false, data: null });
});

it("clears the error and retries the same GET, accepting an empty results object", async () => {
    apiRequest.mockRejectedValueOnce({ status: 0 }).mockResolvedValueOnce({
        analysis: detail.analysis,
        results: {}
    });
    const { result } = renderHook(useSavedAnalysis, { initialProps: props });
    await waitFor(() => expect(result.current.error).toBeTruthy());
    act(() => result.current.retry());
    expect(result.current).toMatchObject({ data: null, loading: true, error: null });
    await waitFor(() => expect(result.current.data?.availableTabs).toEqual([]));
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(apiRequest.mock.calls[1]).toEqual(apiRequest.mock.calls[0]);
});

it("hides completed data immediately on navigation, token changes and logout", async () => {
    apiRequest
        .mockResolvedValueOnce(detail)
        .mockResolvedValueOnce({
            analysis: { id: second },
            results: {}
        })
        .mockReturnValue(new Promise(() => {}));
    const { result, rerender } = renderHook(useSavedAnalysis, { initialProps: props });
    await waitFor(() => expect(result.current.data?.metadata.id).toBe(first));
    rerender({ ...props, analysisId: second });
    expect(result.current).toMatchObject({ data: null, loading: true });
    await waitFor(() => expect(result.current.data?.metadata.id).toBe(second));
    rerender({ analysisId: second, token: "new-token" });
    expect(result.current).toMatchObject({ data: null, loading: true });
    rerender({ analysisId: second, token: null });
    expect(result.current).toMatchObject({ data: null, loading: false });
    expect(apiRequest).toHaveBeenCalledTimes(3);
});

it.each(["success", "failure"])("ignores a late %s after changing IDs", async (outcome) => {
    const pending = Promise.withResolvers();
    apiRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({
        analysis: { id: second },
        results: {}
    });
    const { result, rerender } = renderHook(useSavedAnalysis, { initialProps: props });
    rerender({ ...props, analysisId: second });
    await waitFor(() => expect(result.current.data?.metadata.id).toBe(second));
    await act(async () => {
        if (outcome === "success") pending.resolve(detail);
        else pending.reject({ status: 404 });
    });
    expect(result.current.data.metadata.id).toBe(second);
    expect(result.current.error).toBeNull();
});

it("stops processing a pending response after unmount", async () => {
    const pending = Promise.withResolvers();
    apiRequest.mockReturnValue(pending.promise);
    const readAnalysis = vi.fn(() => detail.analysis);
    const { unmount } = renderHook(useSavedAnalysis, { initialProps: props });
    unmount();
    await act(async () => {
        pending.resolve(Object.defineProperty({}, "analysis", { get: readAnalysis }));
    });
    expect(readAnalysis).not.toHaveBeenCalled();
});
