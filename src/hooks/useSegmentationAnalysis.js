import { useCallback, useEffect, useState } from "react";
import { requestSegmentation } from "../api/segmentationApi.js";

// Run customer segmentation in the browser or on the backend.
export function useSegmentationAnalysis({ upload, token, enabled = false, mode = "auto", k = 3 }) {
    const [state, setState] = useState({
        segmentation: null,
        metrics: null,
        loading: false,
        error: null
    });

    const [retryCount, setRetryCount] = useState(0);

    const rows = upload?.fullRows;
    const columns = upload?.columns;
    const mapping = upload?.confirmedMapping;
    const formats = upload?.formats;
    const validationResult = upload?.validationResult;
    const processingMode = upload?.processingMode;
    const runTask = upload?.runTask;

    // Retry the segmentation calculation after an error.
    const retry = useCallback(() => {
        setRetryCount((count) => count + 1);
    }, []);

    // Run segmentation when its tab or configuration becomes active.
    useEffect(() => {
        if (!enabled) return;

        let active = true;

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
                    segmentation: null,
                    metrics: null,
                    loading: false,
                    error: "Upload and validate a CSV file before segmentation."
                });
                return;
            }

            // Customer and order identifiers are required for RFM.
            if (!mapping.customerId || !mapping.orderId) {
                setState({
                    segmentation: null,
                    metrics: null,
                    loading: false,
                    error: "Customer ID and Order ID columns are required for segmentation."
                });
                return;
            }

            const options =
                mode === "auto" ? { mode: "auto", seed: 42 } : { mode: "manual", k, seed: 42 };

            const payload = {
                rows,
                columns,
                mapping,
                formats,
                options
            };

            setState({
                segmentation: null,
                metrics: null,
                loading: true,
                error: null
            });

            try {
                let response;

                if (processingMode === "client") {
                    // Calculate RFM and K-means entirely inside the Web Worker.
                    response = await runTask("CALCULATE_SEGMENTATION", payload);
                } else if (processingMode === "server") {
                    // POST /api/analyses/segmentation — run K-means on Node.js.
                    if (!token) {
                        throw new Error("Authentication is required for server-side analysis.");
                    }

                    response = await requestSegmentation(payload, token);
                } else {
                    throw new Error("Unsupported computation mode.");
                }

                if (!active) return;

                // Support the Worker and backend response structures.
                const segmentation = response?.result?.segmentation ?? response?.segmentation;

                if (!segmentation) {
                    throw new Error("The segmentation response is empty.");
                }

                setState({
                    segmentation,
                    metrics: response.metrics ?? null,
                    loading: false,
                    error: null
                });
            } catch (error) {
                if (!active) return;

                setState({
                    segmentation: null,
                    metrics: null,
                    loading: false,
                    error:
                        error?.name === "AbortError"
                            ? "The analysis was canceled."
                            : error?.message || "Failed to calculate customer segmentation."
                });
            }
        }

        calculateSegmentation();

        // Ignore outdated results when the configuration or tab changes.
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
        retryCount
    ]);

    return {
        ...state,
        retry
    };
}
