import { useContext, useState } from "react";

import { UploadContext } from "../context/UploadContext";

import { formatMoney } from "../utils/formatMoney.js";

import KpiCard from "../components/analytics/KpiCard";
import SalesDynamicsChart from "../components/analytics/SalesDynamicsChart";
import SalesByCategoryChart from "../components/analytics/SalesByCategoryChart.jsx";
import AnalysisTabs from "../components/analytics/AnalysisTabs";
import ForecastResultsView from "../components/analytics/ForecastResultsView.jsx";
import SegmentationResultsView from "../components/analytics/SegmentationResultsView.jsx";

import { useAuth } from "../hooks/useAuth";
import { useAnalysisExecution } from "../hooks/useAnalysisExecution.js";
import BestSalesDays from "../components/analytics/BestSalesDays";
import RevenueConcentrationChart from "../components/analytics/RevenueConcentrationChart";

import "../css/Analysis.css";

// Display completed EDA calculations without managing their execution.
function EdaResults({ eda }) {
    const {
        totalRevenue,
        numberOfOrders,
        averageOrderValue,
        uniqueCustomers,
        monthlyChanges,
        monthlySales,
        dailySales,
        salesByCategory,
        monthlySalesByCategory,
        dailySalesByCategory,
        salesPerformanceHeatmap,
        revenueConcentration
    } = eda;

    return (
        <div className="analysis-content">
            <div className="kpi-grid">
                <KpiCard
                    title="Total Sales"
                    value={formatMoney(totalRevenue)}
                    change={monthlyChanges?.changes?.totalSales}
                />

                <KpiCard
                    title="Orders"
                    value={numberOfOrders?.toLocaleString()}
                    change={monthlyChanges?.changes?.orders}
                />

                <KpiCard
                    title="Customers"
                    value={uniqueCustomers?.toLocaleString()}
                    change={monthlyChanges?.changes?.customers}
                />

                <KpiCard
                    title="Average Order Value"
                    value={formatMoney(averageOrderValue)}
                    change={monthlyChanges?.changes?.averageOrderValue}
                />
            </div>

            <div className="analysis-charts-grid">
                <div className="analysis-charts-grid__wide">
                    <SalesDynamicsChart monthlySales={monthlySales} dailySales={dailySales} />
                </div>
                <SalesByCategoryChart
                    data={salesByCategory}
                    monthlyData={monthlySalesByCategory}
                    dailyData={dailySalesByCategory}
                />
                <RevenueConcentrationChart data={revenueConcentration} />
                <div className="analysis-charts-grid__wide">
                    <BestSalesDays data={salesPerformanceHeatmap} />
                </div>
            </div>
        </div>
    );
}

// Display all available analytical operations independently.
export default function AnalysisPage() {
    const [activeTab, setActiveTab] = useState("eda");

    const upload = useContext(UploadContext);
    const { token } = useAuth();

    // Run all available analyses independently of the selected tab.
    const analysis = useAnalysisExecution({
        upload,
        token
    });

    const {
        eda: edaResult,
        forecast: forecastResult,
        segmentation: segmentationResult,
        segmentationMode,
        setSegmentationMode,
        segmentationK,
        setSegmentationK
    } = analysis;

    const { eda, loading, error, retry } = edaResult;

    const validationResult = upload?.validationResult;
    const mapping = upload?.confirmedMapping;
    const processingMode = upload?.processingMode;

    const modeLabel =
        processingMode === "server" ? "Server-side processing" : "Client-side processing";

    // A validated dataset is required to open the analysis dashboard.
    if (!validationResult || !mapping) {
        return (
            <section className="analysis-page">
                <h1>Analysis results</h1>
                <p>Upload and validate a CSV file to view analytics.</p>
            </section>
        );
    }

    return (
        <section className="analysis-page">
            <header className="analysis-page-header">
                <h1>Analysis results</h1>

                <p className="analysis-description">{modeLabel}</p>
            </header>

            <AnalysisTabs activeTab={activeTab} onChange={setActiveTab} />

            {/* EDA manages its own loading, error and success states. */}
            {activeTab === "eda" &&
                (loading ? (
                    <div className="analysis-content">
                        <p role="status">
                            {processingMode === "server"
                                ? "Calculating EDA on the server..."
                                : "Calculating EDA in your browser..."}
                        </p>
                    </div>
                ) : error ? (
                    <div className="analysis-content">
                        <div role="alert">
                            <p>{error}</p>

                            <button type="button" onClick={retry}>
                                Try again
                            </button>
                        </div>
                    </div>
                ) : eda ? (
                    <EdaResults eda={eda} />
                ) : (
                    <div className="analysis-content">
                        <p role="status">No EDA results available.</p>
                    </div>
                ))}

            {/* Forecasting is independent of the EDA calculation state. */}
            {activeTab === "forecasts" && (
                <section className="analysis-content">
                    {forecastResult.loading ? (
                        <p role="status">Calculating sales forecast...</p>
                    ) : forecastResult.error ? (
                        <div role="alert">
                            <p>{forecastResult.error}</p>

                            <button type="button" onClick={forecastResult.retry}>
                                Try again
                            </button>
                        </div>
                    ) : (
                        <ForecastResultsView
                            forecast={forecastResult.forecast}
                            historicalPoints={forecastResult.historicalPoints}
                        />
                    )}
                </section>
            )}

            {/* Segmentation can recalculate K without affecting other tabs. */}
            {activeTab === "segmentation" && (
                <SegmentationResultsView
                    segmentation={segmentationResult.segmentation}
                    loading={segmentationResult.loading}
                    error={segmentationResult.error}
                    retry={segmentationResult.retry}
                    mode={segmentationMode}
                    onModeChange={(nextMode) => {
                        const settings = segmentationResult.segmentation?.settings;

                        // Preserve automatically selected K in Manual mode.
                        if (
                            segmentationMode === "auto" &&
                            nextMode === "manual" &&
                            settings?.mode === "auto" &&
                            Number.isInteger(settings.k)
                        ) {
                            setSegmentationK(settings.k);
                        }

                        setSegmentationMode(nextMode);
                    }}
                    k={segmentationK}
                    onKChange={setSegmentationK}
                />
            )}
        </section>
    );
}
