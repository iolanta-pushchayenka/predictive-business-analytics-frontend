/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    Bar,
    BarChart,
    ComposedChart,
    LabelList,
    LineChart,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";
import SalesByCategoryChart from "../src/components/analytics/SalesByCategoryChart.jsx";
import CategoryRevenueTrend from "../src/components/analytics/CategoryRevenueTrend.jsx";
import SalesDynamicsChart from "../src/components/analytics/SalesDynamicsChart.jsx";

// jsdom has no layout. Capture the data and callbacks passed to Recharts before drawing.
vi.mock("recharts", () => {
    const chart = () => vi.fn(({ children }) => <svg>{children}</svg>);
    return {
        ResponsiveContainer: ({ children }) => children,
        BarChart: chart(),
        LineChart: chart(),
        ComposedChart: chart(),
        Bar: vi.fn(({ children }) => children),
        Rectangle: ({ fill }) => <rect fill={fill} />,
        LabelList: vi.fn(() => null),
        XAxis: vi.fn(() => null),
        YAxis: vi.fn(() => null),
        Tooltip: vi.fn(() => null),
        CartesianGrid: () => null,
        Area: () => null,
        Line: () => null
    };
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const props = (component) => component.mock.lastCall[0];
const change = (label, value) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const options = (label) =>
    within(screen.getByLabelText(label))
        .getAllByRole("option")
        .map((option) => option.textContent);
const ticks = (chart) => {
    const { tickFormatter, dataKey } = props(XAxis);
    return props(chart).data.map((row) => tickFormatter(row[dataKey]));
};

const monthlyData = [
    { month: "2025-02", category: "Tea", revenue: 30 },
    { month: "2024-01", category: "Coffee", revenue: 20 },
    { month: "2025-01", category: "Tea", revenue: 5 },
    { month: "2025-01", category: "Coffee", revenue: 0 },
    { month: "2025-01", category: "Tea", revenue: 10 }
];
const dailyData = [
    { date: "2025-02-01", category: "Tea", revenue: 30 },
    { date: "2024-01-03", category: "Coffee", revenue: 20 },
    { date: "2025-01-03", category: "Tea", revenue: 15 },
    { date: "2025-01-04", category: "Coffee", revenue: 0 }
];

describe("SalesByCategoryChart", () => {
    it("aggregates repeated totals, breaks ties alphabetically and ignores invalid amounts and categories", () => {
        const data = [
            { category: "Tea", revenue: 10 },
            { category: "Coffee", revenue: 20 },
            { category: "Tea", revenue: 10 },
            { category: "Juice", revenue: 5 },
            null,
            { revenue: 500 },
            { category: "Tea", revenue: Infinity },
            { category: "Milk", revenue: "9" }
        ];
        render(<SalesByCategoryChart data={data} />);
        expect(props(BarChart).data).toMatchObject([
            { category: "Coffee", revenue: 20, revenueLabel: "44.4%" },
            { category: "Tea", revenue: 20, revenueLabel: "44.4%" },
            { category: "Juice", revenue: 5, revenueLabel: "11.1%" }
        ]);
        expect(props(LabelList).dataKey).toBe("revenueLabel");
        expect(props(Tooltip).formatter(1234.567)).toEqual(["1,234.57", "Revenue"]);
        expect(screen.getByRole("button", { name: "Over time" }).disabled).toBe(true);
        expect(screen.getByLabelText("Category sales year").disabled).toBe(true);
    });

    it("uses compact amounts instead of shares for refunds and zero totals", () => {
        const data = [
            { category: "Very long category", revenue: 1250000 },
            { category: "Tea", revenue: 12.345 },
            { category: "Returns", revenue: -2000 }
        ];
        const { rerender } = render(<SalesByCategoryChart data={data} />);
        expect(props(BarChart).data.map((row) => row.revenueLabel)).toEqual([
            "1.3m",
            "12.35",
            "-2k"
        ]);
        expect(ticks(BarChart)).toEqual(["Very long cat…", "Tea", "Returns"]);
        const [min, max] = props(YAxis).domain;
        expect([min(-2000), min(10), max(-1), max(1250000)]).toEqual([-2000, 0, 0, 1250000]);
        rerender(<SalesByCategoryChart data={[{ category: "Tea", revenue: 0 }]} />);
        expect(props(BarChart).data[0].revenueLabel).toBe("0");
    });

    it("keeps the category gradient when rankings change and skips bars without drawable area", () => {
        render(<SalesByCategoryChart data={monthlyData} monthlyData={monthlyData} />);
        const coffee = props(BarChart).data.find((row) => row.category === "Coffee");
        change("Category sales year", "2024");
        const [first] = props(BarChart).data;
        expect(first.category).toBe("Coffee");
        expect(first.colorIndex).toBe(coffee.colorIndex);
        const shape = props(Bar).shape;
        const bar = { x: 0, y: 0, width: 20, height: 30, payload: first };
        const { container, rerender } = render(<svg>{shape(bar)}</svg>);
        const fill = container.querySelector("rect").getAttribute("fill");
        const gradient = document.getElementById(fill.slice(5, -1));
        expect(gradient.lastElementChild.getAttribute("stop-color")).toBe(coffee.color);
        for (const invalid of [
            { x: NaN },
            { y: Infinity },
            { width: 0 },
            { height: 0 },
            { height: NaN },
            { width: NaN }
        ]) {
            rerender(<svg>{shape({ ...bar, ...invalid })}</svg>);
            expect(container.querySelector("rect")).toBeNull();
        }
    });

    it("disables trend controls without usable arrays and restores totals on new input", () => {
        const { rerender } = render(
            <SalesByCategoryChart data={null} monthlyData={{}} dailyData="invalid" />
        );
        expect(screen.getByText(/No category sales data/)).toBeTruthy();
        expect(screen.getByLabelText("Category sales aggregation").disabled).toBe(true);
        expect(BarChart).not.toHaveBeenCalled();
        rerender(<SalesByCategoryChart data={monthlyData} />);
        expect(screen.queryByText(/No category sales data/)).toBeNull();
        expect(props(BarChart).data).toHaveLength(2);
    });

    it("shares the selected year and daily month between views and resets the month on year changes", () => {
        render(
            <SalesByCategoryChart
                data={monthlyData}
                monthlyData={[...monthlyData, {}]}
                dailyData={[...dailyData, {}]}
            />
        );
        change("Category sales year", "2025");
        expect(props(BarChart).data).toMatchObject([
            { category: "Tea", revenue: 45 },
            { category: "Coffee", revenue: 0 }
        ]);
        change("Category sales aggregation", "daily");
        expect(options("Category sales month")).toEqual(["All months", "January", "February"]);
        change("Category sales month", "01");
        expect(props(BarChart).data[0].revenue).toBe(15);
        click("Over time");
        expect(screen.getByText("Date")).toBeTruthy();
        expect(ticks(LineChart)).toEqual(["Jan 3", "Jan 4"]);
        change("Category sales year", "2024");
        expect(screen.getByLabelText("Category sales month").value).toBe("all");
        expect(options("Category sales month")).toEqual(["All months", "January"]);
        expect(props(LineChart).data).toEqual([{ period: "2024-01-03", Coffee: 20 }]);
        click("By total");
        expect(props(BarChart).data).toMatchObject([{ category: "Coffee", revenue: 20 }]);
        expect(screen.getByText("Product category")).toBeTruthy();
    });

    it("limits manual selection to five, handles an empty selection and restores the current year's top five", () => {
        const names = ["A", "B", "C", "D", "E", "F"];
        const data = names.flatMap((category, i) => [
            { category, month: "2024-01", revenue: i + 1 },
            { category, month: "2025-01", revenue: 2 * (6 - i) }
        ]);
        render(<SalesByCategoryChart monthlyData={data} />);
        click("Over time");
        fireEvent.click(screen.getByText("Categories (5/5)"));
        const box = (name) => screen.getByRole("checkbox", { name });
        const legend = () => screen.getByLabelText("Displayed product categories").textContent;
        expect(legend()).toBe("ABCDE");
        expect(box("F").disabled).toBe(true);
        fireEvent.click(box("A"));
        fireEvent.click(box("F"));
        expect(box("A").disabled).toBe(true);
        change("Category sales year", "2024");
        expect(legend()).toBe("BCDEF");
        for (const name of ["B", "C", "D", "E", "F"]) fireEvent.click(box(name));
        expect(screen.getByText(/No category sales data/)).toBeTruthy();
        click("Reset to Top 5");
        expect(legend()).toBe("FEDCB");
        expect(props(LineChart).data).toEqual([
            { period: "2024-01", F: 6, E: 5, D: 4, C: 3, B: 2 }
        ]);
    });
});

describe("CategoryRevenueTrend", () => {
    it("sorts periods, sums duplicates, distinguishes gaps from zero and excludes malformed rows", () => {
        render(
            <SalesByCategoryChart
                monthlyData={[
                    ...monthlyData,
                    { month: "2025-03", category: "Tea", revenue: NaN },
                    { month: "2025-04", category: 42, revenue: 1 },
                    { month: 42, category: "Tea", revenue: 4 }
                ]}
            />
        );
        click("Over time");
        expect(props(LineChart).data).toEqual([
            { period: "2024-01", Tea: null, Coffee: 20 },
            { period: "2025-01", Tea: 15, Coffee: 0 },
            { period: "2025-02", Tea: 30, Coffee: null }
        ]);
        expect(ticks(LineChart)).toEqual(["Jan 2024", "Jan 2025", "Feb 2025"]);
        expect(props(YAxis).domain[0](-20)).toBe(-20);
        change("Category sales year", "2025");
        expect(ticks(LineChart)).toEqual(["Jan", "Feb"]);
        expect(screen.getByText("Month")).toBeTruthy();
    });

    it("shows a full date in daily tooltips and only lists finite values including zero", () => {
        render(<SalesByCategoryChart monthlyData={monthlyData} dailyData={dailyData} />);
        click("Over time");
        change("Category sales aggregation", "daily");
        expect(ticks(LineChart)).toEqual([
            "Jan 3, 2024",
            "Jan 3, 2025",
            "Jan 4, 2025",
            "Feb 1, 2025"
        ]);
        change("Category sales year", "2025");
        const { content } = props(Tooltip);
        const payload = [
            { dataKey: "Tea", name: "Tea", value: 1234.567 },
            { dataKey: "Coffee", name: "Coffee", value: 0 },
            { dataKey: "Milk", name: "Milk", value: null }
        ];
        const tip = { active: true, label: "2025-01-03", payload };
        const { container } = render(content(tip));
        expect(container.textContent).toContain("Jan 3, 2025");
        expect(container.textContent).toContain("Tea1,234.57");
        expect(container.textContent).toContain("Coffee0");
        expect(container.textContent).not.toContain("Milk");
        expect(content({ ...tip, active: false })).toBeNull();
        expect(content({ ...tip, payload: [] })).toBeNull();
        expect(content({ ...tip, payload: [payload[2]] })).toBeNull();
    });

    it("shows an empty state for missing periods or categories without visible observations", () => {
        const { rerender } = render(<CategoryRevenueTrend />);
        expect(screen.getByText(/No category sales data/)).toBeTruthy();
        rerender(
            <CategoryRevenueTrend data={[null, {}, ...monthlyData]} categories={["Missing"]} />
        );
        expect(screen.getByText(/No category sales data/)).toBeTruthy();
        expect(LineChart).not.toHaveBeenCalled();
    });
});

describe("SalesDynamicsChart period filters", () => {
    const months = [
        { month: "2025-02", revenue: 100 },
        { month: "2024-12", revenue: 1234567.89 },
        { month: "2025-01", revenue: 1250 }
    ];
    const days = [
        { date: "2025-02-02", revenue: 100 },
        { date: "2025-01-09", revenue: 500 },
        { date: "2024-12-01", revenue: 1234567.89 },
        { date: "2025-01-01", revenue: 750 }
    ];

    it("orders observations and recomputes the peak and axis labels for each selected period", () => {
        render(<SalesDynamicsChart monthlySales={months} dailySales={days} />);
        expect(options("Period")).toEqual(["All years", "2024", "2025"]);
        expect(ticks(ComposedChart)).toEqual(["Dec 2024", "Jan 2025", "Feb 2025"]);
        expect(screen.getByText(/Highest monthly revenue: Dec 2024/).textContent).toContain(
            "1,234,567.89"
        );
        const { tickFormatter, domain } = props(YAxis);
        expect([1234567.89, -2000, 100].map(tickFormatter)).toEqual(["1.2M", "-2k", "100"]);
        expect(domain[0](100)).toBe(0);
        change("Period", "2025");
        expect(ticks(ComposedChart)).toEqual(["Jan", "Feb"]);
        expect(screen.getByText(/Highest monthly revenue: Jan 2025/).textContent).toContain(
            "1,250"
        );
        change("Group by", "daily");
        expect(options("Month")).toEqual(["All months", "January", "February"]);
        expect(ticks(ComposedChart)).toEqual(["Jan 1", "Jan 9", "Feb 2"]);
        expect(screen.getByText(/Highest daily revenue: Jan 1, 2025/).textContent).toContain("750");
        change("Month", "02");
        expect(props(ComposedChart).data).toEqual([days[0]]);
        expect(screen.getByText(/Highest daily revenue: Feb 2, 2025/).textContent).toContain("100");
        change("Period", "2024");
        expect(screen.getByLabelText("Month").value).toBe("all");
        expect(options("Month")).toEqual(["All months", "December"]);
        change("Period", "all");
        expect(ticks(ComposedChart)[0]).toBe("Dec 1, 2024");
        expect(months[0].month).toBe("2025-02");
        expect(days[0].date).toBe("2025-02-02");
    });

    it("resets the month across grouping changes and falls back when a year disappears", () => {
        const { rerender } = render(<SalesDynamicsChart monthlySales={months} dailySales={days} />);
        change("Period", "2025");
        change("Group by", "daily");
        change("Month", "01");
        change("Group by", "monthly");
        expect(screen.queryByLabelText("Month")).toBeNull();
        change("Group by", "daily");
        expect(screen.getByLabelText("Month").value).toBe("all");
        rerender(<SalesDynamicsChart dailySales={[days[2]]} />);
        expect(screen.getByLabelText("Period").value).toBe("all");
        expect(props(ComposedChart).data).toEqual([days[2]]);
    });

    it("distinguishes an empty period from a result lacking daily aggregation", () => {
        const { rerender } = render(<SalesDynamicsChart monthlySales={{}} dailySales={null} />);
        expect(screen.getByText(/No sales data available/)).toBeTruthy();
        rerender(<SalesDynamicsChart monthlySales={months} />);
        change("Group by", "daily");
        expect(screen.getByText(/Daily sales data is not available/)).toBeTruthy();
        change("Period", "2024");
        rerender(<SalesDynamicsChart monthlySales={months} dailySales={[days[0]]} />);
        expect(screen.getByText(/No sales data available/)).toBeTruthy();
        expect(screen.queryByText(/Highest daily/)).toBeNull();
    });

    it("ignores missing and nonfinite peaks and suppresses invalid or inactive tooltips", () => {
        const invalid = [{ month: "2025-01" }, { month: "2025-02", revenue: Infinity }];
        const { rerender } = render(<SalesDynamicsChart monthlySales={invalid} />);
        expect(screen.getByText("Revenue trends over time")).toBeTruthy();
        const { content } = props(Tooltip);
        expect(content({ active: true })).toBeNull();
        expect(content({ active: true, payload: [{ dataKey: "revenue", value: NaN }] })).toBeNull();
        expect(content({ active: false, payload: [{ dataKey: "revenue", value: 15 }] })).toBeNull();
        rerender(
            <SalesDynamicsChart monthlySales={[...invalid, { month: "2025-03", revenue: -5 }]} />
        );
        expect(screen.getByText(/Highest monthly revenue: Mar 2025/).textContent).toContain("-5");
    });
});
