import { useState } from "react";
import { useSegmentationAnalysis } from "../../hooks/useSegmentationAnalysis.js";
import SegmentationResultsView from "./SegmentationResultsView.jsx";

// Manage segmentation settings and pass calculated results to the UI.
export default function SegmentationResults({ upload, token }) {
    const [mode, setMode] = useState("auto");
    const [k, setK] = useState(3);

    // Run K-means in the selected computation environment.
    const { segmentation, loading, error, retry } = useSegmentationAnalysis({
        upload,
        token,
        enabled: true,
        mode,
        k
    });

    return (
        <SegmentationResultsView
            segmentation={segmentation}
            loading={loading}
            error={error}
            retry={retry}
            mode={mode}
            onModeChange={setMode}
            k={k}
            onKChange={setK}
        />
    );
}
