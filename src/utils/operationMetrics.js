export function durationMs(value) {
    return Number.isFinite(value) && value >= 0 ? value : null;
}

// Keep the original task/API fields. Neither task totals nor API totals isolate the algorithm.
export function operationMetrics(metrics, mode, serverField, latencyMs) {
    const compute = mode === "server" ? metrics?.[serverField] : metrics?.operationComputeMs;
    return {
        ...metrics,
        mode,
        operationComputeMs: durationMs(compute),
        preparationMs: durationMs(metrics?.preparationMs),
        operationLatencyMs: durationMs(latencyMs)
    };
}
