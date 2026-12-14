import "./ChartHeading.css";
import { useState } from "react";

import { formatMoney } from "../../utils/formatMoney.js";
import SalesForecastChart from "./SalesForecastChart.jsx";
import ForecastInsights from "./ForecastInsights.jsx";
import FeatureImportanceChart from "./FeatureImportanceChart.jsx";
import LocalShapWaterfall from "./LocalShapWaterfall.jsx";

import "./ForecastResults.css";
import KpiCard from "./KpiCard.jsx";

// Format forecast evaluation metrics for display.
function formatMetric(value) {
    return Number.isFinite(value) ? value.toFixed(2) : "N/A";
}

// Display the forecast dashboard without running ML calculations.
export default function ForecastResultsView({ forecast, historicalPoints = [] }) {
    const [explanationTab, setExplanationTab] = useState("importance");

    if (!forecast) return null;

    // Read the final OLS forecast and its SHAP explanations.
    const finalForecast = forecast.finalForecast ?? forecast;
    const predictions = finalForecast.regression ?? [];
    const explainability = finalForecast.explainability;

    // Read model evaluation metrics from the test period.
    const evaluation = forecast.evaluation?.test;
    const modelMAE = evaluation?.regression?.metrics?.mae ?? evaluation?.regression?.mae;

    const baselineMAE = evaluation?.naive?.metrics?.mae ?? evaluation?.naive?.mae;

    // Validate the seven-day predictions before rendering.
    if (
        predictions.length !== 7 ||
        predictions.some((point) => !point.date || !Number.isFinite(point.predictedRevenue))
    ) {
        return (
            <section className="analysis-empty-section">
                <h2>Sales Forecasts</h2>
                <p role="alert">The forecast contains invalid prediction data.</p>
            </section>
        );
    }

    // Calculate total forecast revenue for the next seven days.
    const forecastedSales = predictions.reduce((total, point) => total + point.predictedRevenue, 0);

    const hasFeatureImportance = Boolean(explainability?.featureImportance);

    const hasLocalExplanations = Boolean(explainability?.forecasts?.length);

    const hasExplanations = hasFeatureImportance || hasLocalExplanations;

    return (
        <div className="forecast-results forecast-dashboard">
            {/* Main dashboard heading. */}
            <div className="forecast-dashboard__heading">
                <div className="chart-heading">
                    <h2>Sales Forecast</h2>
                    <p>Revenue predictions and model insights</p>
                </div>
            </div>

            {/* Display forecast metrics using the shared KPI component. */}
            <div className="kpi-grid kpi-grid--three-columns">
                <KpiCard
                    title="Forecasted Sales"
                    value={
                        Number.isFinite(forecastedSales)
                            ? formatMoney(forecastedSales.toFixed(6))
                            : "N/A"
                    }
                    description="Predicted revenue for the next 7 days"
                />

                <KpiCard
                    title="Model MAE"
                    value={formatMetric(modelMAE)}
                    description="Linear regression on test period"
                />

                <KpiCard
                    title="Baseline MAE"
                    value={formatMetric(baselineMAE)}
                    description="Naive baseline on test period"
                />
            </div>

            {/* Main forecast and model insights appear side by side. */}
            <div className="forecast-dashboard__main-grid">
                <SalesForecastChart
                    historicalPoints={historicalPoints}
                    forecastPoints={predictions}
                />

                <ForecastInsights
                    modelMAE={modelMAE}
                    baselineMAE={baselineMAE}
                    featureImportance={explainability?.featureImportance}
                />
            </div>

            {/* Present one explanation view at a time. */}
            {hasExplanations && (
                <section
                    className="forecast-dashboard__explanations"
                    aria-label="Understanding Your Forecast"
                >
                    <div className="forecast-dashboard__explanations-heading">
                        <h3>Understanding Your Forecast</h3>

                        <p>Explore how calendar features contribute to the model's predictions.</p>
                    </div>

                    <div
                        className="forecast-dashboard__tabs"
                        role="group"
                        aria-label="Forecast explanation view"
                    >
                        <button
                            type="button"
                            className={
                                explanationTab === "importance"
                                    ? "forecast-dashboard__tab forecast-dashboard__tab--active"
                                    : "forecast-dashboard__tab"
                            }
                            aria-pressed={explanationTab === "importance"}
                            onClick={() => setExplanationTab("importance")}
                            disabled={!hasFeatureImportance}
                        >
                            Feature Importance
                        </button>

                        <button
                            type="button"
                            className={
                                explanationTab === "day"
                                    ? "forecast-dashboard__tab forecast-dashboard__tab--active"
                                    : "forecast-dashboard__tab"
                            }
                            aria-pressed={explanationTab === "day"}
                            onClick={() => setExplanationTab("day")}
                            disabled={!hasLocalExplanations}
                        >
                            Explain a Day
                        </button>
                    </div>

                    {explanationTab === "importance" && hasFeatureImportance && (
                        <FeatureImportanceChart
                            featureImportance={explainability.featureImportance}
                        />
                    )}

                    {explanationTab === "day" && hasLocalExplanations && (
                        <LocalShapWaterfall explanations={explainability.forecasts} />
                    )}

                    <p className="forecast-dashboard__disclaimer">
                        SHAP explains the model's predictions, not the real causes of sales changes.
                    </p>
                </section>
            )}
        </div>
    );
}
