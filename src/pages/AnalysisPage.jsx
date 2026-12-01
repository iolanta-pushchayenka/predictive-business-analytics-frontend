import { useContext, useState } from "react";

import { UploadContext } from "../context/UploadContext";

import { formatMoney } from "../utils/formatMoney.js";

import KpiCard from "../components/analytics/KpiCard";
import SalesDynamicsChart from "../components/analytics/SalesDynamicsChart";
import SalesByCategoryChart from "../components/analytics/SalesByCategoryChart.jsx";
import AnalysisTabs from "../components/analytics/AnalysisTabs";
import CorrelationMatrix from "../components/analytics/CorrelationMatrix.jsx";
import SalesDistributionChart from "../components/analytics/SalesDistributionChart";

import { useAuth } from "../hooks/useAuth";
import { useEdaAnalysis } from "../hooks/useEdaAnalysis";

import "../css/Analysis.css";

// Display EDA results calculated in the selected processing mode.
export default function AnalysisPage() {
    const [activeTab, setActiveTab] = useState("eda");

    const upload = useContext(UploadContext);
    const { token } = useAuth();

    // Run EDA through Web Worker or Backend depending on the selected mode.
    const { eda, metrics, loading, error, retry } = useEdaAnalysis({
        upload,
        token
    });

    const validationResult = upload?.validationResult;
    const mapping = upload?.confirmedMapping;
    const processingMode = upload?.processingMode;

    const modeLabel =
        processingMode === "server" ? "Server-side processing" : "Client-side processing";

    // Show a message when no validated dataset is available.
    if (!validationResult || !mapping) {
        return (
            <section className="analysis-page">
                <h1>Analysis results</h1>
                <p>Upload and validate a CSV file to view analytics.</p>
            </section>
        );
    }

    // Display errors returned by the Worker or Backend.
    if (error) {
        return (
            <section className="analysis-page">
                <h1>Analysis results</h1>

                <p role="alert">{error}</p>

                <button type="button" onClick={retry}>
                    Try again
                </button>
            </section>
        );
    }

    // Wait until the selected computation environment finishes EDA.
    if (loading || !eda) {
        return (
            <section className="analysis-page">
                <h1>Analysis results</h1>

                <p role="status">
                    {processingMode === "server"
                        ? "Calculating analytics on the server..."
                        : "Calculating analytics in your browser..."}
                </p>
            </section>
        );
    }

    // Read the completed analytics from the shared result structure.
    const {
        totalRevenue,
        numberOfOrders,
        averageOrderValue,
        uniqueCustomers,
        monthlyChanges,
        monthlySales,
        salesByCategory,
        salesDistribution,
        correlationAnalysis
    } = eda;

    return (
        <section className="analysis-page">
            <header className="analysis-page-header">
                <h1>Analysis results</h1>

                <p className="analysis-description">
                    Prepared from {validationResult.report.totalRows.toLocaleString()} records
                    {" · "}
                    {modeLabel}
                </p>
            </header>

            <AnalysisTabs activeTab={activeTab} onChange={setActiveTab} />

            {activeTab === "eda" && (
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
                        <SalesDynamicsChart data={monthlySales} />

                        <SalesByCategoryChart data={salesByCategory} />

                        <SalesDistributionChart data={salesDistribution} />

                        <CorrelationMatrix data={correlationAnalysis} />
                    </div>

                    {metrics && (
                        <p className="analysis-description">Processing mode: {modeLabel}</p>
                    )}
                </div>
            )}

            {activeTab === "forecasts" && (
                <section className="analysis-empty-section">
                    <h2>Sales Forecasts</h2>
                    <p>Sales forecasting is not available yet.</p>
                </section>
            )}

            {activeTab === "segmentation" && (
                <section className="analysis-empty-section">
                    <h2>Customer Segmentation</h2>
                    <p>Customer segmentation is not available yet.</p>
                </section>
            )}
        </section>
    );
}
