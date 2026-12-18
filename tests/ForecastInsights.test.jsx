/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ForecastInsights from "../src/components/analytics/ForecastInsights.jsx";

afterEach(cleanup);

it.each([
    [2, 3, "33.33%", "lower average error", "positive"],
    [5, 3, "66.67%", "higher average error", "negative"],
    [0, 5, "100.00%", "lower average error", "positive"]
])("compares model MAE %s with baseline MAE %s", (model, baseline, value, label, tone) => {
    render(<ForecastInsights modelMAE={model} baselineMAE={baseline} />);
    const percentage = screen.getByText(value);
    expect(percentage.classList.contains(`forecast-accuracy__value--${tone}`)).toBe(true);
    expect(screen.getByText(label).contains(percentage)).toBe(true);
    expect(
        screen.getByText(/Compared with the simple baseline on historical test data/)
    ).toBeTruthy();
});

it.each([
    [0, 0, "Same average error", /had the same error/],
    [5, 0, "Simple baseline was more accurate", /baseline had zero error/],
    [99.996, 100, "Similar average errors", /performed similarly/],
    [1, Number.MIN_VALUE, "Simple baseline was more accurate", /too large to display/]
])("explains MAEs %s and %s without a misleading percentage", (model, baseline, label, note) => {
    render(<ForecastInsights modelMAE={model} baselineMAE={baseline} />);
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
});

it.each([
    [undefined, 2],
    [2, NaN],
    [Infinity, 0],
    [-1, 2],
    [1, -2]
])("reports unavailable comparison for invalid MAEs %s and %s", (model, baseline) => {
    render(<ForecastInsights modelMAE={model} baselineMAE={baseline} />);
    expect(screen.getByText("Comparison unavailable")).toBeTruthy();
    expect(screen.getByText("Test errors are missing or invalid.")).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByText("Model details")).toBeNull();
});

const contribution = (feature, meanAbsoluteShap) => ({ feature, meanAbsoluteShap });

it("opens and closes the strongest valid feature even when test metrics are missing", () => {
    const features = [
        null,
        contribution(42, 99),
        contribution("friday", Infinity),
        contribution("sunday", 2),
        contribution("elapsed_calendar_days", 8),
        contribution("tuesday", 5)
    ];
    render(<ForecastInsights featureImportance={{ features }} />);
    expect(screen.getByText("Comparison unavailable")).toBeTruthy();
    const summary = screen.getByText("Model details");
    const details = summary.closest("details");
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(details.textContent).toContain("Time trend");
    expect(screen.queryByText("Friday")).toBeNull();
    fireEvent.click(summary);
    expect(details.open).toBe(false);
});

it.each([
    [[contribution("saturday", 2), contribution("friday", 2)], "Saturday"],
    [[contribution("holiday_flag", 4)], "holiday_flag"],
    [[contribution("tuesday", 0), contribution("sunday", 0)], "No dominant feature"]
])("explains feature contributions %j as %s", (features, label) => {
    render(<ForecastInsights modelMAE={1} baselineMAE={1} featureImportance={{ features }} />);
    fireEvent.click(screen.getByText("Model details"));
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText("Same average error")).toBeTruthy();
});

it("hides stale details for malformed, empty or unusable feature lists", () => {
    const view = (features) => (
        <ForecastInsights modelMAE={1} baselineMAE={2} featureImportance={{ features }} />
    );
    const { rerender } = render(view([contribution("friday", 1)]));
    fireEvent.click(screen.getByText("Model details"));
    for (const features of [
        {},
        [],
        [null, contribution("sunday", -1), contribution("tuesday", "3")]
    ]) {
        rerender(view(features));
        expect(screen.queryByText("Model details")).toBeNull();
        expect(screen.queryByText("Friday")).toBeNull();
        expect(screen.getByText("50.00%")).toBeTruthy();
    }
});
