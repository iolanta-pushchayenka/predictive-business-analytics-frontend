import SegmentationScatterPlot from "./SegmentationScatterPlot.jsx";
import "./SegmentationResults.css";

const CLUSTER_COLORS = ["#C4B5FD", "#9B70D9", "#6D28D9", "#7C3AED", "#4C1D95"];

// Format customer counts and RFM metrics.
function formatNumber(value, digits = 1) {
    return typeof value === "number"
        ? value.toLocaleString("en-US", {
              maximumFractionDigits: digits
          })
        : "—";
}

// Display customer segmentation without executing ML algorithms.
export default function SegmentationResultsView({
    segmentation,
    loading = false,
    error = null,
    retry,
    mode = "auto",
    onModeChange,
    k = 3,
    onKChange
}) {
    const profiles = segmentation?.profiles ?? [];
    const metrics = segmentation?.metrics;
    const settings = segmentation?.settings;
    const customers = segmentation?.customers ?? [];

    const clusterCount = settings?.k ?? profiles.length;

    const silhouetteScore = Number.isFinite(metrics?.silhouetteScore)
        ? metrics.silhouetteScore.toFixed(4)
        : "—";

    const modeLabel = settings?.mode === "manual" ? "Manual selection" : "Automatic selection";

    // Keep previous results visible while recalculating.
    const hasResult = Boolean(segmentation);

    // Keep the controls in the chart header in every UI state.
    const controls = (
        <div className="segmentation-controls">
            <div className="segmentation-control-field">
                <label htmlFor="segmentation-mode">Number of segments</label>

                <select
                    id="segmentation-mode"
                    value={mode}
                    onChange={(event) => onModeChange(event.target.value)}
                    disabled={loading}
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
                        onChange={(event) => onKChange(Number(event.target.value))}
                        disabled={loading}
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
            {/* Show recalculation status outside the KPI grid. */}
            {hasResult && loading && (
                <p className="segmentation-update-status" role="status">
                    Updating customer segmentation...
                </p>
            )}

            {/* Keep previous results visible if recalculation fails. */}
            {hasResult && error && (
                <div className="segmentation-update-error" role="alert">
                    <p>{error}</p>

                    {retry && (
                        <button type="button" onClick={retry}>
                            Try again
                        </button>
                    )}
                </div>
            )}

            {hasResult && (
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
            )}

            {/* Keep chart controls in the same position while loading. */}
            {hasResult ? (
                <SegmentationScatterPlot
                    customers={customers}
                    profiles={profiles}
                    controls={controls}
                />
            ) : (
                <section className="segmentation-chart-card">
                    <div className="segmentation-chart-topbar">
                        <div className="segmentation-chart-heading">
                            <h3>Customer Segmentation</h3>
                            <p>Customer groups based on purchasing behavior</p>
                        </div>

                        {controls}
                    </div>

                    {loading ? (
                        <p className="segmentation-status" role="status">
                            Calculating customer segmentation...
                        </p>
                    ) : error ? (
                        <div className="segmentation-status" role="alert">
                            <p>{error}</p>

                            {retry && (
                                <button type="button" onClick={retry}>
                                    Try again
                                </button>
                            )}
                        </div>
                    ) : (
                        <p className="segmentation-status" role="status">
                            Preparing customer segmentation...
                        </p>
                    )}
                </section>
            )}

            {hasResult && (
                <section className="segmentation-profiles">
                    {/* Show actual segment profiles from analytics-core. */}
                    {profiles.map((profile) => (
                        <article key={profile.cluster} className="segmentation-profile">
                            <div className="segmentation-profile-heading">
                                <span
                                    className="segmentation-color-dot"
                                    style={{
                                        backgroundColor:
                                            CLUSTER_COLORS[profile.cluster % CLUSTER_COLORS.length]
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

                                    <strong>{formatNumber(profile.averageRecency, 0)} days</strong>
                                </div>
                            </div>

                            <p className="segmentation-profile-description">
                                {profile.description}
                            </p>
                        </article>
                    ))}
                </section>
            )}
        </div>
    );
}
