import { useCallback, useEffect, useRef, useState } from "react";
import { requestSegmentation } from "../api/segmentationApi.js";
import { operationMetrics } from "../utils/operationMetrics.js";

// Create the initial segmentation state for an analysis session.
function createInitialState(sessionKey = null) {
    return {
        sessionKey,
        segmentation: null,
        metrics: null,
        loading: false,
        error: null
    };
}

// Run customer segmentation and cache successful configurations in memory.
export function useSegmentationAnalysis({
    upload,
    token,
    enabled = false,
    mode = "auto",
    k = 3,
    historySessionKey = null
}) {
    const rows = upload?.fullRows;
    const columns = upload?.columns;
    const mapping = upload?.confirmedMapping;
    const formats = upload?.formats;
    const validationResult = upload?.validationResult;
    const processingMode = upload?.processingMode;
    const analysisVersion = upload?.analysisVersion ?? 0;
    const runTask = upload?.runTask;
    const trial = upload?.trial;
    const filename = upload?.file?.name ?? null;

    // Identify the dataset, computation environment and authenticated session.
    const sessionKey = JSON.stringify([
        analysisVersion,
        processingMode,
        processingMode === "server" ? token : null
    ]);

    // Keep automatic and manual configurations separate.
    const configKey = mode === "auto" ? "auto" : `manual:${k}`;

    const [state, setState] = useState(createInitialState);
    const [retryCount, setRetryCount] = useState(0);

    // Cache only successful segmentation results for the current session.
    const cacheRef = useRef({
        sessionKey: null,
        entries: new Map()
    });

    const forceRetryRef = useRef(false);

    // Force a new calculation when the user explicitly clicks Retry.
    const retry = useCallback(() => {
        forceRetryRef.current = true;
        setRetryCount((count) => count + 1);
    }, []);

    // Recalculate only when the dataset or selected configuration changes.
    useEffect(() => {
        if (!enabled) return;

        let active = true;

        // A new analysis invalidates every cached K configuration.
        if (cacheRef.current.sessionKey !== sessionKey) {
            cacheRef.current = {
                sessionKey,
                entries: new Map()
            };
        }

        // Retry must bypass a previously cached result.
        const forceRetry = forceRetryRef.current;
        forceRetryRef.current = false;

        async function calculateSegmentation() {
            if (
                !rows?.length ||
                !columns?.length ||
                !mapping ||
                !formats?.date ||
                !formats?.amount ||
                validationResult?.integrity?.status !== "passed"
            ) {
                setState({
                    ...createInitialState(sessionKey),
                    error: "Upload and validate a CSV file before segmentation."
                });
                return;
            }

            // Customer and order identifiers are required for RFM.
            if (!mapping.customerId || !mapping.orderId) {
                setState({
                    ...createInitialState(sessionKey),
                    error: "Customer ID and Order ID columns are required for segmentation."
                });
                return;
            }

            // Reuse a successful result for the same configuration.
            const cachedResult = cacheRef.current.entries.get(configKey);

            if (cachedResult && !forceRetry) {
                setState({
                    sessionKey,
                    segmentation: cachedResult.segmentation,
                    metrics: cachedResult.metrics,
                    loading: false,
                    error: null
                });
                return;
            }

            // Preserve previous results only inside the same analysis session.
            setState((previous) => ({
                ...(previous.sessionKey === sessionKey ? previous : createInitialState(sessionKey)),
                loading: true,
                error: null
            }));

            try {
                const startTime = performance.now();
                const options =
                    mode === "auto" ? { mode: "auto", seed: 42 } : { mode: "manual", k, seed: 42 };
                const payload = { rows, columns, mapping, formats, options };
                let response;

                if (processingMode === "client") {
                    // Run RFM and K-means inside the Web Worker.
                    response = await runTask("CALCULATE_SEGMENTATION", payload);
                } else if (processingMode === "server") {
                    // POST /api/analyses/segmentation.
                    if (!token) {
                        throw new Error("Authentication is required for server-side analysis.");
                    }

                    response = await requestSegmentation(
                        {
                            ...payload,
                            ...(historySessionKey ? { sessionKey: historySessionKey } : {}),
                            ...(filename ? { filename } : {})
                        },
                        token
                    );
                } else {
                    throw new Error("Unsupported computation mode.");
                }

                // Ignore responses from outdated configurations or datasets.
                if (!active) return;

                const segmentation = response?.result?.segmentation ?? response?.segmentation;

                if (!segmentation) {
                    throw new Error("The segmentation response is empty.");
                }

                const metrics = operationMetrics(
                    response.metrics,
                    processingMode,
                    "segmentationMs",
                    performance.now() - startTime
                );

                // Cache only successful calculations.
                cacheRef.current.entries.set(configKey, {
                    segmentation,
                    metrics
                });

                setState({
                    sessionKey,
                    segmentation,
                    metrics,
                    loading: false,
                    error: null
                });
            } catch (error) {
                if (active) trial?.finish("segmentation_error");
                if (!active) return;

                // Keep the last successful result when recalculation fails.
                setState((previous) => ({
                    ...(previous.sessionKey === sessionKey
                        ? previous
                        : createInitialState(sessionKey)),
                    loading: false,
                    error:
                        error?.name === "AbortError"
                            ? "The analysis was canceled."
                            : error?.message || "Failed to calculate customer segmentation."
                }));
            }
        }

        if (trial) trial.launch(() => active, calculateSegmentation);
        else calculateSegmentation();

        // Prevent outdated asynchronous responses from updating state.
        return () => {
            active = false;
        };
    }, [
        enabled,
        rows,
        columns,
        mapping,
        formats,
        validationResult,
        processingMode,
        runTask,
        token,
        mode,
        k,
        configKey,
        sessionKey,
        historySessionKey,
        trial,
        filename,
        retryCount
    ]);

    // Never expose results belonging to a previous dataset/session.
    const visibleState =
        state.sessionKey === sessionKey
            ? state
            : {
                  ...createInitialState(sessionKey),
                  loading: enabled
              };

    return {
        ...visibleState,
        retry
    };
}
