import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PaginatedRecordList from "../src/components/upload/PaginatedRecordList.jsx";
import ValidationSummary from "../src/components/upload/ValidationSummary.jsx";
import { getAnalysisReadiness } from "../src/components/upload/validationReportPresentation.js";

const available = {
    status: "available",
    reason: null,
    eligibleCount: 2,
    excludedCount: 1,
    excludedRecords: [{ recordNumber: 3, reasons: ["INVALID_AMOUNT"] }]
};

const customerUnavailable = {
    status: "unavailable",
    reason: "unmapped_required_fields",
    unmappedFields: ["customerId"],
    eligibleCount: 0,
    excludedCount: 3,
    excludedRecords: []
};

const result = {
    report: {
        totalRows: 3,
        validDateRows: 3,
        validAmountRows: 2,
        validSalesRows: 2,
        missingDates: 0,
        invalidDates: 0,
        missingAmounts: 0,
        invalidAmounts: 1,
        negativeAmounts: 0,
        zeroAmounts: 1,
        missingCustomerIds: 0,
        highValueOutlierCount: 0
    },
    issues: [
        { code: "INVALID_AMOUNT", severity: "error", field: "amount", recordNumber: 3 },
        { code: "REPEATED_ORDER_ID", severity: "warning", field: "orderId", recordNumber: 1 },
        { code: "POSSIBLE_DUPLICATE", severity: "warning", field: null, recordNumber: 2 }
    ],
    outlierAnalysis: { status: "unavailable", reason: "insufficient_sample", eligibleCount: 2 },
    analysisEligibility: {
        overallNetSales: available,
        dailySalesTrends: available,
        salesByCategory: available,
        customerLinkedSales: customerUnavailable,
        customerSalesByDate: customerUnavailable
    },
    integrity: { status: "passed", violations: [] }
};

function renderReport(validationResult, busy = false) {
    return renderToStaticMarkup(
        <ValidationSummary
            validationResult={validationResult}
            initialProfile={{ totalColumns: 5, unmappedColumnCount: 1 }}
            confirmedMapping={{ date: "day", amount: "total", category: "group" }}
            readiness={getAnalysisReadiness({ currentStep: 4, validationResult, busy })}
            busy={busy}
        />
    );
}

describe("ValidationSummary", () => {
    it("renders current validation statistics and analysis availability", () => {
        const html = renderReport(result);

        for (const text of [
            "Data Validation Results",
            "Total rows",
            "Valid sales rows",
            "Invalid dates",
            "Invalid amounts",
            "Negative amounts",
            "Missing customer IDs",
            "Sales data usability",
            "66.7%",
            "Sales analysis",
            "Sales trends",
            "Sales by category",
            "Customer analysis",
            "Customer sales by date",
            "Required columns not mapped: Customer ID",
            "Available",
            "Unavailable",
            "Data integrity: passed"
        ]) {
            expect(html).toContain(text);
        }

        expect(html).toContain("2 of 3 records are eligible for sales analysis.");
        expect(html).toContain('role="progressbar"');
    });

    it("groups issues and displays their severity and record numbers", () => {
        const html = renderReport(result);

        expect(html).toContain("Data quality warnings");
        expect(html).toContain("1 — Invalid amounts");
        expect(html).toContain("1 — Repeated order IDs");
        expect(html).toContain("1 — Possible duplicate records");

        expect(html).toContain("Example records: 3");
        expect(html).toContain("Example records: 1");
        expect(html).toContain("Example records: 2");

        expect(html).toContain("error");
        expect(html).toContain("warning");
    });

    it("displays integrity status and available outlier statistics", () => {
        const html = renderReport({
            ...result,
            issues: [],
            integrity: {
                status: "failed",
                violations: [
                    {
                        code: "ROW_COUNT_MISMATCH",
                        recordNumber: null,
                        field: "totalRows"
                    }
                ]
            },
            outlierAnalysis: {
                status: "available",
                eligibleCount: 20,
                q1: "10.25",
                q3: "30.75",
                iqr: "20.50"
            }
        });

        expect(html).toContain("Data integrity: failed");
        expect(html).toContain("Outlier analysis");
        expect(html).toContain("10.25");
        expect(html).toContain("30.75");
        expect(html).toContain("20.50");
        expect(html).toContain("No data quality issues were detected.");
    });

    it("shows a fallback message when validation results are missing", () => {
        const html = renderReport(null);

        expect(html).toContain("Validation results are not available.");
        expect(html).toContain('role="status"');
    });

    describe("PaginatedRecordList", () => {
        it("renders only the first 50 entries with accessible paging controls", () => {
            const html = renderToStaticMarkup(
                <PaginatedRecordList
                    items={Array.from({ length: 120 }, (_, index) => index + 1)}
                    label="Excluded records"
                    getKey={(recordNumber) => recordNumber}
                    renderItem={(recordNumber) => `Record #${recordNumber}`}
                />
            );

            expect(html.match(/<li>/g)).toHaveLength(50);
            expect(html).toContain("Record #50</li>");
            expect(html).not.toContain("Record #51</li>");
            expect(html).toContain('aria-label="Excluded records pagination"');
            expect(html).toMatch(/<button[^>]*disabled[^>]*>Previous/);
            expect(html).toContain(">Next</button>");
        });
    });
});
