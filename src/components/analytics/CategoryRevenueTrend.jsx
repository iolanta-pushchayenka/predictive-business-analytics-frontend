import { useId, useMemo } from "react";
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";

import "./RevenueTooltip.css";

const MONTH_NAMES = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
];

// Format normalized dates without timezone conversion.
function formatPeriod(value, groupBy, includeYear = true) {
    if (typeof value !== "string") return "";

    const [year, month, day] = value.split("-");
    const monthName = MONTH_NAMES[Number(month) - 1] ?? month;

    if (groupBy === "monthly") {
        return includeYear ? `${monthName} ${year}` : monthName;
    }

    return includeYear ? `${monthName} ${Number(day)}, ${year}` : `${monthName} ${Number(day)}`;
}

// Build one chart point per period, with a value for each selected category.
function buildTrend(data, categories, groupBy) {
    const field = groupBy === "daily" ? "date" : "month";
    const periods = new Map();

    for (const point of data) {
        const period = point?.[field];

        if (
            typeof period !== "string" ||
            typeof point?.category !== "string" ||
            !Number.isFinite(point.revenue)
        ) {
            continue;
        }

        if (!periods.has(period)) {
            periods.set(period, new Map());
        }

        const values = periods.get(period);

        values.set(point.category, (values.get(point.category) ?? 0) + point.revenue);
    }

    return [...periods.entries()]
        .sort(([first], [second]) => first.localeCompare(second))
        .map(([period, values]) => {
            const row = { period };

            for (const category of categories) {
                row[category] = values.get(category) ?? null;
            }

            return row;
        });
}

// Display selected category trends with a shared tooltip and legend.
export default function CategoryRevenueTrend({
    data = [],
    categories = [],
    colorMap = {},
    groupBy = "monthly",
    selectedYear = "all",
    formatCompact,
    formatRevenue
}) {
    const reactId = useId();
    const shadowId = `category-line-shadow-${reactId.replace(/:/g, "")}`;

    const points = useMemo(
        () => buildTrend(data, categories, groupBy),
        [data, categories, groupBy]
    );

    const hasVisibleValues = points.some((point) =>
        categories.some((category) => Number.isFinite(point[category]))
    );

    if (!points.length || !categories.length || !hasVisibleValues) {
        return (
            <p className="sales-category-empty">
                No category sales data available for the selected period.
            </p>
        );
    }

    return (
        <div className="sales-category-trend">
            <div className="sales-category-trend__plot">
                <span className="sales-category-axis-title">Revenue</span>

                <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                        data={points}
                        margin={{
                            top: 28,
                            right: 12,
                            left: 0,
                            bottom: 12
                        }}
                    >
                        <defs>
                            <filter id={shadowId} x="-20%" y="-35%" width="140%" height="170%">
                                <feDropShadow
                                    dx="0"
                                    dy="2"
                                    stdDeviation="2"
                                    floodColor="#51416C"
                                    floodOpacity="0.13"
                                />
                            </filter>
                        </defs>

                        <CartesianGrid stroke="#EEEAF3" vertical={false} />

                        <XAxis
                            dataKey="period"
                            tickFormatter={(value) =>
                                formatPeriod(value, groupBy, selectedYear === "all")
                            }
                            minTickGap={20}
                            tick={{
                                fontSize: 11,
                                fill: "#8B8596"
                            }}
                            tickLine={false}
                            axisLine={false}
                        />

                        <YAxis
                            width={48}
                            tickFormatter={formatCompact}
                            tick={{
                                fontSize: 10,
                                fill: "#8B8596"
                            }}
                            tickLine={false}
                            axisLine={false}
                            domain={[(min) => Math.min(0, min), "auto"]}
                        />

                        <Tooltip
                            cursor={{
                                stroke: "#D9D2E6",
                                strokeWidth: 1.5
                            }}
                            content={({ active, payload, label }) => {
                                if (!active || !payload?.length) {
                                    return null;
                                }

                                const validEntries = payload.filter((entry) =>
                                    Number.isFinite(entry.value)
                                );

                                if (!validEntries.length) {
                                    return null;
                                }

                                return (
                                    <div className="revenue-tooltip">
                                        <span className="revenue-tooltip__date">
                                            {formatPeriod(label, groupBy)}
                                        </span>

                                        {validEntries.map((entry) => (
                                            <div
                                                className="revenue-tooltip__row"
                                                key={entry.dataKey}
                                            >
                                                <span
                                                    className="revenue-tooltip__dot"
                                                    style={{
                                                        backgroundColor: entry.color
                                                    }}
                                                    aria-hidden="true"
                                                />

                                                <span className="revenue-tooltip__label">
                                                    {entry.name}
                                                </span>

                                                <strong className="revenue-tooltip__value">
                                                    {formatRevenue(entry.value)}
                                                </strong>
                                            </div>
                                        ))}
                                    </div>
                                );
                            }}
                        />

                        {categories.map((category) => (
                            <Line
                                key={category}
                                type="basis"
                                dataKey={category}
                                name={category}
                                stroke={colorMap[category] ?? "#7950A3"}
                                strokeWidth={0.8}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                filter={`url(#${shadowId})`}
                                dot={false}
                                activeDot={{
                                    r: 5,
                                    fill: "#FFFFFF",
                                    stroke: colorMap[category] ?? "#7950A3",
                                    strokeWidth: 2.5
                                }}
                                connectNulls={true}
                                isAnimationActive={false}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </div>

            <div className="sales-category-trend__legend" aria-label="Displayed product categories">
                {categories.map((category) => (
                    <span className="sales-category-trend__legend-item" key={category}>
                        <i
                            aria-hidden="true"
                            style={{
                                backgroundColor: colorMap[category] ?? "#7950A3"
                            }}
                        />
                        {category}
                    </span>
                ))}
            </div>
        </div>
    );
}
