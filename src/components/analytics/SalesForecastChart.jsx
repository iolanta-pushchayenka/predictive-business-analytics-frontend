import { useId, useMemo } from "react";
import "./SalesForecastChart.css";

const WIDTH = 1000;
const HEIGHT = 260;
const LEFT = 76;
const RIGHT = 16;
const TOP = 16;
const BOTTOM = 36;
const DAY_MS = 86_400_000;

function toCalendarDay(date) {
    return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

// Convert numeric values to coordinates inside the chart.
function buildPath(points, xScale, yScale) {
    return points
        .map((point, index) => {
            const command = index === 0 ? "M" : "L";
            return `${command} ${xScale(point.day)} ${yScale(point.value)}`;
        })
        .join(" ");
}

// Format chart axis values without assuming a currency.
function formatAxisValue(value) {
    return new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1
    }).format(value);
}

// Display actual daily revenue and the next seven forecast values.
export default function SalesForecastChart({ historicalPoints = [], forecastPoints = [] }) {
    const titleId = useId();

    const chart = useMemo(() => {
        const actual = historicalPoints
            .filter((point) => point?.date && Number.isFinite(point.dailyRevenue))
            .map((point) => ({
                day: toCalendarDay(point.date),
                value: point.dailyRevenue
            }))
            .filter((point) => Number.isFinite(point.day))
            .sort((a, b) => a.day - b.day)
            .slice(-21);

        const predicted = forecastPoints
            .filter((point) => point?.date && Number.isFinite(point.predictedRevenue))
            .map((point) => ({
                day: toCalendarDay(point.date),
                value: point.predictedRevenue
            }))
            .filter((point) => Number.isFinite(point.day))
            .sort((a, b) => a.day - b.day);

        if (!actual.length || !predicted.length) return null;

        const all = [...actual, ...predicted];
        const values = all.map((point) => point.value);

        const min = Math.min(0, ...values);
        const max = Math.max(0, ...values);
        const padding = Math.max((max - min) * 0.1, 1);

        const yMin = min < 0 ? min - padding : 0;
        const yMax = max + padding;

        const plotWidth = WIDTH - LEFT - RIGHT;
        const plotHeight = HEIGHT - TOP - BOTTOM;

        const firstDay = Math.min(actual[0].day, predicted[0].day);
        const lastDay = Math.max(actual.at(-1).day, predicted.at(-1).day);
        const xScale = (day) =>
            LEFT + ((day - firstDay) / Math.max(lastDay - firstDay, 1)) * plotWidth;

        const yScale = (value) => TOP + ((yMax - value) / (yMax - yMin)) * plotHeight;

        const observedRuns = [[actual[0]]];
        const gaps = [];

        for (let index = 1; index < actual.length; index += 1) {
            const previous = actual[index - 1];
            const point = actual[index];

            if (point.day - previous.day > 1) {
                gaps.push([previous, point]);
                observedRuns.push([point]);
            } else {
                observedRuns.at(-1).push(point);
            }
        }

        // Connect the future line to the last observed revenue.
        const lastActual = actual.at(-1);
        const forecastSeries = [lastActual, ...predicted];

        const ticks = Array.from({ length: 5 }, (_, index) => {
            const value = yMin + ((yMax - yMin) * index) / 4;

            return {
                value,
                y: yScale(value)
            };
        });

        const labelStep = Math.ceil((lastDay - firstDay + 1) / 8);
        const labels = [];
        for (let day = firstDay; day < lastDay; day += labelStep) {
            labels.push(day);
        }
        labels.push(lastDay);

        const toPath = (series) => buildPath(series, xScale, yScale);

        return {
            actualPath: observedRuns.map(toPath).join(" "),
            gapPath: gaps.map(toPath).join(" "),
            forecastPath: toPath(forecastSeries),
            boundaryX: xScale(lastActual.day),
            ticks,
            labels,
            xScale
        };
    }, [historicalPoints, forecastPoints]);

    if (!chart) {
        return (
            <section className="sales-forecast-chart">
                <h3>Sales Forecast</h3>
                <p>No chart data is available.</p>
            </section>
        );
    }

    return (
        <section className="sales-forecast-chart">
            <div className="sales-forecast-chart__heading">
                <h3>Sales Forecast</h3>
                <p>Actual vs predicted daily revenue</p>
            </div>

            <div className="sales-forecast-chart__plot">
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-labelledby={titleId}>
                    <title id={titleId}>
                        Historical daily revenue and seven-day sales forecast
                    </title>

                    {chart.ticks.map((tick) => (
                        <g key={tick.value}>
                            <line
                                className="forecast-grid-line"
                                x1={LEFT}
                                x2={WIDTH - RIGHT}
                                y1={tick.y}
                                y2={tick.y}
                            />
                            <text
                                className="forecast-axis-text"
                                x={LEFT - 12}
                                y={tick.y + 4}
                                textAnchor="end"
                            >
                                {formatAxisValue(tick.value)}
                            </text>
                        </g>
                    ))}

                    <line
                        className="forecast-boundary"
                        x1={chart.boundaryX}
                        x2={chart.boundaryX}
                        y1={TOP}
                        y2={HEIGHT - BOTTOM}
                    />

                    <path className="forecast-actual-line" d={chart.actualPath} />

                    {chart.gapPath && <path className="forecast-gap-line" d={chart.gapPath} />}

                    <path className="forecast-predicted-line" d={chart.forecastPath} />

                    {chart.labels.map((day) => (
                        <text
                            key={day}
                            className="forecast-axis-text"
                            x={chart.xScale(day)}
                            y={HEIGHT - 12}
                            textAnchor="middle"
                        >
                            {new Date(day * DAY_MS).toISOString().slice(5, 10)}
                        </text>
                    ))}
                </svg>
            </div>

            <div className="sales-forecast-chart__legend">
                <span>
                    <i className="forecast-legend-actual" />
                    Actual
                </span>
                <span>
                    <i className="forecast-legend-gap" />
                    Missing data gap
                </span>
                <span>
                    <i className="forecast-legend-predicted" />
                    Forecast
                </span>
            </div>
        </section>
    );
}
