import {
    parseCsv,
    calculateEda,
    profileDataset,
    validateMapping,
    validateDataset,
    detectDataFormats,
    runForecast,
    selectAnalysisRows,
    runSegmentation
} from "analytics-core";

import { buildDailyRevenue } from "../utils/buildDailyRevenue.js";

// Execute a supported analysis task inside the Web Worker.
async function executeTask(type, payload) {
    console.count(`[Worker task] ${type}`);
    switch (type) {
        case "PARSE_PREVIEW":
            return parseCsv(payload.file, { previewRows: 5 });

        case "PARSE_FULL":
            return parseCsv(payload.file);

        case "PROFILE_DATASET": {
            const { rows, columns, mapping } = payload;

            // Check column mapping before profiling the dataset.
            validateMapping(columns, mapping);

            return profileDataset(rows, columns, mapping);
        }

        case "VALIDATE_DATASET": {
            const { rows, columns, mapping, formats } = payload;

            // Normalize, validate, and prepare analysis results.
            return validateDataset(rows, columns, mapping, formats);
        }

        case "DETECT_FORMATS": {
            const { rows, columns, mapping } = payload;

            // Check column mapping before detecting data formats.
            validateMapping(columns, mapping);

            // Evaluate supported date and amount formats.
            return detectDataFormats(rows, mapping);
        }

        case "CALCULATE_EDA":
            return calculateEda(payload);

        case "CALCULATE_FORECAST": {
            const { rows, columns, mapping, formats } = payload;

            // Validate and normalize the dataset using the shared preparation pipeline.
            const preparedDataset = validateDataset(rows, columns, mapping, formats);

            // Select records eligible for daily sales forecasting.
            const { rows: forecastRows } = selectAnalysisRows(preparedDataset, "dailySalesTrends");

            // Run the forecasting model using the same library as the backend.
            const forecast = runForecast(forecastRows);

            return {
                forecast,
                validation: preparedDataset
            };
        }

        case "CALCULATE_SEGMENTATION": {
            const { rows, columns, mapping, formats, options } = payload;

            // Validate and prepare CSV records using the shared library.
            const preparedDataset = validateDataset(rows, columns, mapping, formats);

            // Customer segmentation requires customer and order identifiers.
            if (!mapping.customerId || !mapping.orderId) {
                throw new Error("Customer ID and Order ID columns are required for segmentation.");
            }

            // Run RFM segmentation and K-means entirely in the browser.
            const segmentation = runSegmentation(
                preparedDataset.preparedRows,
                mapping,
                options ?? {}
            );

            return {
                segmentation,
                validation: preparedDataset
            };
        }

        case "BUILD_FORECAST_HISTORY": {
            const { rows, columns, mapping, formats } = payload;

            // Prepare the same eligible sales records used for forecasting.
            const preparedDataset = validateDataset(rows, columns, mapping, formats);

            const { rows: salesRows } = selectAnalysisRows(preparedDataset, "dailySalesTrends");

            // Aggregate actual revenue for the forecast chart.
            return buildDailyRevenue(salesRows);
        }

        default:
            throw new Error(`Unknown analysis task: ${String(type)}`);
    }
}

// Receive tasks, execute them, and return results or errors.
self.onmessage = async (event) => {
    const { id, type, payload } = event.data ?? {};

    try {
        const startTime = performance.now();

        const result = await executeTask(type, payload);

        const computationMs = performance.now() - startTime;

        self.postMessage({
            id,
            type: "SUCCESS",
            result,
            metrics: {
                computationMs
            }
        });
    } catch (error) {
        self.postMessage({
            id,
            type: "ERROR",
            error: {
                message:
                    error instanceof Error
                        ? error.message
                        : "An unexpected analysis error occurred."
            }
        });
    }
};
