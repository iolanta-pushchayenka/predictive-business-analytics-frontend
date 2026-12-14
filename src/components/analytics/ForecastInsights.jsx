const FEATURE_LABELS = {
    elapsed_calendar_days: "Time trend",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday"
};

// Compare the models' average errors on the historical test period.
function getPerformanceInsight(modelMAE, baselineMAE) {
    if (
        !Number.isFinite(modelMAE) ||
        !Number.isFinite(baselineMAE) ||
        modelMAE < 0 ||
        baselineMAE < 0
    ) {
        return {
            label: "Comparison unavailable",
            description: "Test errors are missing or invalid."
        };
    }

    if (modelMAE === baselineMAE) {
        return {
            label: "Same average error",
            description: "Both methods had the same error on historical test data."
        };
    }

    if (baselineMAE === 0) {
        return {
            label: "Simple baseline was more accurate",
            description: "The baseline had zero error on historical test data."
        };
    }

    const difference = ((baselineMAE - modelMAE) / baselineMAE) * 100;

    if (!Number.isFinite(difference)) {
        return {
            label: "Simple baseline was more accurate",
            description: "The relative difference is too large to display."
        };
    }

    if (Math.abs(difference) < 0.005) {
        return {
            label: "Similar average errors",
            description: "Both methods performed similarly on historical test data."
        };
    }

    return {
        value: `${Math.abs(difference).toFixed(2)}%`,
        label: difference > 0 ? "lower average error" : "higher average error",
        tone: difference > 0 ? "positive" : "negative",
        description: "Compared with the simple baseline on historical test data."
    };
}

// Choose the feature with the largest mean absolute SHAP contribution.
function getTopFeature(featureImportance) {
    const features = featureImportance?.features;

    if (!Array.isArray(features)) return null;

    let topFeature = null;

    for (const item of features) {
        if (typeof item?.feature !== "string" || !Number.isFinite(item.meanAbsoluteShap)) {
            continue;
        }

        if (item.meanAbsoluteShap > (topFeature?.meanAbsoluteShap ?? 0)) {
            topFeature = item;
        }
    }

    if (topFeature) {
        return FEATURE_LABELS[topFeature.feature] ?? topFeature.feature;
    }

    const hasZeroContributions = features.some(
        (item) => typeof item?.feature === "string" && item.meanAbsoluteShap === 0
    );

    return hasZeroContributions ? "No dominant feature" : null;
}

// Display forecast accuracy and keep the model explanation optional.
export default function ForecastInsights({ modelMAE, baselineMAE, featureImportance }) {
    const performance = getPerformanceInsight(modelMAE, baselineMAE);
    const topFeature = getTopFeature(featureImportance);

    return (
        <aside className="forecast-accuracy" aria-label="Forecast accuracy">
            <h3 className="forecast-accuracy__title">Forecast accuracy</h3>

            <p className="forecast-accuracy__result">
                {performance.value && (
                    <span
                        className={`forecast-accuracy__value forecast-accuracy__value--${performance.tone}`}
                    >
                        {performance.value}
                    </span>
                )}{" "}
                {performance.label}
            </p>

            <p className="forecast-accuracy__note">{performance.description}</p>

            {topFeature && (
                <details className="forecast-accuracy__details">
                    <summary className="forecast-accuracy__summary">Model details</summary>

                    <p className="forecast-accuracy__feature">
                        <span>Top model feature</span>
                        <strong>{topFeature}</strong>
                    </p>
                </details>
            )}
        </aside>
    );
}
