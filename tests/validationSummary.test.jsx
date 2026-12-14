import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import PaginatedRecordList from "../src/components/upload/PaginatedRecordList.jsx";
import ValidationSummary from "../src/components/upload/ValidationSummary.jsx";

const available = {
    status: "available",
    reason: null,
    eligibleCount: 2,
    excludedCount: 1,
    excludedRecords: [
        {
            recordNumber: 3,
            reasons: ["INVALID_AMOUNT"]
        }
    ]
};

const customerUnavailable = {
    status: "unavailable",
    reason: "unmapped_required_fields",
    unmappedFields: ["customerId"],
    eligibleCount: 0,
    excludedCount: 3,
    excludedRecords: []
};

const forecastingUnavailable = {
    status: "unavailable",
    reason: "forecast_preparation_failed",
    eligibleCount: 2,
    excludedCount: 1
};

const segmentationUnavailable = {
    status: "unavailable",
    reason: "unmapped_required_fields",
    unmappedFields: ["customerId", "orderId"],
    eligibleCount: 0,
    excludedCount: 3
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
        {
            code: "INVALID_AMOUNT",
            severity: "error",
            field: "amount",
            recordNumber: 3
        },
        {
            code: "REPEATED_ORDER_ID",
            severity: "warning",
            field: "orderId",
            recordNumber: 1
        },
        {
            code: "POSSIBLE_DUPLICATE",
            severity: "warning",
            field: null,
            recordNumber: 2
        }
    ],

    outlierAnalysis: {
        status: "unavailable",
        reason: "insufficient_sample",
        eligibleCount: 2
    },

    analysisEligibility: {
        overallNetSales: available,
        dailySalesTrends: available,
        salesByCategory: available,
        customerLinkedSales: customerUnavailable,
        customerSalesByDate: customerUnavailable,
        salesForecasting: forecastingUnavailable,
        customerSegmentation: segmentationUnavailable
    },

    integrity: {
        status: "passed",
        violations: []
    }
};

// Render the current validation report without browser interactions.
function renderReport(validationResult) {
    return renderToStaticMarkup(<ValidationSummary validationResult={validationResult} />);
}

describe("ValidationSummary", () => {
    it("renders validation statistics without the progress bar", () => {
        const html = renderReport(result);

        for (const text of [
            "Data Validation Results",
            "Total rows",
            "Valid sales rows",
            "Invalid dates",
            "Invalid amounts",
            "Negative amounts",
            "Missing customer IDs"
        ]) {
            expect(html).toContain(text);
        }

        // Verify that the validation statistics contain actual values.
        expect(html).toContain("<strong>3</strong>");
        expect(html).toContain("<strong>2</strong>");

        // The redesigned report no longer displays percentage progress.
        expect(html).not.toContain('role="progressbar"');
        expect(html).not.toContain("66.7%");
        expect(html).not.toContain("validation-summary__progress");
    });

    it("renders all five EDA operations", () => {
        const html = renderReport(result);

        const edaNames = [
            "Sales Overview",
            "Sales Trends",
            "Sales by Category",
            "Sales by Customer",
            "Customer Sales Over Time"
        ];

        for (const name of edaNames) {
            expect(html).toContain(name);
        }

        expect(html).toContain("Exploratory Data Analysis");

        // Three EDA operations are available, while two require Customer ID.
        expect(html).toContain("Available analyses");
        expect(html).toContain("Unavailable analyses");
        expect(html).toContain("2 eligible records");
        expect(html).toContain("Required columns not mapped: Customer ID");
    });

    it("renders forecasting and segmentation eligibility", () => {
        const html = renderReport(result);

        // Both ML operations must be displayed even when unavailable.
        expect(html).toContain("Unavailable analyses");
        expect(html).toContain("Sales Forecasting");
        expect(html).toContain("Customer Segmentation");

        // Forecasting is unavailable because data preparation failed.
        expect(html).toContain("The data could not be prepared for forecasting");

        // Segmentation is unavailable because customer and order IDs are missing.
        expect(html).toContain("Required columns not mapped: Customer ID, Order ID");

        expect(html).toContain("3 of 7 available");
    });

    it("displays available ML operations with their actual data counts", () => {
        const validationResult = {
            ...result,
            analysisEligibility: {
                ...result.analysisEligibility,

                salesForecasting: {
                    status: "available",
                    reason: null,
                    eligibleCount: 47,
                    excludedCount: 0,
                    dailyObservations: 47,
                    trainDays: 32,
                    validationDays: 7,
                    testDays: 8
                },

                customerSegmentation: {
                    status: "available",
                    reason: null,
                    eligibleCount: 47,
                    excludedCount: 0,
                    customerCount: 12,
                    distinctFeatureCount: 10
                }
            }
        };

        const html = renderReport(validationResult);

        expect(html).toContain("5 of 7 available");

        expect(html).toContain("47 daily observations");
        expect(html).toContain("12 eligible customers");

        expect(html).toContain("Sales Forecasting");
        expect(html).toContain("Customer Segmentation");
    });

    it("shows not checked when ML eligibility is missing", () => {
        const validationResult = {
            ...result,
            analysisEligibility: {
                overallNetSales: available,
                dailySalesTrends: available,
                salesByCategory: available,
                customerLinkedSales: customerUnavailable,
                customerSalesByDate: customerUnavailable
            }
        };

        const html = renderReport(validationResult);

        expect(html).toContain("Sales Forecasting");
        expect(html).toContain("Customer Segmentation");

        expect(html).toContain("Not checked");
        expect(html).toContain("Availability has not been checked");

        expect(html).toContain("3 of 7 available");
    });

    it("groups quality issues into collapsible sections", () => {
        const html = renderReport(result);

        expect(html).toContain("Data quality warnings");

        expect(html).toContain("1 — Invalid amounts");
        expect(html).toContain("1 — Repeated order IDs");
        expect(html).toContain("1 — Possible duplicate records");

        // Each issue has expandable details.
        expect(html.match(/<details>/g)).toHaveLength(3);
        expect(html.match(/<summary/g)).toHaveLength(3);

        expect(html).toContain("Example CSV data row numbers: 3");

        expect(html).toContain("Example CSV data row numbers: 1");

        expect(html).toContain("Example CSV data row numbers: 2");

        // Old severity badges are no longer rendered.
        expect(html).not.toContain('class="validation-summary__severity"');
    });

    it("groups repeated issues without double-counting records", () => {
        const validationResult = {
            ...result,
            issues: [
                {
                    code: "INVALID_AMOUNT",
                    field: "amount",
                    recordNumber: 2,
                    severity: "error"
                },
                {
                    code: "INVALID_AMOUNT",
                    field: "amount",
                    recordNumber: 2,
                    severity: "error"
                },
                {
                    code: "INVALID_AMOUNT",
                    field: "amount",
                    recordNumber: 3,
                    severity: "error"
                }
            ]
        };

        const html = renderReport(validationResult);

        expect(html).toContain("2 — Invalid amounts");
        expect(html).toContain("Example CSV data row numbers: 2, 3");

        expect(html.match(/<details>/g)).toHaveLength(1);
    });

    it("renders IQR diagnostics inside the outlier warning", () => {
        const validationResult = {
            ...result,

            issues: [
                {
                    code: "HIGH_VALUE_OUTLIER",
                    severity: "warning",
                    field: "amount",
                    recordNumber: 2
                }
            ],

            outlierAnalysis: {
                status: "available",
                reason: null,
                eligibleCount: 20,
                q1: "10.25",
                q3: "30.75",
                iqr: "20.50",
                upperThreshold: "61.50"
            }
        };

        const html = renderReport(validationResult);

        expect(html).toContain("1 — High-value outliers");

        expect(html).toContain("Outlier detection (IQR method)");

        expect(html).toContain("10.25");
        expect(html).toContain("30.75");
        expect(html).toContain("20.50");
        expect(html).toContain("61.50");

        expect(html).toContain("No records are removed automatically.");

        expect(html).toContain("Example CSV data row numbers: 2");

        expect(html).toContain("<details>");
    });

    it("does not display IQR diagnostics without an outlier warning", () => {
        const validationResult = {
            ...result,
            issues: [],

            outlierAnalysis: {
                status: "available",
                reason: null,
                eligibleCount: 20,
                q1: "10.25",
                q3: "30.75",
                iqr: "20.50",
                upperThreshold: "61.50"
            }
        };

        const html = renderReport(validationResult);

        expect(html).toContain("No data quality issues were detected.");

        expect(html).not.toContain("Outlier detection (IQR method)");
    });

    it("displays dataset integrity status", () => {
        const passedHtml = renderReport(result);

        expect(passedHtml).toContain("Data integrity: passed");

        const failedHtml = renderReport({
            ...result,

            integrity: {
                status: "failed",
                violations: [
                    {
                        code: "ROW_COUNT_MISMATCH",
                        recordNumber: null,
                        field: "totalRows"
                    }
                ]
            }
        });

        expect(failedHtml).toContain("Data integrity: failed");
    });

    it("shows a fallback message when validation results are missing", () => {
        const html = renderReport(null);

        expect(html).toContain("Validation results are not available.");

        expect(html).toContain('role="status"');
    });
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

    it("separates unavailable analyses from available ones", () => {
        const html = renderReport(result);

        expect(html).toContain("Available analyses");
        expect(html).toContain("Unavailable analyses");
        expect(html).toContain("3 of 7 available");

        // Available operations must be displayed before unavailable ones.
        const availableIndex = html.indexOf(">Available analyses</h3>");
        const unavailableIndex = html.indexOf(">Unavailable analyses</h3>");

        expect(availableIndex).toBeGreaterThanOrEqual(0);
        expect(unavailableIndex).toBeGreaterThan(availableIndex);
    });

    it("hides unavailable section when all analyses are available", () => {
        const allAvailable = Object.fromEntries(
            Object.keys(result.analysisEligibility).map((key) => [key, available])
        );

        const html = renderReport({
            ...result,
            analysisEligibility: allAvailable
        });

        expect(html).toContain("7 of 7 available");
        expect(html).not.toContain("Unavailable analyses");
        expect(html).not.toContain("<h3>Not checked</h3>");
    });
});
