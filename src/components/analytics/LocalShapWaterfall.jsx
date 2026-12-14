import "./ChartHeading.css";
import { useId, useMemo, useState } from "react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";

import "./LocalShapWaterfall.css";

const FEATURE_LABELS = {
    elapsed_calendar_days: "Time trend",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday"
};

const POSITIVE_COLOR = "#269578";
const NEGATIVE_COLOR = "#D45C70";
const TOTAL_COLOR = "#8062CD";

// Format values without assuming a specific currency.
function formatValue(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2
    }).format(value);
}

// Format a UTC forecast date for the selection control.
function formatDate(date) {
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC"
    }).format(new Date(`${date}T00:00:00Z`));
}

// Show the exact contribution or model value on hover.
function WaterfallTooltip({ active, payload }) {
    if (!active || !payload?.length) return null;

    const row = payload[0]?.payload;

    if (!row) return null;

    return (
        <div className="shap-waterfall__tooltip">
            <strong>{row.label}</strong>

            <p>
                {row.kind === "step" ? "SHAP contribution" : "Model value"}:{" "}
                <strong>
                    {row.kind === "step" && row.contribution > 0 ? "+" : ""}
                    {formatValue(row.value)}
                </strong>
            </p>

            {row.kind === "step" && <p>Running total: {formatValue(row.end)}</p>}
        </div>
    );
}

// Convert one SHAP explanation into a horizontal waterfall dataset.
function buildWaterfallData(explanation) {
    const { baseValue, prediction, contributions, featureNames } = explanation;

    if (
        !Number.isFinite(baseValue) ||
        !Number.isFinite(prediction) ||
        !Array.isArray(contributions) ||
        !Array.isArray(featureNames) ||
        contributions.length !== 7 ||
        featureNames.length !== 7 ||
        !contributions.every(Number.isFinite)
    ) {
        return null;
    }

    let current = baseValue;

    const steps = contributions.map((contribution, index) => {
        const start = current;
        const end = start + contribution;

        current = end;

        return {
            label: FEATURE_LABELS[featureNames[index]] ?? featureNames[index],
            kind: "step",
            start,
            end,
            value: contribution,
            contribution
        };
    });

    // SHAP contributions must reconstruct the original OLS prediction.
    const tolerance = 1e-9 * Math.max(1, Math.abs(prediction));

    if (Math.abs(current - prediction) > tolerance) {
        return null;
    }

    const rows = [
        {
            label: "Base value",
            kind: "total",
            start: 0,
            end: baseValue,
            value: baseValue
        },
        ...steps,
        {
            label: "Prediction",
            kind: "total",
            start: 0,
            end: prediction,
            value: prediction
        }
    ];

    const endpoints = rows.flatMap((row) => [row.start, row.end]);

    const minimum = Math.min(...endpoints);
    const maximum = Math.max(...endpoints);
    const padding = Math.max((maximum - minimum) * 0.08, 1);

    const axisMin = minimum - padding;
    const axisMax = maximum + padding;

    // Use real value ranges instead of stacked invisible offsets.
    const chartRows = rows.map((row) => ({
        ...row,
        range: [Math.min(row.start, row.end), Math.max(row.start, row.end)],
        fill:
            row.kind === "total"
                ? TOTAL_COLOR
                : row.contribution >= 0
                  ? POSITIVE_COLOR
                  : NEGATIVE_COLOR
    }));

    return {
        rows: chartRows,
        axisMin,
        axisMax,
        baseValue,
        prediction,
        totalContribution: contributions.reduce((sum, contribution) => sum + contribution, 0)
    };
}

// Explain a selected seven-day OLS prediction with a SHAP waterfall.
export default function LocalShapWaterfall({ explanations = [] }) {
    const titleId = useId();
    const [selectedDate, setSelectedDate] = useState("");

    const validExplanations = useMemo(
        () =>
            Array.isArray(explanations)
                ? explanations.filter((item) => item?.date && Array.isArray(item.contributions))
                : [],
        [explanations]
    );

    const selectedExplanation =
        validExplanations.find((item) => item.date === selectedDate) ?? validExplanations[0];

    const chart = useMemo(
        () => (selectedExplanation ? buildWaterfallData(selectedExplanation) : null),
        [selectedExplanation]
    );

    if (!chart || !selectedExplanation) return null;

    return (
        <section className="shap-waterfall" aria-labelledby={titleId}>
            <div className="shap-waterfall__heading">
                <div className="chart-heading">
                    <h3 id={titleId}>Local SHAP Explanation</h3>
                    <p>How calendar features contribute to one OLS prediction.</p>
                </div>

                <div className="shap-waterfall__date">
                    <label htmlFor={`${titleId}-date`}>Forecast date</label>

                    <select
                        id={`${titleId}-date`}
                        value={selectedExplanation.date}
                        onChange={(event) => setSelectedDate(event.target.value)}
                    >
                        {validExplanations.map((item) => (
                            <option key={item.date} value={item.date}>
                                {formatDate(item.date)}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="shap-waterfall__summary">
                <div>
                    <span>Base value</span>
                    <strong>{formatValue(chart.baseValue)}</strong>
                </div>

                <div>
                    <span>Total SHAP</span>
                    <strong>
                        {chart.totalContribution > 0 ? "+" : ""}
                        {formatValue(chart.totalContribution)}
                    </strong>
                </div>

                <div>
                    <span>OLS prediction</span>
                    <strong>{formatValue(chart.prediction)}</strong>
                </div>
            </div>

            <div className="shap-waterfall__chart-scroll">
                <div className="shap-waterfall__plot">
                    <ResponsiveContainer width="100%" height={480}>
                        <BarChart
                            layout="vertical"
                            data={chart.rows}
                            margin={{
                                top: 16,
                                right: 24,
                                bottom: 12,
                                left: 8
                            }}
                            barCategoryGap="28%"
                        >
                            <CartesianGrid stroke="#EEE9F4" horizontal={false} />

                            <XAxis
                                type="number"
                                domain={[chart.axisMin, chart.axisMax]}
                                tickFormatter={formatValue}
                                tick={{
                                    fill: "#8B8596",
                                    fontSize: 11
                                }}
                                axisLine={false}
                                tickLine={false}
                                allowDataOverflow
                            />

                            <YAxis
                                type="category"
                                dataKey="label"
                                width={105}
                                tick={{
                                    fill: "#5B556A",
                                    fontSize: 12
                                }}
                                axisLine={false}
                                tickLine={false}
                            />

                            <ReferenceLine x={0} stroke="#B8A8CD" strokeDasharray="4 4" />

                            <Tooltip content={<WaterfallTooltip />} cursor={{ fill: "#F7F4FC" }} />

                            {/* Draw each contribution between its actual values. */}
                            <Bar
                                dataKey="range"
                                radius={[3, 3, 3, 3]}
                                isAnimationActive={false}
                                legendType="none"
                            >
                                {chart.rows.map((row, index) => (
                                    <Cell key={`${row.label}-${index}`} fill={row.fill} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="shap-waterfall__legend">
                <span>
                    <i className="shap-waterfall__positive" />
                    Increases prediction
                </span>
                <span>
                    <i className="shap-waterfall__negative" />
                    Decreases prediction
                </span>
                <span>
                    <i className="shap-waterfall__total" />
                    Base / prediction
                </span>
            </div>

            <p className="shap-waterfall__note">
                SHAP explains contributions within the model, not the actual causes of changes in
                sales. The explanation is relative to the historical training background.
            </p>
        </section>
    );
}
