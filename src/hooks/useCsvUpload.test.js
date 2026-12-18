// @vitest-environment jsdom

import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCsvUpload } from "./useCsvUpload.js";

// Mock functions used instead of the real Web Worker.
const workerMocks = vi.hoisted(() => ({
    runTask: vi.fn(),
    cancelAll: vi.fn()
}));

vi.mock("./useAnalysisWorker.js", () => ({
    useAnalysisWorker: () => workerMocks
}));

const columns = ["Order Date", "Sales", "Customer ID"];

const rows = [
    {
        "Order Date": "2026-01-01",
        Sales: "100.50",
        "Customer ID": "C001"
    },
    {
        "Order Date": "2026-01-02",
        Sales: "200.00",
        "Customer ID": "C002"
    }
];

const mapping = {
    date: "Order Date",
    amount: "Sales",
    customerId: "Customer ID"
};

const detection = {
    date: {
        status: "detected",
        suggestedFormat: "YMD_DASH"
    },
    amount: {
        status: "detected",
        suggestedFormat: "DOT"
    }
};

// Create a CSV file for upload tests.
function createCsvFile(name = "sales.csv", content = "date,amount\n2026-01-01,100") {
    return new File([content], name, { type: "text/csv" });
}

// Provide predictable Worker responses for the complete Wizard.
function mockSuccessfulWorker() {
    workerMocks.runTask.mockImplementation(async (type) => {
        switch (type) {
            case "PARSE_PREVIEW":
                return { result: { columns, rows } };

            case "PARSE_FULL":
                return { result: { columns, rows } };

            case "PROFILE_DATASET":
                return { result: { totalRows: rows.length } };

            case "DETECT_FORMATS":
                return { result: detection };

            case "VALIDATE_DATASET":
                return { result: { validRows: rows.length } };

            default:
                throw new Error(`Unexpected Worker task: ${type}`);
        }
    });
}

// Complete upload, full parsing and column mapping.
async function prepareWizardToStep3(result) {
    await act(async () => {
        await result.current.handleFileSelect(createCsvFile());
    });

    await act(async () => {
        await result.current.handleContinueFromUpload();
    });

    await act(async () => {
        await result.current.handleMappingConfirm(mapping);
    });
}

describe("useCsvUpload", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mockSuccessfulWorker();

        // Use a stable UUID when validation succeeds.
        vi.stubGlobal("crypto", {
            randomUUID: vi.fn(() => "test-session-uuid")
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe("Initial state and file selection", () => {
        it("starts with the expected initial state", () => {
            const { result } = renderHook(() => useCsvUpload());

            expect(result.current.currentStep).toBe(1);
            expect(result.current.file).toBeNull();
            expect(result.current.columns).toEqual([]);
            expect(result.current.preview).toEqual([]);
            expect(result.current.error).toBe("");
            expect(result.current.processingMode).toBe("client");
            expect(result.current.historySessionKey).toBeNull();
            expect(result.current.processing).toBe(false);
        });

        it("loads a CSV preview through the Worker", async () => {
            const { result } = renderHook(() => useCsvUpload());
            const file = createCsvFile();

            await act(async () => {
                await result.current.handleFileSelect(file);
            });

            expect(workerMocks.runTask).toHaveBeenCalledWith("PARSE_PREVIEW", { file });
            expect(result.current.file).toBe(file);
            expect(result.current.columns).toEqual(columns);
            expect(result.current.preview).toEqual(rows);
            expect(result.current.error).toBe("");
            expect(result.current.previewLoading).toBe(false);
        });

        it("rejects files that are not CSV", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await act(async () => {
                await result.current.handleFileSelect(createCsvFile("sales.txt"));
            });

            expect(result.current.error).toBe("Please select a CSV file.");
            expect(workerMocks.runTask).not.toHaveBeenCalled();
        });

        it("rejects an empty CSV file", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await act(async () => {
                await result.current.handleFileSelect(createCsvFile("empty.csv", ""));
            });

            expect(result.current.error).toBe("The selected file is empty.");
            expect(workerMocks.runTask).not.toHaveBeenCalled();
        });

        it("handles errors while loading the preview", async () => {
            workerMocks.runTask.mockRejectedValueOnce(new Error("CSV parsing failed"));

            const { result } = renderHook(() => useCsvUpload());

            await act(async () => {
                await result.current.handleFileSelect(createCsvFile());
            });

            expect(result.current.error).toBe("CSV parsing failed");
            expect(result.current.previewLoading).toBe(false);
            expect(result.current.file).toBeNull();
        });

        it("resets the previous upload when no file is selected", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await act(async () => {
                await result.current.handleFileSelect(createCsvFile());
            });

            await act(async () => {
                await result.current.handleFileSelect(null);
            });

            expect(result.current.file).toBeNull();
            expect(result.current.columns).toEqual([]);
            expect(result.current.preview).toEqual([]);
            expect(result.current.currentStep).toBe(1);
            expect(workerMocks.cancelAll).toHaveBeenCalled();
        });
    });

    describe("Full parsing and column mapping", () => {
        it("moves to step 2 after parsing the complete CSV", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await act(async () => {
                await result.current.handleFileSelect(createCsvFile());
            });

            await act(async () => {
                await result.current.handleContinueFromUpload();
            });

            expect(workerMocks.runTask).toHaveBeenCalledWith("PARSE_FULL", expect.any(Object));
            expect(result.current.currentStep).toBe(2);
            expect(result.current.fullRows).toEqual(rows);
            expect(result.current.processing).toBe(false);
        });

        it("does not parse the full file again when data already exists", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await act(async () => {
                await result.current.handleFileSelect(createCsvFile());
            });

            await act(async () => {
                await result.current.handleContinueFromUpload();
            });

            workerMocks.runTask.mockClear();

            await act(async () => {
                await result.current.handleContinueFromUpload();
            });

            expect(workerMocks.runTask).not.toHaveBeenCalled();
            expect(result.current.currentStep).toBe(2);
        });

        it("detects formats and moves to step 3", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await prepareWizardToStep3(result);

            expect(workerMocks.runTask).toHaveBeenCalledWith(
                "PROFILE_DATASET",
                expect.objectContaining({ mapping })
            );

            expect(workerMocks.runTask).toHaveBeenCalledWith(
                "DETECT_FORMATS",
                expect.objectContaining({ mapping })
            );

            expect(result.current.currentStep).toBe(3);
            expect(result.current.confirmedMapping).toEqual(mapping);
            expect(result.current.formats.date).toBe("YMD_DASH");
            expect(result.current.formats.amount).toBe("DOT");
        });

        it("does not preselect ambiguous formats", async () => {
            const { result } = renderHook(() => useCsvUpload());

            workerMocks.runTask.mockImplementation(async (type) => {
                if (type === "DETECT_FORMATS") {
                    return {
                        result: {
                            date: { status: "ambiguous" },
                            amount: { status: "ambiguous" }
                        }
                    };
                }

                if (type === "PARSE_PREVIEW" || type === "PARSE_FULL") {
                    return { result: { columns, rows } };
                }

                return { result: {} };
            });

            await prepareWizardToStep3(result);

            expect(result.current.formats.date).toBe("");
            expect(result.current.formats.amount).toBe("");
            expect(result.current.currentStep).toBe(3);
        });

        it("clears mapping-dependent state when mapping changes", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await prepareWizardToStep3(result);

            act(() => {
                result.current.handleMappingChange();
            });

            expect(result.current.confirmedMapping).toBeNull();
            expect(result.current.initialProfile).toBeNull();
            expect(result.current.formatDetection).toBeNull();
            expect(result.current.formats.date).toBe("");
            expect(result.current.validationResult).toBeNull();
            expect(workerMocks.cancelAll).toHaveBeenCalled();
        });
    });

    describe("Dataset validation", () => {
        it("validates the dataset and creates a history session key", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await prepareWizardToStep3(result);

            await act(async () => {
                await result.current.handleValidateDataset();
            });

            expect(workerMocks.runTask).toHaveBeenCalledWith(
                "VALIDATE_DATASET",
                expect.objectContaining({
                    rows,
                    columns,
                    mapping
                })
            );

            expect(result.current.currentStep).toBe(4);
            expect(result.current.validationResult).toEqual({
                validRows: rows.length
            });
            expect(result.current.historySessionKey).toBe("test-session-uuid");
        });

        it("does not validate when required formats are missing", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await prepareWizardToStep3(result);

            act(() => {
                result.current.handleFormatChange({
                    date: "",
                    amount: "",
                    twoDigitYearCentury: 2000
                });
            });

            workerMocks.runTask.mockClear();

            await act(async () => {
                await result.current.handleValidateDataset();
            });

            expect(workerMocks.runTask).not.toHaveBeenCalled();
            expect(result.current.currentStep).toBe(3);
        });

        it("clears validation when formats change", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await prepareWizardToStep3(result);

            await act(async () => {
                await result.current.handleValidateDataset();
            });

            act(() => {
                result.current.handleFormatChange({
                    date: "DMY_DOT",
                    amount: "DOT",
                    twoDigitYearCentury: 2000
                });
            });

            expect(result.current.validationResult).toBeNull();
            expect(result.current.historySessionKey).toBeNull();
        });
    });

    describe("Navigation and processing mode", () => {
        it("does not navigate back from the first step", () => {
            const { result } = renderHook(() => useCsvUpload());

            act(() => {
                result.current.handleBack();
            });

            expect(result.current.currentStep).toBe(1);
        });

        it("moves back one step when navigation is allowed", async () => {
            const { result } = renderHook(() => useCsvUpload());

            await prepareWizardToStep3(result);

            act(() => {
                result.current.handleBack();
            });

            expect(result.current.currentStep).toBe(2);
        });

        it("accepts valid modes and ignores unsupported modes", () => {
            const { result } = renderHook(() => useCsvUpload());

            const initialVersion = result.current.analysisVersion;

            act(() => {
                result.current.handleProcessingModeChange("server");
            });

            expect(result.current.processingMode).toBe("server");
            expect(result.current.analysisVersion).toBe(initialVersion + 1);

            act(() => {
                result.current.handleProcessingModeChange("invalid");
            });

            expect(result.current.processingMode).toBe("server");
            expect(result.current.analysisVersion).toBe(initialVersion + 1);

            act(() => {
                result.current.handleProcessingModeChange("server");
            });

            expect(result.current.analysisVersion).toBe(initialVersion + 1);
        });
    });
});
