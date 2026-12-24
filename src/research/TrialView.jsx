import { Component, lazy, Suspense, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Workspace } from "../components/layout/AppLayout.jsx";
import UploadPage from "../pages/UploadPage.jsx";

const AnalysisPage = lazy(() => import("../pages/AnalysisPage.jsx"));

class TrialBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    componentDidCatch() {
        this.props.trial.finish("render");
    }
    render() {
        return this.state.failed ? null : this.props.children;
    }
}

export default function TrialView({ trial, stop, settled, pause }) {
    const location = useLocation();
    const { runId, mode, datasetId, executionOrder } = trial.record;
    const analysis = location.state?.analysisRun === runId;
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (!analysis) {
                window.scrollTo(0, 0);
                const button = trial.continueRef.current;
                if (!button || button.disabled) trial.finish("validation");
                else button.click();
            }
        });
        return () => {
            cancelAnimationFrame(frame);
        };
    }, [analysis, trial, runId]);
    return (
        <>
            <div className="trial-controls" data-trial={runId}>
                <span role="status">
                    #{executionOrder} {datasetId} / {mode} ·{" "}
                    {settled
                        ? (trial.record.errorCategory ?? "KPI observed") + " · draining tasks"
                        : "90 s limit"}
                </span>
                <button onClick={pause}>Pause after group</button>
                <button onClick={stop}>Stop series</button>
            </div>
            <div
                onClickCapture={(event) => {
                    if (!trial.continueRef.current?.contains(event.target)) {
                        event.preventDefault();
                        event.stopPropagation();
                    }
                }}
            >
                <TrialBoundary trial={trial}>
                    <Workspace upload={trial.upload} title={analysis ? "Analysis" : "Upload data"}>
                        <Suspense fallback={<p role="status">Loading page...</p>}>
                            {analysis ? <AnalysisPage /> : <UploadPage />}
                        </Suspense>
                    </Workspace>
                </TrialBoundary>
            </div>
        </>
    );
}
