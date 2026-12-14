/* @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import KpiCard from "../src/components/analytics/KpiCard.jsx";

afterEach(cleanup);

it.each([
    ["+12.4%", "positive", "arrow-up-right"],
    ["-8.5%", "negative", "arrow-down-right"],
    ["0%", "neutral", "minus"],
])("renders the %s monthly trend and comparison caption", (change, trend, icon) => {
    render(<KpiCard title="Total Sales" value="$1,234.56" change={change} />);

    expect(screen.getByText("Total Sales")).toBeTruthy();
    expect(screen.getByText("$1,234.56")).toBeTruthy();
    const indicator = screen.getByText(change).parentElement;
    expect(indicator.classList.contains(`kpi-change-${trend}`)).toBe(true);
    expect(indicator.querySelector(`.lucide-${icon}`)?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("vs. previous month")).toBeTruthy();
});

it("renders a zero value with its supporting description", () => {
    render(<KpiCard title="Model MAE" value={0} description="Linear regression · test period" />);

    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.getByText("Linear regression · test period")).toBeTruthy();
    expect(screen.queryByText("vs. previous month")).toBeNull();
});

it("renders the existing fallbacks when the value and monthly change are unavailable", () => {
    render(<KpiCard title="Average Order Value" value={null} change="N/A" />);

    expect(screen.getByText("Not available")).toBeTruthy();
    expect(screen.getByText("Monthly change unavailable")).toBeTruthy();
});
