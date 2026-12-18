// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ColumnMapping from "../src/components/ColumnMapping.jsx";

afterEach(cleanup);

function setup(columns, processing = false) {
    const props = { columns, onConfirm: vi.fn(), onMappingChange: vi.fn(), onBack: vi.fn() };
    const { rerender } = render(<ColumnMapping {...props} processing={processing} />);
    return { ...props, rerender };
}

const confirmButton = () => screen.getByRole("button", { name: "Confirm mapping" });

it("confirms all uniquely detected columns without reporting manual edits", () => {
    const { onConfirm, onMappingChange } = setup([
        "Amount",
        "Category",
        "Customer ID",
        "Date",
        "Order ID"
    ]);
    expect(screen.getByLabelText(/Transaction Date/).value).toBe("Date");
    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({
        date: "Date",
        amount: "Amount",
        customerId: "Customer ID",
        orderId: "Order ID",
        category: "Category"
    });
    expect(onMappingChange).not.toHaveBeenCalled();
});

it("requires a manual choice for ambiguous dates and blocks clearing the amount", () => {
    const { onConfirm, onMappingChange } = setup(["Date", "Transaction Date", "Amount"]);
    const date = screen.getByLabelText(/Transaction Date/);
    expect(date.value).toBe("");
    expect(confirmButton().disabled).toBe(true);
    fireEvent.change(date, { target: { value: "Transaction Date" } });
    expect(confirmButton().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText(/Sales Amount/), { target: { value: "" } });
    expect(confirmButton().disabled).toBe(true);
    fireEvent.click(confirmButton());
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onMappingChange).toHaveBeenCalledTimes(2);
});

it("blocks duplicate assignments until the optional field is corrected", () => {
    const { onConfirm } = setup(["Date", "Amount", "Buyer"]);
    const customer = screen.getByLabelText(/Customer ID/);
    fireEvent.change(customer, { target: { value: "Amount" } });
    expect(screen.getByRole("alert").textContent).toMatch(/only be assigned to one field/);
    expect(confirmButton().disabled).toBe(true);
    fireEvent.click(confirmButton());
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.change(customer, { target: { value: "Buyer" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith({
        date: "Date",
        amount: "Amount",
        customerId: "Buyer",
        orderId: "",
        category: ""
    });
});

it("locks mapping and navigation during processing and restores Back afterwards", () => {
    const { rerender, ...props } = setup(["Date", "Amount"], true);
    for (const field of screen.getAllByRole("combobox")) expect(field.disabled).toBe(true);
    const busy = screen.getByRole("button", { name: "Processing..." });
    const back = screen.getByRole("button", { name: "Back" });
    expect(busy.disabled).toBe(true);
    expect(back.disabled).toBe(true);
    fireEvent.click(busy);
    fireEvent.click(back);
    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(props.onBack).not.toHaveBeenCalled();

    rerender(<ColumnMapping {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
});
