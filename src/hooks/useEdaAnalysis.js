import { useEffect, useState } from "react";
import { apiRequest } from "../api/apiClient.js";
import { durationMs, operationMetrics } from "../utils/operationMetrics.js";

// Run EDA in the selected computation environment.
export function useEdaAnalysis({ upload, token, enabled = true, historySessionKey = null }) {
    const [eda, setEda] = useState(null);
    const [metrics, setMetrics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [retryCount, setRetryCount] = useState(0);

    const {
        runTask,
        processingMode,
        validationResult,
        fullRows,
        columns,
        confirmedMapping,
        formats
    } = upload;

    const trial = upload?.trial;
    const filename = upload?.file?.name ?? null;

    // Allow users to retry analysis after an error.
    function retry() {
        setRetryCount((count) => count + 1);
    }

    // Execute EDA when the Analysis page receives a validated dataset.
    useEffect(() => {
        // Skip calculation until the analysis is enabled.
        if (!enabled) return;
        let cancelled = false;

        // Start Client-side analysis using the existing Web Worker.
        async function runClientEda() {
            const response = await runTask("CALCULATE_EDA", {
                result: validationResult,
                mapping: confirmedMapping,
                columns,
                fullRows
            });

            return {
                eda: response.result,
                metrics: {
                    ...response.metrics,
                    edaMs: durationMs(response.metrics?.computationMs)
                }
            };
        }

        // Start Server-side analysis using the authenticated REST API.
        async function runServerEda() {
            if (!token) {
                throw new Error("Please sign in to use server-side processing.");
            }

            const body = {
                rows: fullRows,
                columns,
                mapping: confirmedMapping,
                formats,
                ...(historySessionKey ? { sessionKey: historySessionKey } : {}),
                ...(filename ? { filename } : {})
            };

            // Measure the actual size of the JSON request.
            const requestSizeMB = new Blob([JSON.stringify(body)]).size / (1024 * 1024);

            console.log("Server EDA request size:", requestSizeMB.toFixed(2), "MB");

            return apiRequest("/analyses/eda", {
                method: "POST",
                token,
                body
            });
        }

        // Choose exactly one computation path and store its result.
        async function execute() {
            setLoading(true);
            setError("");
            setEda(null);
            setMetrics(null);

            if (
                !validationResult ||
                !confirmedMapping ||
                !fullRows.length ||
                !formats.date ||
                !formats.amount
            ) {
                setError("Please complete CSV validation before analysis.");
                setLoading(false);
                return;
            }

            try {
                const startTime = performance.now();

                let response;

                if (processingMode === "client") {
                    response = await runClientEda();
                } else if (processingMode === "server") {
                    response = await runServerEda();
                } else {
                    throw new Error("Unsupported processing mode.");
                }

                if (cancelled) return;

                if (
                    !response?.eda ||
                    (trial &&
                        (typeof response.eda.totalRevenue !== "string" ||
                            !/^-?\d+(\.\d{1,6})?$/.test(response.eda.totalRevenue)))
                ) {
                    throw new Error("The analysis returned no EDA results.");
                }

                const elapsedMs = durationMs(performance.now() - startTime);
                setEda(response.eda);

                setMetrics({
                    ...operationMetrics(response.metrics, processingMode, "edaMs", elapsedMs),
                    elapsedMs
                });
            } catch (err) {
                if (!cancelled) trial?.finish("eda_error");
                if (cancelled) return;

                setError(err.message || "Failed to calculate EDA.");
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        if (trial) trial.launch(() => !cancelled, execute);
        else execute();

        // Ignore outdated results after navigation or input changes.
        return () => {
            cancelled = true;
        };
    }, [
        enabled,
        runTask,
        processingMode,
        validationResult,
        fullRows,
        columns,
        confirmedMapping,
        formats,
        token,
        historySessionKey,
        trial,
        filename,
        retryCount
    ]);

    return {
        eda,
        metrics,
        loading,
        error,
        retry
    };
}
