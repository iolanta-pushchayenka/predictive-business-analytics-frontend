/* @vitest-environment jsdom */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SalesForecastChart from "../src/components/analytics/SalesForecastChart.jsx";

// Mock Recharts to inspect chart data without depending on SVG layout in jsdom.
vi.mock("recharts", () => ({
    ResponsiveContainer: ({ children }) => <div data-testid="responsive-container">{children}</div>,

    LineChart: ({ data, children }) => (
        <div data-testid="line-chart" data-chart-data={JSON.stringify(data)}>
            {children}
        </div>
    ),

    CartesianGrid: () => null,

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

// Read the data passed to the mocked Recharts component.
function getChartData() {
    return JSON.parse(screen.getByTestId("line-chart").dataset.chartData);
}

// Find chart lines by their data key.
function getLine(key) {
    return screen.getAllByTestId("chart-line").find((line) => line.dataset.key === key);
}

// Verify calendar spacing, missing-day gaps, and forecast continuity.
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

    // The historical data is divided into two continuous runs.
    expect(actualRuns[0]).toHaveLength(2);
    expect(actualRuns[1]).toHaveLength(3);

    // The gap connects March 31 and April 2.
    expect(gaps).toHaveLength(2);
    expect(gaps[1].day - gaps[0].day).toBe(2);

    // Calendar spacing is based on actual days, not array positions.
    expect(actualRuns[0][1].day - actualRuns[0][0].day).toBe(1);

    // Seven predictions plus the last actual observation.
    expect(forecast).toHaveLength(8);

    expect(forecast[0].forecast).toBe(70);
    expect(forecast[0].day).toBe(actualRuns[1].at(-1).day);

    forecast.slice(1).forEach((row, index) => {
        expect(row.day - forecast[index].day).toBe(1);
        expect(row.forecast).toBe(80 + index);
    });

    // The boundary starts at the last historical observation.
    const boundary = Number(screen.getByTestId("reference-line").dataset.x);

    expect(boundary).toBe(forecast[0].day);

    // The horizontal axis uses a numeric calendar scale.
    const xAxis = screen.getByTestId("x-axis");

    expect(xAxis.dataset.type).toBe("number");
    expect(JSON.parse(xAxis.dataset.domain)).toEqual([actualRuns[0][0].day, forecast.at(-1).day]);

    // Missing-date connections remain separate dashed lines.
    expect(getLine("gap0").dataset.dash).toBe("5 5");
    expect(getLine("gap0").dataset.type).toBe("linear");
    expect(getLine("gap0").dataset.connectNulls).toBe("true");
});

// Verify the Y-axis domain for positive-only and negative revenue.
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

    // Positive revenue starts at zero; negative values remain visible.
    expect(yMin).toBeCloseTo(expectedMin);
    expect(yMax).toBeGreaterThan(86);

    // Consecutive dates do not create missing-data gaps.
    const lines = screen.getAllByTestId("chart-line");

    expect(lines.some((line) => line.dataset.key.startsWith("gap"))).toBe(false);
});

// Verify smooth interpolation and the forecast boundary.
it("uses monotone curves for actual sales and forecasts", () => {
    render(
        <SalesForecastChart historicalPoints={historicalPoints} forecastPoints={forecastPoints} />
    );

    const chart = screen.getByTestId("line-chart");

    const actualLines = within(chart)
        .getAllByTestId("chart-line")
        .filter((line) => line.dataset.key.startsWith("actual"));

    const forecastLine = getLine("forecast");
    const gapLine = getLine("gap0");

    // Observed sales and predictions use smooth curves.
    actualLines.forEach((line) => {
        expect(line.dataset.type).toBe("monotone");
        expect(line.dataset.connectNulls).toBe("false");
    });

    expect(forecastLine.dataset.type).toBe("monotone");
    expect(forecastLine.dataset.connectNulls).toBe("false");

    // Missing-data gaps stay straight and dashed.
    expect(gapLine.dataset.type).toBe("linear");
    expect(gapLine.dataset.dash).toBe("5 5");
});
