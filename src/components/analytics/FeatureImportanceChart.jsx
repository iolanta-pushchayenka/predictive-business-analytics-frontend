import "./ChartHeading.css";
import "./FeatureImportanceChart.css";

const FEATURE_LABELS = {
    elapsed_calendar_days: "Time trend",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday"
};

// Format the average absolute SHAP contribution.
function formatContribution(value) {
    return value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Display the importance of the seven OLS calendar features.
export default function FeatureImportanceChart({ featureImportance }) {
    const features = featureImportance?.features;

    if (
        !Array.isArray(features) ||
        features.length !== 7 ||
        features.some(
            (item) =>
                !item ||
                typeof item.feature !== "string" ||
                !Number.isFinite(item.meanAbsoluteShap) ||
                item.meanAbsoluteShap < 0
        )
    ) {
        return null;
    }

    // Sort a copy without modifying analytics-core results.
    const sortedFeatures = [...features].sort((a, b) => b.meanAbsoluteShap - a.meanAbsoluteShap);

    const maxImportance = Math.max(...sortedFeatures.map((item) => item.meanAbsoluteShap));

    return (
        <section className="feature-importance" aria-labelledby="feature-importance-title">
            <div className="feature-importance__heading chart-heading">
                <h3 id="feature-importance-title">Feature Importance</h3>
                <p>
                    Average absolute SHAP contribution across the next seven forecast dates.
                </p>
            </div>

            <div className="feature-importance__list">
                {sortedFeatures.map((item) => {
                    const width =
                        maxImportance > 0 ? (item.meanAbsoluteShap / maxImportance) * 100 : 0;

                    const label = FEATURE_LABELS[item.feature] ?? item.feature;

                    return (
                        <div className="feature-importance__item" key={item.feature}>
                            <div className="feature-importance__row">
                                <span>{label}</span>

                                <span className="feature-importance__value">
                                    {formatContribution(item.meanAbsoluteShap)}
                                </span>
                            </div>

                            <div
                                className="feature-importance__track"
                                role="img"
                                aria-label={`${label}: ${formatContribution(item.meanAbsoluteShap)} mean absolute SHAP`}
                            >
                                <div
                                    className="feature-importance__bar"
                                    style={{ width: `${width}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            <p className="feature-importance__note">
                Higher values indicate a larger contribution to the model's predictions, not a
                causal effect on actual sales.
            </p>
        </section>
    );
}
