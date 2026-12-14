import { useId, useMemo, useState } from "react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    Rectangle,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    LabelList
} from "recharts";

import CategoryRevenueTrend from "./CategoryRevenueTrend.jsx";

import "./ChartHeading.css";
import "./SalesByCategoryChart.css";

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

// Palette supports datasets with more than three categories.
const CATEGORY_COLORS = [
    "#ac8acd", // Purple
    "#83d4b4", // Teal
    "#87a0c9", // Blue
    "#cb7f97", // Rose
    "#7f6c88" // Gray-purple
];

const MAX_VISIBLE_CATEGORIES = 5;
const EMPTY_DATA = [];

// Format revenue values for tooltips and labels.
function formatRevenue(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2
    }).format(value);
}

// Format large values on chart axes.
function formatCompact(value) {
    const absolute = Math.abs(value);

    if (absolute >= 1000000) {
        return `${(value / 1000000).toFixed(1)}m`;
    }

    if (absolute >= 1000) {
        return `${Math.round(value / 1000)}k`;
    }

    return formatRevenue(value);
}

// Blend a hex color with white to create a soft gradient highlight.
function lightenColor(hex, amount = 0.32) {
    const red = parseInt(hex.slice(1, 3), 16);
    const green = parseInt(hex.slice(3, 5), 16);
    const blue = parseInt(hex.slice(5, 7), 16);

    const mix = (value) =>
        Math.round(value + (255 - value) * amount)
            .toString(16)
            .padStart(2, "0");

    return `#${mix(red)}${mix(green)}${mix(blue)}`;
}

// Assign colors consistently regardless of the revenue ranking.
function buildColorMap(categories) {
    const colors = {};

    categories.forEach((category, index) => {
        colors[category] = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
    });

    return colors;
}

// Aggregate revenue without modifying the source records.
function aggregateCategories(rows) {
    const totals = new Map();

    for (const point of rows) {
        if (typeof point?.category !== "string" || !Number.isFinite(point.revenue)) {
            continue;
        }

        totals.set(point.category, (totals.get(point.category) ?? 0) + point.revenue);
    }

    return [...totals.entries()]
        .map(([category, revenue]) => ({ category, revenue }))
        .sort((a, b) => b.revenue - a.revenue || a.category.localeCompare(b.category));
}

// Draw a glossy bar with a gradient and subtle top highlight.
function GlossyBar(props) {
    const { x, y, width, height, payload, gradientPrefix, shadowId } = props;

    if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0
    ) {
        return null;
    }

    const gradientId = `${gradientPrefix}-${payload?.colorIndex ?? 0}`;
    const highlightHeight = Math.min(height, 18);

    return (
        <g>
            <Rectangle
                {...props}
                fill={`url(#${gradientId})`}
                radius={[10, 10, 0, 0]}
                filter={`url(#${shadowId})`}
            />

            <rect
                x={x + 1}
                y={y + 1}
                width={Math.max(0, width - 2)}
                height={Math.max(0, highlightHeight - 1)}
                rx={8}
                fill="#FFFFFF"
                fillOpacity={0.12}
                pointerEvents="none"
            />
        </g>
    );
}

// Display category totals and trends with shared period filters.
export default function SalesByCategoryChart({
    data = EMPTY_DATA,
    monthlyData = EMPTY_DATA,
    dailyData = EMPTY_DATA
}) {
    const [view, setView] = useState("total");
    const [selectedYear, setSelectedYear] = useState("all");
    const [groupBy, setGroupBy] = useState("monthly");
    const [selectedMonth, setSelectedMonth] = useState("all");

    // Null means automatic Top 5 selection.
    const [manualCategories, setManualCategories] = useState(null);

    const reactId = useId().replace(/:/g, "");
    const gradientPrefix = `sales-category-gradient-${reactId}`;
    const shadowId = `sales-category-shadow-${reactId}`;

    const totals = Array.isArray(data) ? data : EMPTY_DATA;
    const months = Array.isArray(monthlyData) ? monthlyData : EMPTY_DATA;
    const days = Array.isArray(dailyData) ? dailyData : EMPTY_DATA;

    const hasMonthly = months.length > 0;
    const hasDaily = days.length > 0;
    const hasTrend = hasMonthly || hasDaily;
    const isTrend = view === "trend" && hasTrend;

    // Extract the complete category list for color assignment.
    const allCategories = useMemo(() => {
        const names = new Set();

        for (const point of [...totals, ...months, ...days]) {
            if (typeof point?.category === "string") {
                names.add(point.category);
            }
        }

        return [...names].sort((a, b) => a.localeCompare(b));
    }, [totals, months, days]);

    const colorMap = useMemo(() => buildColorMap(allCategories), [allCategories]);

    const categoryColorIndices = useMemo(() => {
        const indices = {};

        allCategories.forEach((category, index) => {
            indices[category] = index % CATEGORY_COLORS.length;
        });

        return indices;
    }, [allCategories]);

    // Extract available years from dated records.
    const availableYears = useMemo(() => {
        const years = new Set();

        for (const point of [...months, ...days]) {
            const period = point.month ?? point.date;

            if (typeof period === "string" && /^\d{4}-\d{2}/.test(period)) {
                years.add(period.slice(0, 4));
            }
        }

        return [...years].sort();
    }, [months, days]);

    const effectiveYear = availableYears.includes(selectedYear) ? selectedYear : "all";

    // Find months containing actual daily observations.
    const availableMonths = useMemo(() => {
        const values = new Set();

        for (const point of days) {
            if (
                typeof point?.date === "string" &&
                (effectiveYear === "all" || point.date.startsWith(`${effectiveYear}-`))
            ) {
                values.add(point.date.slice(5, 7));
            }
        }

        return [...values].sort();
    }, [days, effectiveYear]);

    const effectiveMonth = availableMonths.includes(selectedMonth) ? selectedMonth : "all";

    const effectiveGroupBy = groupBy === "daily" && hasDaily ? "daily" : "monthly";

    // Filter the selected monthly or daily trend records.
    const filteredTrendData = useMemo(() => {
        const source = effectiveGroupBy === "daily" ? days : months;
        const field = effectiveGroupBy === "daily" ? "date" : "month";

        return source.filter((point) => {
            const period = point?.[field];

            if (typeof period !== "string") return false;

            if (effectiveYear !== "all" && !period.startsWith(`${effectiveYear}-`)) {
                return false;
            }

            if (
                effectiveGroupBy === "daily" &&
                effectiveMonth !== "all" &&
                period.slice(5, 7) !== effectiveMonth
            ) {
                return false;
            }

            return true;
        });
    }, [months, days, effectiveGroupBy, effectiveYear, effectiveMonth]);

    // Calculate totals for the selected period.
    const periodTotals = useMemo(() => {
        if (effectiveYear === "all" && effectiveMonth === "all") {
            return aggregateCategories(totals);
        }

        const useDaily = effectiveGroupBy === "daily" && effectiveMonth !== "all";

        const source = useDaily ? days : months;
        const field = useDaily ? "date" : "month";

        return aggregateCategories(
            source.filter((point) => {
                const period = point?.[field];

                if (typeof period !== "string") return false;

                if (effectiveYear !== "all" && !period.startsWith(`${effectiveYear}-`)) {
                    return false;
                }

                if (useDaily && effectiveMonth !== "all" && period.slice(5, 7) !== effectiveMonth) {
                    return false;
                }

                return true;
            })
        );
    }, [totals, months, days, effectiveYear, effectiveMonth, effectiveGroupBy]);

    // Rank categories by revenue in the selected trend period.
    const rankedCategories = useMemo(
        () => aggregateCategories(filteredTrendData),
        [filteredTrendData]
    );

    const topCategories = useMemo(
        () => rankedCategories.slice(0, MAX_VISIBLE_CATEGORIES).map((item) => item.category),
        [rankedCategories]
    );

    // Keep user choices while allowing the automatic Top 5.
    const selectedCategories = useMemo(() => {
        if (manualCategories === null) {
            return topCategories;
        }

        const available = new Set(allCategories);

        return manualCategories.filter((category) => available.has(category));
    }, [manualCategories, topCategories, allCategories]);

    // Prepare category totals with percentage labels.
    const chartData = useMemo(() => {
        const total = periodTotals.reduce((sum, point) => sum + point.revenue, 0);

        const showShare =
            Number.isFinite(total) &&
            total > 0 &&
            periodTotals.every((point) => point.revenue >= 0);

        return periodTotals.map((point) => {
            const share = showShare ? ((point.revenue / total) * 100).toFixed(1) : null;

            return {
                ...point,
                color: colorMap[point.category],
                colorIndex: categoryColorIndices[point.category],
                revenueLabel: share === null ? formatCompact(point.revenue) : `${share}%`
            };
        });
    }, [periodTotals, colorMap, categoryColorIndices]);

    const hasData = chartData.length > 0;
    const chartWidth = Math.max(0, chartData.length * 125);

    // Change the year and reset the month.
    function handleYearChange(event) {
        setSelectedYear(event.target.value);
        setSelectedMonth("all");
    }

    // Change between monthly and daily aggregation.
    function handleGroupByChange(event) {
        setGroupBy(event.target.value);
        setSelectedMonth("all");
    }

    // Select or deselect up to five categories.
    function handleCategoryChange(category) {
        const current = selectedCategories;

        if (current.includes(category)) {
            setManualCategories(current.filter((item) => item !== category));
        } else if (current.length < MAX_VISIBLE_CATEGORIES) {
            setManualCategories([...current, category]);
        }
    }

    return (
        <article className="sales-category-card">
            <div className="sales-category-header">
                <div className="chart-heading">
                    <h2>Sales by Category</h2>
                    <p>
                        {isTrend
                            ? "Revenue trends by product category"
                            : "Revenue by product category"}
                    </p>
                </div>

                <div className="sales-category-view" role="group" aria-label="Category chart view">
                    <button type="button" aria-pressed={!isTrend} onClick={() => setView("total")}>
                        By total
                    </button>

                    <button
                        type="button"
                        aria-pressed={isTrend}
                        disabled={!hasTrend}
                        onClick={() => setView("trend")}
                    >
                        Over time
                    </button>
                </div>
            </div>

            {/* Year and aggregation filters. */}
            <div className="sales-category-controls">
                <select
                    aria-label="Category sales year"
                    value={effectiveYear}
                    disabled={!availableYears.length}
                    onChange={handleYearChange}
                >
                    <option value="all">All years</option>

                    {availableYears.map((year) => (
                        <option key={year} value={year}>
                            {year}
                        </option>
                    ))}
                </select>

                <select
                    aria-label="Category sales aggregation"
                    value={effectiveGroupBy}
                    onChange={handleGroupByChange}
                    disabled={!hasMonthly || !hasDaily}
                >
                    {hasMonthly && <option value="monthly">Monthly</option>}

                    {hasDaily && <option value="daily">Daily</option>}
                </select>

                {effectiveGroupBy === "daily" && (
                    <select
                        aria-label="Category sales month"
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
                )}
            </div>

            {/* Category selection is available when more than five exist. */}
            {isTrend && allCategories.length > MAX_VISIBLE_CATEGORIES && (
                <div className="sales-category-selection">
                    <details>
                        <summary>Categories ({selectedCategories.length}/5)</summary>

                        <div className="sales-category-selection__options">
                            {allCategories.map((category) => (
                                <label key={category}>
                                    <input
                                        type="checkbox"
                                        checked={selectedCategories.includes(category)}
                                        disabled={
                                            !selectedCategories.includes(category) &&
                                            selectedCategories.length >= MAX_VISIBLE_CATEGORIES
                                        }
                                        onChange={() => handleCategoryChange(category)}
                                    />

                                    <span
                                        className="sales-category-selection__color"
                                        style={{
                                            backgroundColor: colorMap[category]
                                        }}
                                        aria-hidden="true"
                                    />

                                    <span>{category}</span>
                                </label>
                            ))}

                            <button type="button" onClick={() => setManualCategories(null)}>
                                Reset to Top 5
                            </button>
                        </div>
                    </details>
                </div>
            )}

            <div className="sales-category-chart">
                {isTrend ? (
                    <CategoryRevenueTrend
                        data={filteredTrendData}
                        categories={selectedCategories}
                        colorMap={colorMap}
                        groupBy={effectiveGroupBy}
                        selectedYear={effectiveYear}
                        formatCompact={formatCompact}
                        formatRevenue={formatRevenue}
                    />
                ) : hasData ? (
                    <div className="sales-category-scroll">
                        <div
                            className="sales-category-chart-inner"
                            style={{ minWidth: chartWidth }}
                        >
                            <span className="sales-category-axis-title">Revenue</span>

                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={chartData}
                                    margin={{
                                        top: 32,
                                        right: 12,
                                        left: 0,
                                        bottom: 18
                                    }}
                                    barCategoryGap="36%"
                                >
                                    <defs>
                                        <filter
                                            id={shadowId}
                                            x="-25%"
                                            y="-20%"
                                            width="150%"
                                            height="150%"
                                        >
                                            <feDropShadow
                                                dx="0"
                                                dy="3"
                                                stdDeviation="3"
                                                floodColor="#51416C"
                                                floodOpacity="0.16"
                                            />
                                        </filter>

                                        {CATEGORY_COLORS.map((color, index) => (
                                            <linearGradient
                                                key={index}
                                                id={`${gradientPrefix}-${index}`}
                                                x1="0"
                                                y1="0"
                                                x2="0"
                                                y2="1"
                                            >
                                                <stop
                                                    offset="0%"
                                                    stopColor={lightenColor(color, 0.3)}
                                                />
                                                <stop offset="100%" stopColor={color} />
                                            </linearGradient>
                                        ))}
                                    </defs>

                                    <CartesianGrid stroke="#EEEAF3" vertical={false} />

                                    <XAxis
                                        dataKey="category"
                                        tick={{
                                            fontSize: 12,
                                            fill: "#79717F"
                                        }}
                                        tickLine={false}
                                        axisLine={false}
                                        interval={0}
                                        height={35}
                                        tickFormatter={(name) =>
                                            name.length > 15 ? `${name.slice(0, 13)}…` : name
                                        }
                                    />

                                    <YAxis
                                        width={48}
                                        tickFormatter={formatCompact}
                                        tick={{
                                            fontSize: 10,
                                            fill: "#79717F"
                                        }}
                                        tickLine={false}
                                        axisLine={false}
                                        domain={[
                                            (min) => Math.min(0, min),
                                            (max) => Math.max(0, max)
                                        ]}
                                    />

                                    <Tooltip
                                        formatter={(value) => [formatRevenue(value), "Revenue"]}
                                        contentStyle={{
                                            borderRadius: 12,
                                            border: "1px solid #ECE6F4",
                                            backgroundColor: "#FFFFFF",
                                            boxShadow: "0 8px 24px rgba(49,31,74,0.10)",
                                            fontSize: 12
                                        }}
                                        cursor={{
                                            fill: "#F5F0FA",
                                            fillOpacity: 0.4
                                        }}
                                    />

                                    <Bar
                                        dataKey="revenue"
                                        shape={(props) => (
                                            <GlossyBar
                                                {...props}
                                                gradientPrefix={gradientPrefix}
                                                shadowId={shadowId}
                                            />
                                        )}
                                        maxBarSize={86}
                                        isAnimationActive={false}
                                    >
                                        <LabelList
                                            dataKey="revenueLabel"
                                            position="top"
                                            offset={10}
                                            style={{
                                                fill: "#4C4458",
                                                fontSize: 12,
                                                fontWeight: 600
                                            }}
                                        />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                ) : (
                    <p className="sales-category-empty">
                        No category sales data available for the selected period.
                    </p>
                )}
            </div>

            {(hasData || isTrend) && (
                <p className="sales-category-axis-caption">
                    {isTrend
                        ? effectiveGroupBy === "daily"
                            ? "Date"
                            : "Month"
                        : "Product category"}
                </p>
            )}
        </article>
    );
}
