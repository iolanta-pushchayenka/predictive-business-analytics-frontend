import { useState } from "react";
import { useEdaAnalysis } from "./useEdaAnalysis.js";
import { useForecastAnalysis } from "./useForecastAnalysis.js";
import { useSegmentationAnalysis } from "./useSegmentationAnalysis.js";

// Manage EDA, forecasting, and segmentation in one analysis session.
export function useAnalysisExecution({ upload, token }) {
    const [segmentationMode, setSegmentationMode] = useState("auto");
    const [segmentationK, setSegmentationK] = useState(3);
    const historySessionKey = upload?.historySessionKey ?? null;

    // Calculate EDA for the current dataset.
    const edaResult = useEdaAnalysis({
        upload,
        token,
        enabled: true,
        historySessionKey
    });

    // Calculate the seven-day sales forecast for the same dataset.
    const forecastResult = useForecastAnalysis({
        upload,
        token,
        enabled: true,
        historySessionKey
    });

    // Calculate customer segmentation using automatic or manual K.
    const segmentationResult = useSegmentationAnalysis({
        upload,
        token,
        enabled: true,
        mode: segmentationMode,
        k: segmentationK,
        historySessionKey
    });

    const loading = edaResult.loading || forecastResult.loading || segmentationResult.loading;

    return {
        eda: edaResult,
        forecast: forecastResult,
        segmentation: segmentationResult,
        segmentationMode,
        setSegmentationMode,
        segmentationK,
        setSegmentationK,
        loading
    };
}
