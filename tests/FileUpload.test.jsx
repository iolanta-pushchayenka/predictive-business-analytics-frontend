// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import FileUpload from "../src/components/upload/FileUpload.jsx";

afterEach(cleanup);

const megabyte = 1024 * 1024;
const csv = new File(["amount\n10"], "sales.CSV");

function setup(options = {}) {
    const onFileSelect = vi.fn();
    const { rerender } = render(<FileUpload onFileSelect={onFileSelect} {...options} />);
    const input = screen.getByLabelText("Choose CSV file");
    const zone = input.closest(".upload-dropzone");
    const choose = (...files) => fireEvent.change(input, { target: { files } });
    const drop = (...files) => fireEvent.drop(zone, { dataTransfer: { files } });
    return { input, zone, choose, drop, onFileSelect, rerender };
}

it("accepts uppercase CSV at the size limit and displays the file confirmed by the parent", () => {
    const { choose, onFileSelect, rerender } = setup({ maxFileSize: megabyte });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText(/Maximum file size 1 MB/)).toBeTruthy();
    const file = new File([new Uint8Array(megabyte)], "report.CSV");
    choose(file);
    expect(onFileSelect).toHaveBeenCalledExactlyOnceWith(file);
    rerender(<FileUpload selectedFile={file} onFileSelect={onFileSelect} maxFileSize={megabyte} />);
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("report.CSV");
    expect(status.textContent).toContain("1.00 MB");
});

it("rejects a disguised extension even with CSV MIME type and clears the local error on retry", () => {
    const { choose, onFileSelect } = setup();
    expect(screen.queryByText(/Maximum file size/)).toBeNull();
    choose(new File(["x"], "sales.csv.txt", { type: "text/csv" }));
    expect(onFileSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Please select a CSV file.");
    choose(csv);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onFileSelect).toHaveBeenCalledExactlyOnceWith(csv);
});

it("prioritizes the local size error over a previous parent error for oversized drops", () => {
    const { drop, onFileSelect } = setup({ maxFileSize: megabyte, error: "Cannot read file" });
    expect(screen.getByRole("alert").textContent).toBe("Cannot read file");
    drop(new File([new Uint8Array(megabyte + 1)], "large.csv"));
    expect(screen.getByRole("alert").textContent).toMatch(/exceeds the maximum allowed size/);
    expect(onFileSelect).not.toHaveBeenCalled();
});

it("clears drag feedback on leave and drop and forwards only the first file", () => {
    const { zone, drop, onFileSelect } = setup();
    const active = () => zone.classList.contains("upload-dropzone--active");
    fireEvent.dragOver(zone);
    expect(active()).toBe(true);
    fireEvent.dragLeave(zone);
    expect(active()).toBe(false);
    fireEvent.dragOver(zone);
    drop(csv, new File(["x"], "second.csv"));
    expect(active()).toBe(false);
    expect(onFileSelect).toHaveBeenCalledTimes(1);
    expect(onFileSelect.mock.calls[0][0]).toBe(csv);
});

it("ignores an empty drop and a cancelled selection", () => {
    const { choose, drop, onFileSelect } = setup();
    choose();
    drop();
    expect(onFileSelect).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
});

it("disables the picker and ignores dropped files during loading", () => {
    const { zone, input, drop, onFileSelect } = setup({ loading: true });
    expect(input.disabled).toBe(true);
    fireEvent.dragOver(zone);
    drop(csv);
    expect(onFileSelect).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
});
