/* @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import SegmentationScatterPlot from "../src/components/analytics/SegmentationScatterPlot.jsx";

const customers = [
    { customerId: "C-01", cluster: 2, frequency: 7, monetary: 1234.567, recency: 18 },
    { customerId: "C-02", cluster: 0, frequency: 2, monetary: 200, recency: 40 }
];

afterEach(cleanup);

it("shows the original customer metrics in a custom tooltip on mouse hover", async () => {
    const { container } = render(<SegmentationScatterPlot customers={customers} />);
    const marker = screen.getByRole("button", { name: "Customer ID: C-01" });

    expect(container.querySelector("circle title")).toBeNull();
    fireEvent.pointerOver(marker, { pointerType: "mouse" });

    const tooltip = await screen.findByRole("tooltip");
    const content = within(tooltip);
    for (const text of [
        "Customer ID",
        "C-01",
        "Segment",
        "3",
        "Purchase frequency",
        "7",
        "Total spending",
        "1,234.57",
        "Recency (days)",
        "18"
    ]) {
        expect(content.getByText(text)).toBeTruthy();
    }

    fireEvent.pointerOut(marker, { pointerType: "mouse" });
    expect(screen.queryByRole("tooltip")).toBeNull();
});

it("opens from keyboard focus and dismisses on Escape", async () => {
    render(<SegmentationScatterPlot customers={customers} />);
    const marker = screen.getByRole("button", { name: "Customer ID: C-01" });

    act(() => marker.focus());
    const tooltip = await screen.findByRole("tooltip");
    expect(marker.getAttribute("aria-describedby")).toBe(tooltip.id);

    fireEvent.keyDown(marker, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(document.activeElement).toBe(marker);
});

it("opens the tapped point, switches to another point and dismisses on an outside press", async () => {
    render(<SegmentationScatterPlot customers={customers} />);
    const [first, second] = screen.getAllByRole("button");

    fireEvent.pointerOver(first, { pointerType: "touch" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(first);
    expect(within(await screen.findByRole("tooltip")).getByText("C-01")).toBeTruthy();

    fireEvent.pointerDown(second, { pointerType: "touch" });
    fireEvent.click(second);
    expect(within(await screen.findByRole("tooltip")).getByText("C-02")).toBeTruthy();

    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    expect(screen.queryByRole("tooltip")).toBeNull();
});
