import "./ChartHeading.css";
import "./RevenueTooltip.css";
import { useId, useMemo } from "react";
import {
    Area,
    CartesianGrid,
    ComposedChart,
    Line,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";

import "./SalesForecastChart.css";

const DAY_MS = 86_400_000;

const ACTUAL_COLOR = "#7950A3";
const FORECAST_COLOR = "#9B70D9";
const GAP_COLOR = "#B8A8CD";

// Convert an ISO date to a numeric calendar day.
function toCalendarDay(date) {
    return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

// Convert a numeric calendar day back to a readable date.
function formatDate(day) {
    return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

// Format chart axis values without assuming a currency.
function formatAxisValue(value) {
    return new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1
    }).format(value);
}

// Format exact revenue values for the tooltip.
function formatRevenue(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2
    }).format(value);
}

// Display a compact tooltip for actual and forecast revenue.
function ForecastTooltip({ active, payload, label, lastActualDay }) {
    if (!active || !payload?.length || !Number.isFinite(label)) {
        return null;
    }

    const values = payload.filter(
        (item) =>
            Number.isFinite(item.value) &&
            (String(item.dataKey).startsWith("actual") ||
                (item.dataKey === "forecast" && label > lastActualDay))
    );

    if (!values.length) {
        return null;
    }

    return (
        <div className="revenue-tooltip">
            <span className="revenue-tooltip__date">{formatDate(label)}</span>

            {values.map((item) => {
                const isForecast = item.dataKey === "forecast";

                return (
                    <div className="revenue-tooltip__row" key={item.dataKey}>
                        <span
                            className="revenue-tooltip__dot"
                            style={{
                                backgroundColor: isForecast ? FORECAST_COLOR : ACTUAL_COLOR
                            }}
                        />

                        <span className="revenue-tooltip__label">
                            {isForecast ? "Forecast" : "Actual"}
                        </span>

                        <strong className="revenue-tooltip__value">
                            {formatRevenue(item.value)}
                        </strong>
                    </div>
                );
            })}
        </div>
    );
}

// Display actual daily revenue and the next seven forecast values.
export default function SalesForecastChart({ historicalPoints = [], forecastPoints = [] }) {
    const titleId = useId();
    const actualGradientId = `${titleId}-actual-gradient`;
    const forecastGradientId = `${titleId}-forecast-gradient`;

    const chart = useMemo(() => {
        // Keep the last 21 valid historical observations.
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

        if (!actual.length || !predicted.length) {
            return null;
        }

        const lastActual = actual.at(-1);

        // Separate historical observations into continuous runs.
        const observedRuns = [[actual[0]]];
        const gaps = [];

        for (let index = 1; index < actual.length; index += 1) {
            const previous = actual[index - 1];
            const current = actual[index];

            if (current.day - previous.day > 1) {
                gaps.push([previous, current]);
                observedRuns.push([current]);
            } else {
                observedRuns.at(-1).push(current);
            }
        }

        // Join the forecast to the final historical observation.
        const futurePoints = predicted.filter((point) => point.day > lastActual.day);

        if (!futurePoints.length) {
            return null;
        }

        const forecastSeries = [lastActual, ...futurePoints];

        // Build one shared timeline for all chart series.
        const rowsByDay = new Map();

        function getRow(day) {
            if (!rowsByDay.has(day)) {
                rowsByDay.set(day, { day });
            }

            return rowsByDay.get(day);
        }

        // Keep each continuous historical run independent.
        observedRuns.forEach((run, index) => {
            const key = `actual${index}`;

            run.forEach((point) => {
                getRow(point.day)[key] = point.value;
            });
        });

        // Each missing-date gap is a separate dashed connection.
        gaps.forEach((gap, index) => {
            const key = `gap${index}`;

            gap.forEach((point) => {
                getRow(point.day)[key] = point.value;
            });
        });

        // Forecast starts from the final historical observation.
        forecastSeries.forEach((point) => {
            getRow(point.day).forecast = point.value;
        });

        const data = [...rowsByDay.values()].sort((a, b) => a.day - b.day);

        const allValues = [...actual, ...futurePoints].map((point) => point.value);

        const min = Math.min(0, ...allValues);
        const max = Math.max(0, ...allValues);
        const padding = Math.max((max - min) * 0.1, 1);

        const yMin = min < 0 ? min - padding : 0;
        const yMax = max + padding;

        const firstDay = actual[0].day;
        const lastDay = futurePoints.at(-1).day;

        // Show up to nine date labels on the horizontal axis.
        const labelStep = Math.max(1, Math.ceil((lastDay - firstDay + 1) / 8));

        const dateTicks = [];

        for (let day = firstDay; day < lastDay; day += labelStep) {
            dateTicks.push(day);
        }

        if (dateTicks.at(-1) !== lastDay) {
            dateTicks.push(lastDay);
        }

        return {
            data,
            observedRuns,
            gaps,
            firstDay,
            lastDay,
            lastActualDay: lastActual.day,
            yMin,
            yMax,
            dateTicks
        };
    }, [historicalPoints, forecastPoints]);

    if (!chart) {
        return (
            <section className="sales-forecast-chart">
                <div className="chart-heading">
                    <h3>Sales Forecast</h3>
                    <p>No chart data is available.</p>
                </div>
            </section>
        );
    }

    return (
        <section className="sales-forecast-chart" aria-label="Sales Forecast">
            <div className="sales-forecast-chart__plot">
                <ResponsiveContainer width="100%" height={260}>
                    <ComposedChart
                        data={chart.data}
                        margin={{
                            top: 16,
                            right: 16,
                            bottom: 8,
                            left: 8
                        }}
                    >
                        {/* Gradient fills for actual and predicted revenue. */}
                        <defs>
                            <linearGradient id={actualGradientId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={ACTUAL_COLOR} stopOpacity={0.19} />
                                <stop offset="100%" stopColor={ACTUAL_COLOR} stopOpacity={0} />
                            </linearGradient>

                            <linearGradient id={forecastGradientId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={FORECAST_COLOR} stopOpacity={0.16} />
                                <stop offset="100%" stopColor={FORECAST_COLOR} stopOpacity={0} />
                            </linearGradient>
                        </defs>

                        <CartesianGrid stroke="#EEE9F4" vertical={false} />

                        <XAxis
                            dataKey="day"
                            type="number"
                            domain={[chart.firstDay, chart.lastDay]}
                            ticks={chart.dateTicks}
                            tickFormatter={(day) => formatDate(day).slice(5)}
                            tick={{
                                fill: "#8B8596",
                                fontSize: 12
                            }}
                            axisLine={false}
                            tickLine={false}
                            tickMargin={12}
                            allowDataOverflow
                        />

                        <YAxis
                            type="number"
                            domain={[chart.yMin, chart.yMax]}
                            tickFormatter={formatAxisValue}
                            tick={{
                                fill: "#8B8596",
                                fontSize: 12
                            }}
                            axisLine={false}
                            tickLine={false}
                            tickMargin={10}
                            width={58}
                            allowDataOverflow
                        />

                        <Tooltip
                            content={<ForecastTooltip lastActualDay={chart.lastActualDay} />}
                        />

                        <ReferenceLine
                            x={chart.lastActualDay}
                            stroke="#C9BED9"
                            strokeDasharray="4 4"
                        />

                        {/* Actual revenue with soft gradient fill. */}
                        {chart.observedRuns.map((_, index) => (
                            <Area
                                key={`actual-${index}`}
                                dataKey={`actual${index}`}
                                type="basis"
                                stroke={ACTUAL_COLOR}
                                strokeWidth={0.9}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill={`url(#${actualGradientId})`}
                                fillOpacity={1}
                                baseValue={0}
                                dot={false}
                                activeDot={{ r: 4 }}
                                connectNulls={false}
                                isAnimationActive={false}
                                legendType="none"
                            />
                        ))}

                        {/* Missing dates remain dashed and unfilled. */}
                        {chart.gaps.map((_, index) => (
                            <Line
                                key={`gap-${index}`}
                                dataKey={`gap${index}`}
                                type="basis"
                                stroke={GAP_COLOR}
                                strokeWidth={1}
                                strokeDasharray="5 5"
                                dot={false}
                                activeDot={false}
                                connectNulls
                                isAnimationActive={false}
                                legendType="none"
                            />
                        ))}

                        {/* Seven-day forecast with lighter gradient fill. */}
                        <Area
                            dataKey="forecast"
                            type="basis"
                            stroke={FORECAST_COLOR}
                            strokeWidth={0.9}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill={`url(#${forecastGradientId})`}
                            fillOpacity={1}
                            baseValue={0}
                            dot={false}
                            activeDot={{ r: 4 }}
                            connectNulls={false}
                            isAnimationActive={false}
                            legendType="none"
                        />
                    </ComposedChart>
                </ResponsiveContainer>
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
