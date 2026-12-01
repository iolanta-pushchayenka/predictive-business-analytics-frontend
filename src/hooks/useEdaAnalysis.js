import { useEffect, useState } from "react";
import { apiRequest } from "../api/apiClient.js";

// Run EDA in the selected computation environment.
export function useEdaAnalysis({ upload, token }) {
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

    // Allow users to retry analysis after an error.
    function retry() {
        setRetryCount((count) => count + 1);
    }

    // Execute EDA when the Analysis page receives a validated dataset.
    useEffect(() => {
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
                    edaMs: response.metrics?.computationMs ?? null
                }
            };
        }

        // // Start Server-side analysis using the authenticated REST API.
        // async function runServerEda() {
        //     if (!token) {
        //         throw new Error("Please sign in to use server-side processing.");
        //     }

        //     return apiRequest("/api/analyses/eda", {
        //         method: "POST",
        //         token,
        //         body: {
        //             rows: fullRows,
        //             columns,
        //             mapping: confirmedMapping,
        //             formats
        //         }
        //     });
        // }

        // Start Server-side analysis using the authenticated REST API.
        async function runServerEda() {
            if (!token) {
                throw new Error("Please sign in to use server-side processing.");
            }

            const body = {
                rows: fullRows,
                columns,
                mapping: confirmedMapping,
                formats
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

                const elapsedMs = performance.now() - startTime;

                if (cancelled) return;

                if (!response?.eda) {
                    throw new Error("The analysis returned no EDA results.");
                }

                setEda(response.eda);

                setMetrics({
                    ...response.metrics,
                    elapsedMs,
                    mode: processingMode
                });
            } catch (err) {
                if (cancelled) return;

                setError(err.message || "Failed to calculate EDA.");
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        execute();

        // Ignore outdated results after navigation or input changes.
        return () => {
            cancelled = true;
        };
    }, [
        runTask,
        processingMode,
        validationResult,
        fullRows,
        columns,
        confirmedMapping,
        formats,
        token,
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
