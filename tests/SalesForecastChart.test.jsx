// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import SalesForecastChart from "../src/components/analytics/SalesForecastChart.jsx";

afterEach(cleanup);

const forecastPoints = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-04-${String(index + 5).padStart(2, "0")}`,
    predictedRevenue: 80 + index
}));

function pathPoints(container, selector) {
    const path = container.querySelector(selector).getAttribute("d");
    return [...path.matchAll(/([ML]) (\S+) (\S+)/g)].map(([, command, x, y]) => ({
        command,
        x: Number(x),
        y: Number(y)
    }));
}

it("keeps calendar spacing across a missing day and anchors all seven forecast points", () => {
    const { container } = render(
        <SalesForecastChart
            historicalPoints={[
                { date: "2026-03-30", dailyRevenue: 20 },
                { date: "2026-03-31", dailyRevenue: 30 },
                { date: "2026-04-02", dailyRevenue: 50 },
                { date: "2026-04-03", dailyRevenue: 60 },
                { date: "2026-04-04", dailyRevenue: 70 }
            ]}
            forecastPoints={forecastPoints}
        />
    );

    const actual = pathPoints(container, ".forecast-actual-line");
    const gap = pathPoints(container, ".forecast-gap-line");
    const forecast = pathPoints(container, ".forecast-predicted-line");
    const dayWidth = actual[1].x - actual[0].x;

    expect(actual.map((point) => point.command)).toEqual(["M", "L", "M", "L", "L"]);
    expect(gap).toEqual(
        [actual[1], actual[2]].map((point, index) => ({
            ...point,
            command: index === 0 ? "M" : "L"
        }))
    );
    expect(gap[1].x - gap[0].x).toBeCloseTo(2 * dayWidth);
    expect(forecast).toHaveLength(8);
    expect(forecast[0]).toEqual({ ...actual.at(-1), command: "M" });
    expect(Number(container.querySelector(".forecast-boundary").getAttribute("x1"))).toBe(
        forecast[0].x
    );
    forecast.slice(1).forEach((point, index) => {
        expect(point.x - forecast[index].x).toBeCloseTo(dayWidth);
    });
});

it.each([
    ["positive-only values", 25, 0],
    ["negative values", -25, -36.1]
])("sets the Y-axis range for %s", (_, dailyRevenue, expectedMin) => {
    const { container } = render(
        <SalesForecastChart
            historicalPoints={[
                { date: "2026-04-03", dailyRevenue },
                { date: "2026-04-04", dailyRevenue: 40 }
            ]}
            forecastPoints={forecastPoints}
        />
    );

    const ticks = [...container.querySelectorAll(".forecast-grid-line + text")].map((tick) =>
        Number(tick.textContent)
    );

    expect(container.querySelector(".forecast-gap-line")).toBeNull();
    expect(ticks[0]).toBe(expectedMin);
    expect(ticks.at(-1)).toBeGreaterThan(86);
});
