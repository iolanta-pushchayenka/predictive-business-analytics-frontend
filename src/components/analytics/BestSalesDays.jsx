import "./ChartHeading.css";
import { useMemo, useState } from "react";

import BestSalesDayCell from "./BestSalesDayCell";
import "./BestSalesDays.css";
import { aggregateHeatmap } from "../../utils/aggregateHeatmap.js";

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

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const COLORS = ["#F1EAF8", "#DDCAEE", "#C5A4E2", "#A87BCC", "#8053A5"];

const EMPTY_DATA = [];

// Choose a color based on the range of observed averages.
function getCellColor(value, min, max) {
    if (max === min) {
        return COLORS[2];
    }

    const ratio = (value - min) / (max - min);
    const index = Math.min(COLORS.length - 1, Math.floor(ratio * COLORS.length));

    return COLORS[index];
}

// Render the sales heatmap with year and month filters.
export default function BestSalesDays({ data }) {
    const [selectedYear, setSelectedYear] = useState("all");
    const [selectedMonth, setSelectedMonth] = useState("all");

    const heatmapData = Array.isArray(data) ? data : EMPTY_DATA;

    // Extract the years present in the dataset.
    const availableYears = useMemo(
        () => [...new Set(heatmapData.map((item) => String(item.year)))].sort(),
        [heatmapData]
    );

    const effectiveYear = availableYears.includes(selectedYear) ? selectedYear : "all";

    // Aggregate results across years when All years is selected.
    const aggregatedData = useMemo(
        () => aggregateHeatmap(heatmapData, effectiveYear),
        [heatmapData, effectiveYear]
    );

    // Index cells by month and weekday for efficient rendering.
    const cellMap = useMemo(
        () => new Map(aggregatedData.map((item) => [`${item.month}-${item.weekdayIndex}`, item])),
        [aggregatedData]
    );

    const availableMonths = useMemo(
        () => new Set(aggregatedData.map((item) => item.month)),
        [aggregatedData]
    );

    const monthValue = Number(selectedMonth);

    const effectiveMonth =
        selectedMonth === "all" || availableMonths.has(monthValue) ? selectedMonth : "all";

    // Display either all months or one selected month.
    const visibleMonths =
        effectiveMonth === "all"
            ? MONTH_NAMES.map((name, index) => ({
                  name,
                  number: index + 1
              }))
            : [
                  {
                      name: MONTH_NAMES[monthValue - 1],
                      number: monthValue
                  }
              ];

    // Use only visible cells when calculating the color scale.
    const visibleData = useMemo(
        () =>
            aggregatedData.filter(
                (item) => effectiveMonth === "all" || item.month === Number(effectiveMonth)
            ),
        [aggregatedData, effectiveMonth]
    );

    const averages = visibleData.map((item) => item.averageRevenue);

    const min = averages.length ? Math.min(...averages) : 0;
    const max = averages.length ? Math.max(...averages) : 0;

    const hasData = aggregatedData.length > 0;

    // Return an observed cell without replacing missing data with zero.
    function getCell(month, weekdayIndex) {
        return cellMap.get(`${month}-${weekdayIndex}`) ?? null;
    }

    return (
        <article className="best-sales-card">
            <div className="best-sales-header">
                <div className="chart-heading">
                    <h2>Best Sales Days</h2>
                    <p>Average daily revenue by month and weekday</p>
                </div>

                <div className="best-sales-controls">
                    {/* Select a year or combine all available years. */}
                    <select
                        aria-label="Heatmap year"
                        value={effectiveYear}
                        onChange={(event) => {
                            setSelectedYear(event.target.value);
                            setSelectedMonth("all");
                        }}
                    >
                        <option value="all">All years</option>

                        {availableYears.map((year) => (
                            <option key={year} value={year}>
                                {year}
                            </option>
                        ))}
                    </select>

                    {/* Select a specific month for a detailed view. */}
                    <select
                        aria-label="Heatmap month"
                        value={effectiveMonth}
                        onChange={(event) => setSelectedMonth(event.target.value)}
                    >
                        <option value="all">All months</option>

                        {MONTH_NAMES.map((month, index) => (
                            <option
                                key={month}
                                value={String(index + 1)}
                                disabled={!availableMonths.has(index + 1)}
                            >
                                {month}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {!hasData ? (
                <p className="best-sales-empty">No sales data available for the selected period.</p>
            ) : effectiveMonth === "all" ? (
                /* Full heatmap: weekdays × months. */
                <div className="best-sales-scroll">
                    <table className="best-sales-table">
                        <thead>
                            <tr>
                                <th scope="col">Day</th>

                                {visibleMonths.map((month) => (
                                    <th scope="col" key={month.number}>
                                        {month.name.slice(0, 3)}
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        <tbody>
                            {WEEKDAYS.map((weekday, weekdayIndex) => (
                                <tr key={weekday}>
                                    <th scope="row">{weekday.slice(0, 3)}</th>

                                    {visibleMonths.map((month) => {
                                        const cell = getCell(month.number, weekdayIndex);

                                        return (
                                            <td key={month.number}>
                                                <BestSalesDayCell
                                                    cell={cell}
                                                    month={month.name}
                                                    weekday={weekday}
                                                    backgroundColor={
                                                        cell
                                                            ? getCellColor(
                                                                  cell.averageRevenue,
                                                                  min,
                                                                  max
                                                              )
                                                            : undefined
                                                    }
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                /* Detailed view: seven weekday cards for the selected month. */
                <div className="best-sales-month-grid">
                    {WEEKDAYS.map((weekday, weekdayIndex) => {
                        const month = visibleMonths[0];

                        const cell = getCell(month.number, weekdayIndex);

                        return (
                            <div className="best-sales-day" key={weekday}>
                                <span className="best-sales-day-name">{weekday}</span>

                                <BestSalesDayCell
                                    cell={cell}
                                    month={month.name}
                                    weekday={weekday}
                                    variant="detail"
                                    backgroundColor={
                                        cell
                                            ? getCellColor(cell.averageRevenue, min, max)
                                            : undefined
                                    }
                                />

                                <span className="best-sales-day-count">
                                    {cell ? `${cell.daysCount} observed days` : "No data"}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}

            {hasData && (
                <div className="best-sales-footer">
                    <div className="best-sales-legend">
                        <span>Lower</span>

                        {COLORS.map((color) => (
                            <span
                                key={color}
                                className="best-sales-legend-step"
                                style={{
                                    backgroundColor: color
                                }}
                            />
                        ))}

                        <span>Higher</span>
                    </div>

                    <p>
                        Average revenue is calculated using days with recorded sales only. Empty
                        cells indicate missing observations.
                    </p>
                </div>
            )}
        </article>
    );
}
