// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AMOUNT_FORMATS, DATE_FORMATS } from "analytics-core";
import { afterEach, expect, it, vi } from "vitest";
import DataFormatSettings from "../src/components/DataFormatSettings.jsx";

afterEach(cleanup);

const formats = {
    date: DATE_FORMATS.YMD_DASH,
    amount: AMOUNT_FORMATS.US,
    twoDigitYearCentury: 2000
};

it.each([
    [/Date format/, "date", DATE_FORMATS.DMY_DOT],
    [/Amount format/, "amount", AMOUNT_FORMATS.EU_SPACE],
    [/Century/, "twoDigitYearCentury", 1900]
])("updates %s while preserving other settings and their types", (label, field, value) => {
    const onChange = vi.fn();
    render(<DataFormatSettings formats={formats} onChange={onChange} />);
    expect(screen.queryByRole("list")).toBeNull();
    fireEvent.change(screen.getByLabelText(label), { target: { value: String(value) } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...formats, [field]: value });
});

it("leaves ambiguous dates required and shows only the first two matches alongside the suggested amount", () => {
    const detection = {
        date: {
            status: "ambiguous",
            candidates: [
                { format: DATE_FORMATS.DMY_SLASH, coverage: 0.9876 },
                { format: DATE_FORMATS.MDY_SLASH, coverage: 0.95 },
                { format: DATE_FORMATS.YMD_DASH, coverage: 0.1 }
            ]
        },
        amount: { status: "detected", candidates: [{ format: AMOUNT_FORMATS.US, coverage: 1 }] }
    };
    render(
        <DataFormatSettings
            formats={{ ...formats, date: "" }}
            detection={detection}
            onChange={vi.fn()}
        />
    );
    expect(screen.getByLabelText(/Date format/).validity.valueMissing).toBe(true);
    expect(screen.getByLabelText(/Amount format/).value).toBe(AMOUNT_FORMATS.US);
    const [dates, amounts] = screen.getAllByRole("list");
    const matches = within(dates).getAllByRole("listitem");
    expect(matches).toHaveLength(2);
    expect(within(matches[0]).getByText("DD/MM/YYYY or DD/MM/YY")).toBeTruthy();
    expect(within(matches[0]).getByText("98.8% recognized")).toBeTruthy();
    expect(within(matches[1]).getByText("MM/DD/YYYY or MM/DD/YY")).toBeTruthy();
    expect(within(matches[1]).getByText("95.0% recognized")).toBeTruthy();
    expect(within(amounts).getByText("1,234.56")).toBeTruthy();
    expect(within(amounts).getByText("100.0% recognized")).toBeTruthy();
    expect(screen.getByText("Confirmation required")).toBeTruthy();
    expect(screen.getByText("Suggested automatically")).toBeTruthy();
});

it.each([
    ["mixed_or_invalid", /mixed or invalid data/],
    ["unrecognized", /select it manually/],
    ["unavailable", /column is not mapped/]
])("explains %s without inventing candidates", (status, message) => {
    render(
        <DataFormatSettings
            formats={{ ...formats, amount: "" }}
            detection={{ amount: { status } }}
            onChange={vi.fn()}
        />
    );
    expect(screen.getByText("Manual review required")).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByLabelText(/Amount format/).validity.valueMissing).toBe(true);
});

it("keeps unfamiliar format codes readable and locks all fields when disabled", () => {
    const detection = {
        date: { status: "unknown", candidates: [{ format: "custom", coverage: 0.5 }] }
    };
    render(
        <DataFormatSettings formats={formats} detection={detection} disabled onChange={vi.fn()} />
    );
    expect(screen.getByText("Please review the format.")).toBeTruthy();
    expect(screen.getByRole("listitem").textContent).toContain("custom");
    for (const field of screen.getAllByRole("combobox")) expect(field.disabled).toBe(true);
});
