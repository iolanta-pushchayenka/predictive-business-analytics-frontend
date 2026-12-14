import "./ChartHeading.css";
import "./RevenueTooltip.css";
import { useId, useMemo, useState } from "react";

import {
    ResponsiveContainer,
    ComposedChart,
    Area,
    Line,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip
} from "recharts";

import "./SalesDynamicsChart.css";

const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
];

// Reuse the same empty array to keep useMemo dependencies stable.
const EMPTY_SALES = [];

// Format numeric values for chart labels.
function formatRevenue(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2
    }).format(value);
}

// Format large values on the vertical axis.
function formatAxisValue(value) {
    const absolute = Math.abs(value);

    if (absolute >= 1000000) {
        return `${(value / 1000000).toFixed(1)}M`;
    }

    if (absolute >= 1000) {
        return `${(value / 1000).toFixed(0)}k`;
    }

    return String(value);
}

// Format normalized date strings without timezone conversion.
function formatDate(value, granularity, includeYear = true) {
    const [year, month, day] = value.split("-");
    const monthName = MONTH_NAMES[Number(month) - 1]?.slice(0, 3) ?? month;

    if (granularity === "monthly") {
        return includeYear ? `${monthName} ${year}` : monthName;
    }

    const dayLabel = String(Number(day));

    return includeYear ? `${monthName} ${dayLabel}, ${year}` : `${monthName} ${dayLabel}`;
}

// Display monthly or daily revenue with interactive period filters.
export default function SalesDynamicsChart({ monthlySales, dailySales }) {
    const [selectedYear, setSelectedYear] = useState("all");
    const [groupBy, setGroupBy] = useState("monthly");
    const [selectedMonth, setSelectedMonth] = useState("all");

    const reactId = useId();
    const gradientId = `sales-dynamics-gradient-${reactId.replace(/:/g, "")}`;

    const months = Array.isArray(monthlySales) ? monthlySales : EMPTY_SALES;
    const days = Array.isArray(dailySales) ? dailySales : EMPTY_SALES;

    // Extract years from the actual dataset.
    const availableYears = useMemo(() => {
        const years = new Set();

        for (const point of [...months, ...days]) {
            const date = point.month ?? point.date;

            if (typeof date === "string" && /^\d{4}-\d{2}/.test(date)) {
                years.add(date.slice(0, 4));
            }
        }

        return [...years].sort();
    }, [months, days]);

    const effectiveYear = availableYears.includes(selectedYear) ? selectedYear : "all";

    // Find months containing actual daily observations.
    const availableMonths = useMemo(() => {
        const values = new Set();

        for (const point of days) {
            if (effectiveYear === "all" || point.date.startsWith(`${effectiveYear}-`)) {
                values.add(point.date.slice(5, 7));
            }
        }

        return [...values].sort();
    }, [days, effectiveYear]);

    const effectiveMonth = availableMonths.includes(selectedMonth) ? selectedMonth : "all";

    // Filter existing aggregated data without recalculating revenue.
    const chartData = useMemo(() => {
        const source = groupBy === "monthly" ? months : days;
        const dateField = groupBy === "monthly" ? "month" : "date";

        return source
            .filter((point) => {
                const date = point[dateField];

                if (effectiveYear !== "all" && !date.startsWith(`${effectiveYear}-`)) {
                    return false;
                }

                if (
                    groupBy === "daily" &&
                    effectiveMonth !== "all" &&
                    date.slice(5, 7) !== effectiveMonth
                ) {
                    return false;
                }

                return true;
            })
            .sort((a, b) => a[dateField].localeCompare(b[dateField]));
    }, [groupBy, months, days, effectiveYear, effectiveMonth]);

    const hasData = chartData.length > 0;
    const dateField = groupBy === "monthly" ? "month" : "date";

    // Find the highest revenue among the points shown on the chart.
    const peakPoint = chartData.reduce((peak, point) => {
        if (!Number.isFinite(point.revenue)) return peak;

        return peak === null || point.revenue > peak.revenue ? point : peak;
    }, null);

    const peakLabel = groupBy === "monthly" ? "Highest monthly revenue" : "Highest daily revenue";

    // Update year and reset the month filter.
    function handleYearChange(event) {
        setSelectedYear(event.target.value);
        setSelectedMonth("all");
    }

    // Change aggregation granularity.
    function handleGroupByChange(event) {
        setGroupBy(event.target.value);
        setSelectedMonth("all");
    }

    return (
        <article className="sales-dynamics-card">
            {/* Title and compact filters */}
            <div className="sales-dynamics-header">
                <div className="sales-dynamics-heading chart-heading">
                    <h2>Sales Dynamics</h2>
                    <p>
                        {peakPoint ? (
                            <>
                                {peakLabel}: {formatDate(peakPoint[dateField], groupBy)} (
                                <strong className="sales-dynamics-peak-value">
                                    {formatRevenue(peakPoint.revenue)}
                                </strong>
                                )
                            </>
                        ) : (
                            "Revenue trends over time"
                        )}
                    </p>
                </div>

                <div className="sales-dynamics-controls">
                    {/* Select year */}
                    <div className="sales-dynamics-control">
                        <select
                            id={`${gradientId}-year`}
                            aria-label="Period"
                            value={effectiveYear}
                            onChange={handleYearChange}
                        >
                            <option value="all">All years</option>

                            {availableYears.map((year) => (
                                <option key={year} value={year}>
                                    {year}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Select aggregation period */}
                    <div className="sales-dynamics-control">
                        <select
                            id={`${gradientId}-group`}
                            aria-label="Group by"
                            value={groupBy}
                            onChange={handleGroupByChange}
                        >
                            <option value="monthly">Monthly</option>
                            <option value="daily">Daily</option>
                        </select>
                    </div>

                    {/* Select month for daily data */}
                    {groupBy === "daily" && (
                        <div className="sales-dynamics-control">
                            <select
                                id={`${gradientId}-month`}
                                aria-label="Month"
                                value={effectiveMonth}
                                onChange={(event) => setSelectedMonth(event.target.value)}
                            >
                                <option value="all">All months</option>

                                {availableMonths.map((month) => (
                                    <option key={month} value={month}>
                                        {MONTH_NAMES[Number(month) - 1]}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>
            </div>

            {/* Revenue chart */}
            <div className="sales-dynamics-chart">
                {hasData ? (
                    <>
                        <span className="sales-dynamics-axis-title">Revenue</span>

                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart
                                data={chartData}
                                margin={{
                                    top: 26,
                                    right: 12,
                                    left: 0,
                                    bottom: 12
                                }}
                            >
                                <defs>
                                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#7950A3" stopOpacity={0.1} />
                                        <stop offset="100%" stopColor="#7950A3" stopOpacity={0} />
                                    </linearGradient>
                                </defs>

                                <CartesianGrid stroke="#EEEAF3" vertical={false} />

                                <XAxis
                                    dataKey={dateField}
                                    tickFormatter={(value) =>
                                        formatDate(value, groupBy, effectiveYear === "all")
                                    }
                                    tick={{
                                        fontSize: 11,
                                        fill: "#8B8596"
                                    }}
                                    tickLine={false}
                                    axisLine={false}
                                    minTickGap={20}
                                />

                                <YAxis
                                    width={48}
                                    tickFormatter={formatAxisValue}
                                    tick={{
                                        fontSize: 10,
                                        fill: "#8B8596"
                                    }}
                                    tickLine={false}
                                    axisLine={false}
                                    domain={[(dataMin) => Math.min(0, dataMin), "auto"]}
                                />

                                <Tooltip
                                    content={({ active, payload, label }) => {
                                        const revenue = payload?.find(
                                            (item) => item.dataKey === "revenue"
                                        )?.value;

                                        if (!active || !Number.isFinite(revenue)) return null;

                                        return (
                                            <div className="revenue-tooltip">
                                                <span className="revenue-tooltip__date">
                                                    {formatDate(label, groupBy)}
                                                </span>
                                                <div className="revenue-tooltip__row">
                                                    <span
                                                        className="revenue-tooltip__dot revenue-tooltip__dot--dynamics"
                                                        aria-hidden="true"
                                                    />
                                                    <span className="revenue-tooltip__label">
                                                        Revenue
                                                    </span>
                                                    <strong className="revenue-tooltip__value">
                                                        {formatRevenue(revenue)}
                                                    </strong>
                                                </div>
                                            </div>
                                        );
                                    }}
                                />

                                <Area
                                    type="basis"
                                    dataKey="revenue"
                                    stroke="none"
                                    tooltipType="none"
                                    legendType="none"
                                    isAnimationActive={false}
                                    fill={`url(#${gradientId})`}
                                    fillOpacity={1}
                                />

                                <Line
                                    type="basis"
                                    dataKey="revenue"
                                    stroke="#7950A3"
                                    strokeWidth={0.9}
                                    dot={false}
                                    activeDot={{ r: 4 }}
                                    isAnimationActive={false}
                                />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </>
                ) : (
                    <p className="sales-dynamics-empty">
                        {groupBy === "daily" && days.length === 0 && months.length > 0
                            ? "Daily sales data is not available in this analysis result."
                            : "No sales data available for the selected period."}
                    </p>
                )}
            </div>
        </article>
    );
}
