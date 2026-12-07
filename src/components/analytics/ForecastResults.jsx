// import { useForecastAnalysis } from "../../hooks/useForecastAnalysis.js";
// import { formatMoney } from "../../utils/formatMoney.js";
// import SalesForecastChart from "./SalesForecastChart.jsx";
// import "./ForecastResults.css";

// // Format forecast evaluation metrics for display.
// function formatMetric(value) {
//     return Number.isFinite(value) ? value.toFixed(2) : "N/A";
// }

// // Display model predictions, evaluation KPIs, and the sales chart.
// export default function ForecastResults({ upload, token }) {
//     const { forecast, historicalPoints, loading, error, retry } = useForecastAnalysis({
//         upload,
//         token,
//         enabled: true
//     });

//     if (loading) {
//         return (
//             <section className="analysis-empty-section">
//                 <h2>Sales Forecasts</h2>
//                 <p role="status">Calculating sales forecast...</p>
//             </section>
//         );
//     }

//     if (error) {
//         return (
//             <section className="analysis-empty-section">
//                 <h2>Sales Forecasts</h2>
//                 <p role="alert">{error}</p>
//                 <button type="button" onClick={retry}>
//                     Try again
//                 </button>
//             </section>
//         );
//     }

//     if (!forecast) return null;

//     // Read the final seven-day prediction from analytics-core.
//     const finalForecast = forecast.finalForecast ?? forecast;
//     const predictions = finalForecast.regression ?? [];

//     // Read evaluation metrics from the held-out test period.
//     const evaluation = forecast.evaluation?.test;
//     const modelMAE = evaluation?.regression?.metrics?.mae ?? evaluation?.regression?.mae;
//     const baselineMAE = evaluation?.naive?.metrics?.mae ?? evaluation?.naive?.mae;

//     // Calculate total predicted revenue for the next seven days.
//     const forecastedSales = predictions.reduce((total, point) => total + point.predictedRevenue, 0);

//     if (
//         predictions.length !== 7 ||
//         predictions.some((point) => !point.date || !Number.isFinite(point.predictedRevenue))
//     ) {
//         return (
//             <section className="analysis-empty-section">
//                 <h2>Sales Forecasts</h2>
//                 <p role="alert">The forecast contains invalid prediction data.</p>
//             </section>
//         );
//     }

//     return (
//         <div className="forecast-results">
//             <div className="forecast-kpi-grid">
//                 <article className="forecast-kpi">
//                     <h3>Forecasted Sales</h3>
//                     <p className="forecast-kpi__value">
//                         {Number.isFinite(forecastedSales)
//                             ? formatMoney(forecastedSales.toFixed(6))
//                             : "N/A"}
//                     </p>
//                     <span className="forecast-kpi__description">
//                         Predicted revenue for the next 7 days
//                     </span>
//                 </article>

//                 <article className="forecast-kpi">
//                     <h3>Model MAE</h3>
//                     <p className="forecast-kpi__value">{formatMetric(modelMAE)}</p>
//                     <span className="forecast-kpi__description">
//                         Linear regression · test period
//                     </span>
//                 </article>

//                 <article className="forecast-kpi">
//                     <h3>Baseline MAE</h3>
//                     <p className="forecast-kpi__value">{formatMetric(baselineMAE)}</p>
//                     <span className="forecast-kpi__description">Naive baseline · test period</span>
//                 </article>
//             </div>

//             <SalesForecastChart historicalPoints={historicalPoints} forecastPoints={predictions} />

//             <p className="forecast-results__note">
//                 Forecasts are estimates based on historical sales. Actual results may differ.
//             </p>
//         </div>
//     );
// }

import { useForecastAnalysis } from "../../hooks/useForecastAnalysis.js";
import ForecastResultsView from "./ForecastResultsView.jsx";

// Run forecasting and display the result using a presentation component.
export default function ForecastResults({ upload, token }) {
    const { forecast, historicalPoints, loading, error, retry } = useForecastAnalysis({
        upload,
        token,
        enabled: true
    });

    if (loading) {
        return (
            <section className="analysis-empty-section">
                <h2>Sales Forecasts</h2>
                <p role="status">Calculating sales forecast...</p>
            </section>
        );
    }

    if (error) {
        return (
            <section className="analysis-empty-section">
                <h2>Sales Forecasts</h2>
                <p role="alert">{error}</p>

                <button type="button" onClick={retry}>
                    Try again
                </button>
            </section>
        );
    }

    return <ForecastResultsView forecast={forecast} historicalPoints={historicalPoints} />;
}
