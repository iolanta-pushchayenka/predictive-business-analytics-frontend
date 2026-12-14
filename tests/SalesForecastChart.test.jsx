/* @vitest-environment jsdom */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import SalesForecastChart from "../src/components/analytics/SalesForecastChart.jsx";

// Mock Recharts to inspect chart data without SVG layout in jsdom.
vi.mock("recharts", () => ({
    ResponsiveContainer: ({ children }) => <div data-testid="responsive-container">{children}</div>,

    ComposedChart: ({ data, children }) => (
        <div data-testid="composed-chart" data-chart-data={JSON.stringify(data)}>
            {children}
        </div>
    ),

    CartesianGrid: () => null,

    // Represent actual sales and forecasts rendered through Area.
    Area: ({ dataKey, type, connectNulls }) => (
        <div
            data-testid="chart-area"
            data-key={dataKey}
            data-type={type}
            data-connect-nulls={String(connectNulls)}
        />
    ),

    // Represent dashed connections across missing historical dates.
    Line: ({ dataKey, type, connectNulls, strokeDasharray }) => (
        <div
            data-testid="chart-line"
            data-key={dataKey}
            data-type={type}
            data-connect-nulls={String(connectNulls)}
            data-dash={strokeDasharray ?? ""}
        />
    ),

    XAxis: ({ type, domain, ticks }) => (
        <div
            data-testid="x-axis"
            data-type={type}
            data-domain={JSON.stringify(domain)}
            data-ticks={JSON.stringify(ticks)}
        />
    ),

    YAxis: ({ type, domain }) => (
        <div data-testid="y-axis" data-type={type} data-domain={JSON.stringify(domain)} />
    ),

    ReferenceLine: ({ x }) => <div data-testid="reference-line" data-x={x} />,

    Tooltip: () => null
}));

afterEach(cleanup);

const historicalPoints = [
    { date: "2026-03-30", dailyRevenue: 20 },
    { date: "2026-03-31", dailyRevenue: 30 },
    { date: "2026-04-02", dailyRevenue: 50 },
    { date: "2026-04-03", dailyRevenue: 60 },
    { date: "2026-04-04", dailyRevenue: 70 }
];

const forecastPoints = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-04-${String(index + 5).padStart(2, "0")}`,
    predictedRevenue: 80 + index
}));

// Read the data passed to ComposedChart.
function getChartData() {
    return JSON.parse(screen.getByTestId("composed-chart").dataset.chartData);
}

// Find an Area or Line series by its data key.
function getSeries(key) {
    const areas = screen.queryAllByTestId("chart-area");
    const lines = screen.queryAllByTestId("chart-line");

    return [...areas, ...lines].find((series) => series.dataset.key === key);
}

// Verify calendar spacing, missing days and forecast continuity.
it("keeps calendar spacing across a missing day and anchors all seven forecast points", () => {
    render(
        <SalesForecastChart historicalPoints={historicalPoints} forecastPoints={forecastPoints} />
    );

    const data = getChartData();

    const actualRuns = [
        data.filter((row) => row.actual0 !== undefined),
        data.filter((row) => row.actual1 !== undefined)
    ];

    const gaps = data.filter((row) => row.gap0 !== undefined);
    const forecast = data.filter((row) => row.forecast !== undefined);

    // Historical observations form two continuous runs.
    expect(actualRuns[0]).toHaveLength(2);
    expect(actualRuns[1]).toHaveLength(3);

    // The gap connects March 31 and April 2.
    expect(gaps).toHaveLength(2);
    expect(gaps[1].day - gaps[0].day).toBe(2);

    // Calendar spacing uses actual days, not array positions.
    expect(actualRuns[0][1].day - actualRuns[0][0].day).toBe(1);

    // Forecast contains seven predictions and the final actual value.
    expect(forecast).toHaveLength(8);

    expect(forecast[0].forecast).toBe(70);
    expect(forecast[0].day).toBe(actualRuns[1].at(-1).day);

    forecast.slice(1).forEach((row, index) => {
        expect(row.day - forecast[index].day).toBe(1);
        expect(row.forecast).toBe(80 + index);
    });

    // The reference line marks the last historical observation.
    const boundary = Number(screen.getByTestId("reference-line").dataset.x);

    expect(boundary).toBe(forecast[0].day);

    // The horizontal axis preserves the calendar domain.
    const xAxis = screen.getByTestId("x-axis");

    expect(xAxis.dataset.type).toBe("number");

    expect(JSON.parse(xAxis.dataset.domain)).toEqual([actualRuns[0][0].day, forecast.at(-1).day]);

    // Missing dates are connected by a dashed line.
    const gapLine = getSeries("gap0");

    expect(gapLine).toBeDefined();
    expect(gapLine.dataset.dash).toBe("5 5");
    expect(gapLine.dataset.type).toBe("basis");
    expect(gapLine.dataset.connectNulls).toBe("true");
});

// Verify the Y-axis domain for positive and negative revenue.
it.each([
    ["positive-only values", 25, 0],
    ["negative values", -25, -36.1]
])("sets the Y-axis range for %s", (_, dailyRevenue, expectedMin) => {
    render(
        <SalesForecastChart
            historicalPoints={[
                { date: "2026-04-03", dailyRevenue },
                { date: "2026-04-04", dailyRevenue: 40 }
            ]}
            forecastPoints={forecastPoints}
        />
    );

    const yAxis = screen.getByTestId("y-axis");

    const [yMin, yMax] = JSON.parse(yAxis.dataset.domain);

    // Positive-only revenue starts at zero.
    // Negative values remain visible below zero.
    expect(yMin).toBeCloseTo(expectedMin);
    expect(yMax).toBeGreaterThan(86);

    // Consecutive historical dates do not create gap lines.
    const lines = screen.queryAllByTestId("chart-line");

    expect(lines.some((line) => line.dataset.key.startsWith("gap"))).toBe(false);
});

// Verify the rendering types of actual, forecast and gap series.
it("uses monotone curves for actual sales and forecasts", () => {
    render(
        <SalesForecastChart historicalPoints={historicalPoints} forecastPoints={forecastPoints} />
    );

    const chart = screen.getByTestId("composed-chart");

    const actualAreas = within(chart)
        .getAllByTestId("chart-area")
        .filter((area) => area.dataset.key.startsWith("actual"));

    const forecastArea = getSeries("forecast");
    const gapLine = getSeries("gap0");

    // Observed sales are rendered as smooth Area curves.
    expect(actualAreas).toHaveLength(2);

    actualAreas.forEach((area) => {
        expect(area.dataset.type).toBe("basis");
        expect(area.dataset.connectNulls).toBe("false");
    });

    // Forecast also uses a smooth Area curve.
    expect(forecastArea).toBeDefined();
    expect(forecastArea.dataset.type).toBe("basis");
    expect(forecastArea.dataset.connectNulls).toBe("false");

    // Missing-date connections remain dashed Line series.
    expect(gapLine).toBeDefined();
    expect(gapLine.dataset.type).toBe("basis");
    expect(gapLine.dataset.dash).toBe("5 5");
    expect(gapLine.dataset.connectNulls).toBe("true");
});
