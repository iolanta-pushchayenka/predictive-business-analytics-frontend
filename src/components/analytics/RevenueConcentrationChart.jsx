import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { formatMoney } from "../../utils/formatMoney.js";

import "./ChartHeading.css";
import "./RevenueConcentrationChart.css";

const TOP_COLOR = "#ac8acd";
const REMAINING_COLOR = "#83d4b4";

// Format a percentage without changing the original calculation.
function formatPercent(value) {
    return `${value.toFixed(1)}%`;
}

// Display customer revenue concentration as a donut chart.
export default function RevenueConcentrationChart({ data }) {
    const isAvailable =
        data?.status === "available" &&
        Number.isFinite(data.top20Revenue) &&
        Number.isFinite(data.remainingRevenue) &&
        Number.isFinite(data.top20RevenuePercent) &&
        Number.isFinite(data.remainingRevenuePercent) &&
        data.top20Revenue >= 0 &&
        data.remainingRevenue >= 0 &&
        data.totalRevenue > 0;

    // Recharts needs non-negative values for donut segments.
    const chartData = isAvailable
        ? [
              {
                  name: "Top 20% of customers",
                  value: data.top20Revenue,
                  color: TOP_COLOR
              },
              {
                  name: "Remaining customers",
                  value: data.remainingRevenue,
                  color: REMAINING_COLOR
              }
          ]
        : [];

    const topShare = isAvailable ? formatPercent(data.top20RevenuePercent) : null;

    return (
        <article className="revenue-concentration-card">
            <div className="chart-heading">
                <h2>Customer Revenue Concentration</h2>
                <p>How revenue is distributed among customers</p>
            </div>

            {isAvailable ? (
                <>
                    <div className="revenue-concentration-content">
                        <div
                            className="revenue-concentration-chart"
                            role="img"
                            aria-label={`Top 20% of customers generate ${topShare} of total net revenue.`}
                        >
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={chartData}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius="68%"
                                        outerRadius="88%"
                                        paddingAngle={1}
                                        stroke="#ffffff"
                                        strokeWidth={2}
                                        isAnimationActive={false}
                                    >
                                        {chartData.map((item) => (
                                            <Cell key={item.name} fill={item.color} />
                                        ))}
                                    </Pie>

                                    <Tooltip
                                        formatter={(value) => [
                                            formatMoney(String(value)),
                                            "Net revenue"
                                        ]}
                                        contentStyle={{
                                            borderRadius: 12,
                                            border: "1px solid #ECE6F4",
                                            backgroundColor: "#FFFFFF",
                                            boxShadow: "0 8px 24px rgba(49,31,74,0.10)",
                                            fontSize: 12
                                        }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>

                            <div className="revenue-concentration-center" aria-hidden="true">
                                <strong>{topShare}</strong>
                                <span>Top 20%</span>
                            </div>
                        </div>

                        <div className="revenue-concentration-legend">
                            <div className="revenue-concentration-legend-item">
                                <span
                                    className="revenue-concentration-dot"
                                    style={{ backgroundColor: TOP_COLOR }}
                                    aria-hidden="true"
                                />

                                <div>
                                    <p>Top 20% of customers</p>
                                    <strong>{formatMoney(String(data.top20Revenue))}</strong>
                                    <span>{formatPercent(data.top20RevenuePercent)}</span>
                                </div>
                            </div>

                            <div className="revenue-concentration-legend-item">
                                <span
                                    className="revenue-concentration-dot"
                                    style={{ backgroundColor: REMAINING_COLOR }}
                                    aria-hidden="true"
                                />

                                <div>
                                    <p>Remaining customers</p>
                                    <strong>{formatMoney(String(data.remainingRevenue))}</strong>
                                    <span>{formatPercent(data.remainingRevenuePercent)}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="revenue-concentration-summary">
                        <p>
                            <strong>{data.top20Count}</strong> of{" "}
                            <strong>{data.customerCount}</strong> customers account for{" "}
                            <strong>{topShare}</strong> of net revenue.
                        </p>

                        <p>
                            <strong>{data.customersFor80Percent}</strong>{" "}
                            {data.customersFor80Percent === 1 ? "customer is" : "customers are"}{" "}
                            needed to reach 80% of total net revenue.
                        </p>
                    </div>
                </>
            ) : (
                <div className="revenue-concentration-empty" role="status">
                    <p>Customer revenue concentration is unavailable.</p>

                    <span>
                        {data?.reason === "missing_customer_mapping"
                            ? "Map a Customer ID column to calculate customer revenue concentration."
                            : data?.reason === "negative_customer_revenue"
                              ? "Some customers have negative net revenue, so a meaningful revenue share cannot be calculated."
                              : data?.reason === "non_positive_total_revenue"
                                ? "Total net revenue must be positive to calculate revenue shares."
                                : "There is not enough eligible customer revenue data for this chart."}
                    </span>
                </div>
            )}
        </article>
    );
}
