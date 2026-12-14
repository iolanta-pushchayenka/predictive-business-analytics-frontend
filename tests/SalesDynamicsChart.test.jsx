/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import SalesDynamicsChart from "../src/components/analytics/SalesDynamicsChart.jsx";

vi.mock("recharts", async () => {
    const React = await import("react");
    const ChartData = React.createContext([]);

    return {
        ResponsiveContainer: ({ children }) => children,
        ComposedChart: ({ data, children }) => (
            <ChartData.Provider value={data}>
                <svg>{children}</svg>
            </ChartData.Provider>
        ),
        Area: () => null,
        Line: () => null,
        CartesianGrid: () => null,
        XAxis: () => null,
        YAxis: () => null,
        Tooltip: ({ content }) => {
            const [item] = React.useContext(ChartData);
            return (
                <foreignObject>
                    {content({
                        active: true,
                        label: item.month ?? item.date,
                        payload: [{ dataKey: "revenue", value: item.revenue }]
                    })}
                </foreignObject>
            );
        }
    };
});

afterEach(cleanup);

it("uses the revenue tooltip with the existing monthly and daily date formats", () => {
    render(
        <SalesDynamicsChart
            monthlySales={[{ month: "2025-01", revenue: 1234.567 }]}
            dailySales={[{ date: "2025-01-03", revenue: 0 }]}
        />
    );

    expect(screen.getByText("Revenue", { selector: ".revenue-tooltip__label" })).toBeTruthy();
    expect(screen.getByText("Jan 2025", { selector: ".revenue-tooltip__date" })).toBeTruthy();
    expect(
        screen.getByText("1,234.57", {
            selector: ".revenue-tooltip__value"
        })
    ).toBeTruthy();

    const grouping = screen.getByRole("combobox", { name: "Group by" });
    fireEvent.change(grouping, { target: { value: "daily" } });

    expect(screen.getByText("Jan 3, 2025", { selector: ".revenue-tooltip__date" })).toBeTruthy();
    expect(screen.getByText("0", { selector: ".revenue-tooltip__value" })).toBeTruthy();
});
