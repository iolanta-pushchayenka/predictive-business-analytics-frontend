/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AnalysisTabs from "../src/components/analytics/AnalysisTabs.jsx";
import SegmentationResultsView from "../src/components/analytics/SegmentationResultsView.jsx";

afterEach(cleanup);

it("keeps all tabs by default and filters by existing IDs in dashboard order", () => {
    const onChange = vi.fn();
    const tabs = (availableTabs) => (
        <AnalysisTabs activeTab="forecasts" onChange={onChange} availableTabs={availableTabs} />
    );
    const { rerender } = render(tabs());
    expect(screen.getAllByRole("button")).toHaveLength(3);
    rerender(tabs(["segmentation", "forecasts"]));
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
        "Sales Forecasts",
        "Customer Segmentation"
    ]);
    expect(buttons[0].getAttribute("aria-current")).toBe("page");
    fireEvent.click(buttons[1]);
    expect(onChange).toHaveBeenCalledWith("segmentation");
    rerender(tabs([]));
    expect(screen.queryByRole("navigation")).toBeNull();
});

const segmentation = {
    settings: { mode: "manual", k: 2 },
    customers: [{ customerId: "A", cluster: 0, frequency: 3, monetary: 100, recency: 5 }],
    profiles: [{ cluster: 0, label: "Regulars", description: "Frequent buyers" }]
};

it("keeps mode, K and retry actions available by default", () => {
    const props = { onModeChange: vi.fn(), onKChange: vi.fn(), retry: vi.fn() };
    render(
        <SegmentationResultsView
            {...props}
            mode="manual"
            segmentation={segmentation}
            error="Failed"
        />
    );
    fireEvent.change(screen.getByLabelText("Number of clusters (K)"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Number of segments"), { target: { value: "auto" } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(props.onKChange).toHaveBeenCalledWith(4);
    expect(props.onModeChange).toHaveBeenCalledWith("auto");
    expect(props.retry).toHaveBeenCalledTimes(1);
});

it("keeps KPIs, profiles and tooltips in read-only mode without computation actions", async () => {
    const props = { readOnly: true, mode: "manual", retry: vi.fn(), error: "Failed" };
    const { rerender } = render(<SegmentationResultsView {...props} segmentation={segmentation} />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText("Try again")).toBeNull();
    expect(screen.getByText("Customers Analyzed")).toBeTruthy();
    expect(screen.getByText("Frequent buyers")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Customer ID: A" }));
    expect((await screen.findByRole("tooltip")).textContent).toContain("100");
    rerender(<SegmentationResultsView {...props} />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText("Try again")).toBeNull();
});
