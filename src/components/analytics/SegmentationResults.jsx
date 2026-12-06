import { useState } from "react";
import { useSegmentationAnalysis } from "../../hooks/useSegmentationAnalysis.js";
import SegmentationScatterPlot from "./SegmentationScatterPlot.jsx";
import "./SegmentationResults.css";

const CLUSTER_COLORS = ["#C4B5FD", "#9B70D9", "#6D28D9", "#7C3AED", "#4C1D95"];

const formatNumber = (value, digits = 1) =>
    typeof value === "number"
        ? value.toLocaleString("en-US", {
              maximumFractionDigits: digits
          })
        : "—";

// Display customer segmentation using the Figma dashboard layout.
export default function SegmentationResults({ upload, token }) {
    const [mode, setMode] = useState("auto");
    const [k, setK] = useState(3);

    const { segmentation, loading, error, retry } = useSegmentationAnalysis({
        upload,
        token,
        enabled: true,
        mode,
        k
    });

    const profiles = segmentation?.profiles ?? [];
    const metrics = segmentation?.metrics;
    const settings = segmentation?.settings;
    const customers = segmentation?.customers ?? [];

    const clusterCount = settings?.k ?? profiles.length;

    const silhouetteScore =
        typeof metrics?.silhouetteScore === "number" ? metrics.silhouetteScore.toFixed(4) : "—";

    const modeLabel = settings?.mode === "manual" ? "Manual selection" : "Automatic selection";

    // Controls displayed in the top-right corner of the chart.
    const controls = (
        <div className="segmentation-controls">
            <div className="segmentation-control-field">
                <label htmlFor="segmentation-mode">Number of segments</label>

                <select
                    id="segmentation-mode"
                    value={mode}
                    onChange={(event) => setMode(event.target.value)}
                >
                    <option value="auto">Automatic selection</option>
                    <option value="manual">Manual selection</option>
                </select>
            </div>

            {mode === "manual" && (
                <div className="segmentation-control-field">
                    <label htmlFor="segmentation-k">Number of clusters (K)</label>

                    <select
                        id="segmentation-k"
                        value={k}
                        onChange={(event) => setK(Number(event.target.value))}
                    >
                        {[2, 3, 4, 5].map((value) => (
                            <option key={value} value={value}>
                                {value}
                            </option>
                        ))}
                    </select>
                </div>
            )}
        </div>
    );

    return (
        <div className="segmentation-content">
            {loading && (
                <p className="segmentation-status" role="status">
                    Calculating customer segmentation...
                </p>
            )}

            {error && (
                <div className="segmentation-status" role="alert">
                    <p>{error}</p>

                    <button type="button" onClick={retry}>
                        Try again
                    </button>
                </div>
            )}

            {!loading && !error && segmentation && (
                <>
                    {/* Main KPI cards, following the Sales Forecast design. */}
                    <div className="segmentation-summary-grid">
                        <article className="segmentation-summary-card">
                            <h3>Customers Analyzed</h3>
                            <strong>{formatNumber(customers.length, 0)}</strong>
                            <p>Customers included in segmentation</p>
                        </article>

                        <article className="segmentation-summary-card">
                            <h3>Customer Segments</h3>
                            <strong>{clusterCount}</strong>
                            <p>Groups identified by K-means</p>
                        </article>

                        <article className="segmentation-summary-card">
                            <h3>Silhouette Score</h3>
                            <strong>{silhouetteScore}</strong>
                            <p>Clustering quality metric</p>
                        </article>

                        <article className="segmentation-summary-card">
                            <h3>Selection Mode</h3>
                            <strong className="segmentation-summary-text">{modeLabel}</strong>
                            <p>Cluster count configuration</p>
                        </article>
                    </div>

                    {/* Scatter plot with controls in its top-right corner. */}
                    <SegmentationScatterPlot
                        customers={customers}
                        profiles={profiles}
                        controls={controls}
                    />

                    {/* Actual customer profiles returned by analytics-core. */}
                    <section className="segmentation-profiles">
                        {profiles.map((profile) => (
                            <article key={profile.cluster} className="segmentation-profile">
                                <div className="segmentation-profile-heading">
                                    <span
                                        className="segmentation-color-dot"
                                        style={{
                                            backgroundColor:
                                                CLUSTER_COLORS[
                                                    profile.cluster % CLUSTER_COLORS.length
                                                ]
                                        }}
                                    />

                                    <h3>
                                        Segment {profile.cluster + 1} — {profile.label}
                                    </h3>
                                </div>

                                <div className="segmentation-profile-count">
                                    <strong>{formatNumber(profile.customerCount, 0)}</strong>
                                    <span>Customers · {formatNumber(profile.percentage)}%</span>
                                </div>

                                <div className="segmentation-profile-averages">
                                    <div>
                                        <span>Avg. Spending</span>
                                        <strong>{formatNumber(profile.averageMonetary, 2)}</strong>
                                    </div>

                                    <div>
                                        <span>Avg. Purchases</span>
                                        <strong>{formatNumber(profile.averageFrequency)}</strong>
                                    </div>

                                    <div>
                                        <span>Avg. Recency</span>
                                        <strong>
                                            {formatNumber(profile.averageRecency, 0)} days
                                        </strong>
                                    </div>
                                </div>

                                <p className="segmentation-profile-description">
                                    {profile.description}
                                </p>
                            </article>
                        ))}
                    </section>
                </>
            )}

            {/* Keep controls accessible when the result is loading or unavailable. */}
            {(loading || error || !segmentation) && (
                <div className="segmentation-controls-container">{controls}</div>
            )}
        </div>
    );
}
