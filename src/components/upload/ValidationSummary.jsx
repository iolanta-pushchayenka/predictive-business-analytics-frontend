import { useMemo } from "react";
import "./ValidationSummary.css";

const ANALYSIS_LABELS = {
    overallNetSales: "Sales analysis",
    dailySalesTrends: "Sales trends",
    salesByCategory: "Sales by category",
    customerLinkedSales: "Customer analysis",
    customerSalesByDate: "Customer sales by date"
};

const FIELD_LABELS = {
    date: "Date",
    amount: "Amount",
    customerId: "Customer ID",
    orderId: "Order ID",
    category: "Category"
};

const ISSUE_MESSAGES = {
    MISSING_DATE: "Missing dates",
    INVALID_DATE: "Invalid dates",
    MISSING_AMOUNT: "Missing amounts",
    INVALID_AMOUNT: "Invalid amounts",
    NEGATIVE_AMOUNT: "Negative amounts",
    MISSING_OPTIONAL_VALUE: "Missing optional values",
    POSSIBLE_DUPLICATE: "Possible duplicate records",
    REPEATED_ORDER_ID: "Repeated order IDs",
    HIGH_VALUE_OUTLIER: "High-value outliers"
};

const ISSUE_DESCRIPTIONS = {
    MISSING_DATE: "Some records have no date and may be excluded from date-based analysis.",
    INVALID_DATE: "Some dates could not be interpreted. Check the selected date format.",
    MISSING_AMOUNT:
        "Some records have no sales amount and cannot contribute to sales calculations.",
    INVALID_AMOUNT:
        "Some sales amounts could not be interpreted. Check the selected amount format.",
    NEGATIVE_AMOUNT: "Negative amounts are preserved and may represent returns or adjustments.",
    MISSING_OPTIONAL_VALUE:
        "Missing values may reduce the records available for analyses that use this field.",
    POSSIBLE_DUPLICATE: "Some records appear identical. They have not been removed automatically.",
    REPEATED_ORDER_ID:
        "Some order IDs appear more than once. This may be valid for multi-item orders.",
    HIGH_VALUE_OUTLIER: "Some amounts are unusually high. Review them before interpreting results."
};

// Group row-level issues without losing affected record numbers.
function groupIssues(issues) {
    const groups = new Map();

    for (const issue of issues) {
        if (!issue || typeof issue !== "object") continue;

        const code = issue.code ?? "UNKNOWN";
        const field = issue.field ?? null;
        const key = `${code}:${field ?? ""}`;

        if (!groups.has(key)) {
            groups.set(key, {
                code,
                field,
                severity: issue.severity,
                recordNumbers: new Set()
            });
        }

        if (Number.isInteger(issue.recordNumber)) {
            groups.get(key).recordNumbers.add(issue.recordNumber);
        }
    }

    return [...groups.values()].map((group) => ({
        ...group,
        count: group.recordNumbers.size,
        examples: [...group.recordNumbers].slice(0, 5)
    }));
}

// Explain why an analysis is unavailable.
function getAvailabilityReason(details) {
    if (details.status === "available") {
        return `${details.eligibleCount} eligible records`;
    }

    if (details.unmappedFields?.length) {
        const fields = details.unmappedFields.map((field) => FIELD_LABELS[field] ?? field);

        return `Required columns not mapped: ${fields.join(", ")}`;
    }

    if (details.reason === "insufficient_data") {
        return "Not enough eligible records";
    }

    return details.reason ? details.reason.replaceAll("_", " ") : "Analysis unavailable";
}

// Display grouped data quality results and analysis eligibility.
export default function ValidationSummary({ validationResult }) {
    const {
        report,
        issues = [],
        analysisEligibility = {},
        outlierAnalysis,
        integrity
    } = validationResult ?? {};

    const groupedIssues = useMemo(() => groupIssues(Array.isArray(issues) ? issues : []), [issues]);

    if (!report) {
        return <p role="status">Validation results are not available.</p>;
    }

    const totalRows = report.totalRows ?? 0;
    const validSalesRows = report.validSalesRows ?? 0;

    const usablePercentage = totalRows > 0 ? (validSalesRows / totalRows) * 100 : 0;

    const statistics = [
        { label: "Total rows", value: totalRows },
        { label: "Valid sales rows", value: validSalesRows },
        { label: "Invalid dates", value: report.invalidDates },
        { label: "Invalid amounts", value: report.invalidAmounts },
        { label: "Negative amounts", value: report.negativeAmounts },
        { label: "Missing customer IDs", value: report.missingCustomerIds }
    ];

    return (
        <section className="validation-summary" aria-labelledby="validation-title">
            <header className="validation-summary__header">
                <h2 id="validation-title">Data Validation Results</h2>
                <p>Review your dataset quality before starting the analysis.</p>
            </header>

            <div className="validation-summary__stats">
                {statistics.map(({ label, value }) => (
                    <div className="validation-summary__stat" key={label}>
                        <span>{label}</span>
                        <strong>{(value ?? 0).toLocaleString("en-US")}</strong>
                    </div>
                ))}
            </div>

            <section className="validation-summary__section">
                <div className="validation-summary__progress-header">
                    <h3>Sales data usability</h3>
                    <strong>{usablePercentage.toFixed(1)}%</strong>
                </div>

                <div
                    className="validation-summary__progress"
                    role="progressbar"
                    aria-label="Sales data usability"
                    aria-valuenow={Number(usablePercentage.toFixed(1))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                >
                    <div style={{ width: `${usablePercentage}%` }} />
                </div>

                <p className="validation-summary__hint">
                    {validSalesRows.toLocaleString("en-US")} of {totalRows.toLocaleString("en-US")}{" "}
                    records are eligible for sales analysis.
                </p>
            </section>

            <section className="validation-summary__section">
                <h3>Available analyses</h3>

                <ul className="validation-summary__list">
                    {Object.entries(analysisEligibility).map(([key, details]) => (
                        <li className="validation-summary__analysis" key={key}>
                            <div>
                                <strong>{ANALYSIS_LABELS[key] ?? key}</strong>
                                <p className="validation-summary__hint">
                                    {getAvailabilityReason(details)}
                                </p>
                            </div>

                            <span
                                className={
                                    details.status === "available"
                                        ? "validation-summary__status validation-summary__status--available"
                                        : "validation-summary__status validation-summary__status--unavailable"
                                }
                            >
                                {details.status === "available" ? "Available" : "Unavailable"}
                            </span>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="validation-summary__section">
                <h3>Data quality warnings</h3>

                {groupedIssues.length === 0 ? (
                    <p>No data quality issues were detected.</p>
                ) : (
                    <ul className="validation-summary__list">
                        {groupedIssues.map((group) => (
                            <li
                                className="validation-summary__issue"
                                key={`${group.code}:${group.field ?? ""}`}
                            >
                                <div>
                                    <strong>
                                        {group.count.toLocaleString("en-US")} —{" "}
                                        {ISSUE_MESSAGES[group.code] ?? group.code}
                                        {group.code === "MISSING_OPTIONAL_VALUE" && group.field
                                            ? ` (${FIELD_LABELS[group.field] ?? group.field})`
                                            : ""}
                                    </strong>

                                    <p className="validation-summary__hint">
                                        {ISSUE_DESCRIPTIONS[group.code] ??
                                            "Review these records before analysis."}
                                    </p>

                                    {group.examples.length > 0 && (
                                        <p className="validation-summary__hint">
                                            Example records: {group.examples.join(", ")}
                                        </p>
                                    )}
                                </div>

                                <span className="validation-summary__severity">
                                    {group.severity ?? "warning"}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {outlierAnalysis?.status === "available" && (
                <section className="validation-summary__section">
                    <h3>Outlier analysis</h3>
                    <p className="validation-summary__hint">
                        Q1: {outlierAnalysis.q1} | Q3: {outlierAnalysis.q3} | IQR:{" "}
                        {outlierAnalysis.iqr}
                    </p>
                </section>
            )}

            <p className="validation-summary__integrity">
                Data integrity: {integrity?.status ?? "unknown"}
            </p>
        </section>
    );
}
