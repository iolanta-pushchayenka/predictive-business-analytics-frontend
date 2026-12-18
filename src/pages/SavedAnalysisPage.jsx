import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useSavedAnalysis } from "../hooks/useSavedAnalysis.js";
import AnalysisTabs from "../components/analytics/AnalysisTabs";
import EdaResultsView from "../components/analytics/EdaResultsView.jsx";
import ForecastResultsView from "../components/analytics/ForecastResultsView.jsx";
import SegmentationResultsView from "../components/analytics/SegmentationResultsView.jsx";
import "../css/Analysis.css";
import "../components/history/HistoryPage.css";

function SavedResults({ data }) {
    const [selectedTab, setSelectedTab] = useState(null);
    const activeTab = data.availableTabs.includes(selectedTab)
        ? selectedTab
        : data.availableTabs[0];

    if (!activeTab) {
        return (
            <section className="analysis-empty-section" role="status">
                <p>No results are available for this saved analysis.</p>
            </section>
        );
    }

    return (
        <>
            <AnalysisTabs
                availableTabs={data.availableTabs}
                activeTab={activeTab}
                onChange={setSelectedTab}
            />
            {activeTab === "eda" && <EdaResultsView eda={data.eda} />}
            {activeTab === "forecasts" && (
                <section className="analysis-content">
                    <ForecastResultsView
                        forecast={data.forecast}
                        historicalPoints={data.historicalPoints}
                    />
                </section>
            )}
            {activeTab === "segmentation" && (
                <SegmentationResultsView segmentation={data.segmentation} readOnly />
            )}
        </>
    );
}

export default function SavedAnalysisPage() {
    const { analysisId } = useParams();
    const { token } = useAuth();
    const { data, loading, error, retry } = useSavedAnalysis({ analysisId, token });
    const { filename, name, dataset } = data?.metadata ?? {};
    const { minDate, maxDate } = dataset ?? {};

    return (
        <section className="analysis-page">
            <header className="analysis-page-header">
                <Link to="/history" className="saved-analysis-back">
                    <ArrowLeft size={16} aria-hidden="true" />
                    Back to History
                </Link>
                <h1 className="saved-analysis-title">{filename || name || "Saved analysis"}</h1>
                {minDate && maxDate && (
                    <p className="analysis-description">
                        Dataset period: <time dateTime={minDate}>{minDate}</time>
                        {minDate !== maxDate && (
                            <>
                                {" "}
                                – <time dateTime={maxDate}>{maxDate}</time>
                            </>
                        )}
                    </p>
                )}
            </header>
            {loading && <p role="status">Loading saved analysis...</p>}
            {error && (
                <div role="alert">
                    <p>{error}</p>
                    <button className="history-card__open" type="button" onClick={retry}>
                        Try again
                    </button>
                </div>
            )}
            {data && <SavedResults key={analysisId} data={data} />}
        </section>
    );
}
