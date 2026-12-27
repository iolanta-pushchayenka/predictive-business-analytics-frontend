import { useCallback, useEffect, useState } from "react";
import { requestForecast } from "../api/forecastApi.js";
import { operationMetrics } from "../utils/operationMetrics.js";

// Run forecasting and prepare historical data for its visualization.
export function useForecastAnalysis({ upload, token, enabled = false, historySessionKey = null }) {
    const [state, setState] = useState({
        forecast: null,
        historicalPoints: [],
        metrics: null,
        loading: false,
        error: null
    });

    const [retryCount, setRetryCount] = useState(0);
    const trial = upload?.trial;
    const filename = upload?.file?.name ?? null;

    const rows = upload?.fullRows;
    const columns = upload?.columns;
    const mapping = upload?.confirmedMapping;
    const formats = upload?.formats;
    const validationResult = upload?.validationResult;
    const processingMode = upload?.processingMode;
    const runTask = upload?.runTask;

    // Retry forecasting after an error.
    const retry = useCallback(() => {
        setRetryCount((count) => count + 1);
    }, []);

    // Start calculations when the Forecasts tab becomes active.
    useEffect(() => {
        if (!enabled) return;

        let active = true;

        async function calculateForecast() {
            if (
                !rows?.length ||
                !columns?.length ||
                !mapping ||
                !formats?.date ||
                !formats?.amount ||
                validationResult?.integrity?.status !== "passed"
            ) {
                setState({
                    forecast: null,
                    historicalPoints: [],
                    metrics: null,
                    loading: false,
                    error: "Upload and validate a CSV file before forecasting."
                });
                return;
            }

            setState({
                forecast: null,
                historicalPoints: [],
                metrics: null,
                loading: true,
                error: null
            });

            try {
                const startTime = performance.now();
                const payload = { rows, columns, mapping, formats };
                let response;

                if (processingMode === "client") {
                    // Calculate the model entirely in the browser.
                    response = await runTask("CALCULATE_FORECAST", payload);
                } else if (processingMode === "server") {
                    // POST /api/analyses/forecast — calculate on Node.js.
                    if (!token) {
                        throw new Error("Authentication is required for server-side analysis.");
                    }

                    response = await requestForecast(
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

                if (!active) return;

                const forecast =
                    response?.result?.forecast ??
                    response?.result?.result?.forecast ??
                    response?.forecast ??
                    response?.result;

                if (!forecast) {
                    throw new Error("The forecasting response is empty.");
                }

                const metrics = operationMetrics(
                    response.metrics,
                    processingMode,
                    "forecastMs",
                    performance.now() - startTime
                );

                // Build historical chart points without contacting the backend.
                const historyResponse = await runTask("BUILD_FORECAST_HISTORY", payload);

                if (!active) return;

                setState({
                    forecast,
                    historicalPoints: historyResponse.result,
                    metrics,
                    loading: false,
                    error: null
                });
            } catch (error) {
                if (active) trial?.finish("forecast_error");
                if (!active) return;

                setState({
                    forecast: null,
                    historicalPoints: [],
                    metrics: null,
                    loading: false,
                    error:
                        error?.name === "AbortError"
                            ? "The analysis was canceled."
                            : error?.message || "Failed to calculate the sales forecast."
                });
            }
        }

        if (trial) trial.launch(() => active, calculateForecast);
        else calculateForecast();

        // Prevent outdated asynchronous results from updating React state.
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
        historySessionKey,
        trial,
        filename,
        retryCount
    ]);

    return {
        ...state,
        retry
    };
}
