import { useMemo } from "react";

import {
    ChartColumn,
    ChartNoAxesCombined,
    ChartPie,
    Users,
    CalendarDays,
    TrendingUp,
    UsersRound
} from "lucide-react";

import "./ValidationSummary.css";

const ANALYSIS_GROUPS = [
    {
        title: "Exploratory Data Analysis",
        operations: [
            {
                key: "overallNetSales",
                label: "Sales Overview",
                description: "View total sales and key performance indicators.",
                icon: ChartColumn
            },
            {
                key: "dailySalesTrends",
                label: "Sales Trends",
                description: "Explore how sales change over time.",
                icon: ChartNoAxesCombined
            },
            {
                key: "salesByCategory",
                label: "Sales by Category",
                description: "Compare sales across product categories.",
                icon: ChartPie
            },
            {
                key: "customerLinkedSales",
                label: "Sales by Customer",
                description: "Analyse sales associated with individual customers.",
                icon: Users
            },
            {
                key: "customerSalesByDate",
                label: "Customer Sales Over Time",
                description: "Explore customer-linked sales across different dates.",
                icon: CalendarDays
            }
        ]
    },
    {
        title: "Predictive Analytics & Machine Learning",
        operations: [
            {
                key: "salesForecasting",
                label: "Sales Forecasting",
                description: "Predict sales for the next seven days using historical data.",
                icon: TrendingUp
            },
            {
                key: "customerSegmentation",
                label: "Customer Segmentation",
                description: "Group customers by recency, purchase frequency and spending.",
                icon: UsersRound
            }
        ]
    }
];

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
    HIGH_VALUE_OUTLIER:
        "Some sales amounts are unusually high compared to the rest of the dataset. These records have been retained and may affect the analysis results."
};

const UNAVAILABILITY_REASONS = {
    insufficient_data: "Not enough eligible records",
    no_eligible_records: "No eligible records",
    forecast_preparation_failed: "The data could not be prepared for forecasting",
    no_eligible_purchases: "No eligible customer purchases",
    insufficient_customers: "At least two eligible customers are required",
    insufficient_distinct_customers: "Not enough distinct customer purchasing patterns"
};

// Format numbers consistently throughout the validation report.
function formatNumber(value) {
    return Number(value ?? 0).toLocaleString("en-US");
}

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

// Explain operation availability using analytics-core results.
function getAvailabilityReason(details) {
    if (!details) {
        return "Availability has not been checked";
    }

    if (details.status === "available") {
        const eligible = formatNumber(details.eligibleCount);

        if (Number.isInteger(details.customerCount) && details.customerCount >= 0) {
            return `${formatNumber(details.customerCount)} eligible customers`;
        }

        if (Number.isInteger(details.dailyObservations)) {
            return `${formatNumber(details.dailyObservations)} daily observations`;
        }

        return `${eligible} eligible records`;
    }

    if (details.unmappedFields?.length) {
        const fields = details.unmappedFields.map((field) => FIELD_LABELS[field] ?? field);

        return `Required columns not mapped: ${fields.join(", ")}`;
    }

    return UNAVAILABILITY_REASONS[details.reason] ?? "Analysis is not available for this dataset";
}

// Display one analytical operation and its eligibility details.
function AnalysisCard({ operation, details }) {
    const Icon = operation.icon;

    return (
        <li className="validation-summary__analysis">
            <span className="validation-summary__analysis-icon" aria-hidden="true">
                <Icon size={20} strokeWidth={2} />
            </span>

            <div className="validation-summary__analysis-content">
                <h5>{operation.label}</h5>

                <p className="validation-summary__analysis-description">{operation.description}</p>

                <p className="validation-summary__analysis-detail">
                    {getAvailabilityReason(details)}
                </p>
            </div>
        </li>
    );
}

// Display IQR diagnostics inside the outlier warning.
function OutlierDetails({ outlierAnalysis }) {
    if (outlierAnalysis?.status !== "available") {
        return null;
    }

    return (
        <div className="validation-summary__outlier-details">
            <p className="validation-summary__outlier-title">Outlier detection (IQR method)</p>

            <dl className="validation-summary__outlier-stats">
                <div>
                    <dt>Q1</dt>
                    <dd>{outlierAnalysis.q1}</dd>
                </div>

                <div>
                    <dt>Q3</dt>
                    <dd>{outlierAnalysis.q3}</dd>
                </div>

                <div>
                    <dt>IQR</dt>
                    <dd>{outlierAnalysis.iqr}</dd>
                </div>

                <div>
                    <dt>Upper threshold</dt>
                    <dd>{outlierAnalysis.upperThreshold}</dd>
                </div>
            </dl>

            <p className="validation-summary__hint">
                Sales amounts above the upper threshold are flagged as potential outliers using the
                1.5 × IQR rule. No records are removed automatically.
            </p>
        </div>
    );
}

// Display a collapsible data quality issue.
function QualityIssue({ group, outlierAnalysis }) {
    const label = ISSUE_MESSAGES[group.code] ?? group.code;

    const fieldSuffix =
        group.code === "MISSING_OPTIONAL_VALUE" && group.field
            ? ` (${FIELD_LABELS[group.field] ?? group.field})`
            : "";

    return (
        <li className="validation-summary__issue">
            <details>
                <summary className="validation-summary__issue-summary">
                    <div className="validation-summary__issue-content">
                        <strong>
                            {formatNumber(group.count)} — {label}
                            {fieldSuffix}
                        </strong>

                        <p className="validation-summary__hint">
                            {ISSUE_DESCRIPTIONS[group.code] ??
                                "Review these records before analysis."}
                        </p>
                    </div>

                    <span className="validation-summary__chevron" aria-hidden="true" />
                </summary>

                <div className="validation-summary__issue-details">
                    {group.examples.length > 0 && (
                        <p className="validation-summary__hint">
                            Example CSV data row numbers: {group.examples.join(", ")}
                        </p>
                    )}

                    {group.code === "HIGH_VALUE_OUTLIER" && (
                        <OutlierDetails outlierAnalysis={outlierAnalysis} />
                    )}
                </div>
            </details>
        </li>
    );
}

// Display data quality results and all supported analytical operations.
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

    const statistics = [
        { label: "Total rows", value: totalRows },
        { label: "Valid sales rows", value: validSalesRows },
        { label: "Invalid dates", value: report.invalidDates },
        { label: "Invalid amounts", value: report.invalidAmounts },
        { label: "Negative amounts", value: report.negativeAmounts },
        {
            label: "Missing customer IDs",
            value: report.missingCustomerIds
        }
    ];

    // Separate available, unavailable and unchecked operations.
    const availableGroups = ANALYSIS_GROUPS.map((group) => ({
        ...group,
        operations: group.operations.filter(
            (operation) => analysisEligibility[operation.key]?.status === "available"
        )
    })).filter((group) => group.operations.length > 0);

    const unavailableOperations = ANALYSIS_GROUPS.flatMap((group) => group.operations).filter(
        (operation) => analysisEligibility[operation.key]?.status === "unavailable"
    );

    const uncheckedOperations = ANALYSIS_GROUPS.flatMap((group) => group.operations).filter(
        (operation) =>
            !["available", "unavailable"].includes(analysisEligibility[operation.key]?.status)
    );

    const availableCount = availableGroups.reduce(
        (total, group) => total + group.operations.length,
        0
    );

    return (
        <section className="validation-summary" aria-labelledby="validation-title">
            <header className="validation-summary__header">
                <h2 id="validation-title">Data Validation Results</h2>
            </header>

            {/* Dataset statistics */}
            <div className="validation-summary__stats">
                {statistics.map(({ label, value }) => (
                    <div className="validation-summary__stat" key={label}>
                        <span>{label}</span>
                        <strong>{formatNumber(value)}</strong>
                    </div>
                ))}
            </div>

            {/* Available EDA and ML operations */}
            <section className="validation-summary__section">
                <div className="validation-summary__section-header">
                    <h3>Available analyses</h3>

                    <span className="validation-summary__counter">
                        {availableCount} of 7 available
                    </span>
                </div>

                {availableGroups.length === 0 && (
                    <p className="validation-summary__hint">No analyses are currently available.</p>
                )}

                {availableGroups.map((group) => (
                    <div className="validation-summary__analysis-group" key={group.title}>
                        <h4>{group.title}</h4>

                        <ul className="validation-summary__analysis-grid">
                            {group.operations.map((operation) => (
                                <AnalysisCard
                                    key={operation.key}
                                    operation={operation}
                                    details={analysisEligibility[operation.key]}
                                />
                            ))}
                        </ul>
                    </div>
                ))}
            </section>

            {/* Unavailable operations */}
            {unavailableOperations.length > 0 && (
                <section className="validation-summary__section validation-summary__unavailable">
                    <h3>Unavailable analyses</h3>

                    <ul className="validation-summary__analysis-grid">
                        {unavailableOperations.map((operation) => (
                            <AnalysisCard
                                key={operation.key}
                                operation={operation}
                                details={analysisEligibility[operation.key]}
                            />
                        ))}
                    </ul>
                </section>
            )}

            {/* Operations that have not been checked */}
            {uncheckedOperations.length > 0 && (
                <section className="validation-summary__section">
                    <h3>Not checked</h3>

                    <ul className="validation-summary__analysis-grid">
                        {uncheckedOperations.map((operation) => (
                            <AnalysisCard
                                key={operation.key}
                                operation={operation}
                                details={analysisEligibility[operation.key]}
                            />
                        ))}
                    </ul>
                </section>
            )}
            {/* Collapsible data quality warnings */}
            <section className="validation-summary__section">
                <h3>Data quality warnings</h3>

                {groupedIssues.length === 0 ? (
                    <p className="validation-summary__hint">
                        No data quality issues were detected.
                    </p>
                ) : (
                    <ul className="validation-summary__issues">
                        {groupedIssues.map((group) => (
                            <QualityIssue
                                key={`${group.code}:${group.field ?? ""}`}
                                group={group}
                                outlierAnalysis={outlierAnalysis}
                            />
                        ))}
                    </ul>
                )}
            </section>

            {/* Dataset integrity */}
            <p className="validation-summary__integrity">
                Data integrity: {integrity?.status ?? "unknown"}
            </p>
        </section>
    );
}
