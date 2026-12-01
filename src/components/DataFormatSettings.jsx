import { AMOUNT_FORMATS, DATE_FORMATS } from "analytics-core";
import "./DataFormatSettings.css";

const FORMAT_OPTIONS = {
    date: [
        { value: DATE_FORMATS.DMY_SLASH, label: "DD/MM/YYYY or DD/MM/YY" },
        { value: DATE_FORMATS.MDY_SLASH, label: "MM/DD/YYYY or MM/DD/YY" },
        { value: DATE_FORMATS.YMD_DASH, label: "YYYY-MM-DD" },
        { value: DATE_FORMATS.DMY_DOT, label: "DD.MM.YYYY or DD.MM.YY" },
        { value: DATE_FORMATS.YMD_SLASH, label: "YYYY/MM/DD" }
    ],
    amount: [
        { value: AMOUNT_FORMATS.DOT, label: "1234.56" },
        { value: AMOUNT_FORMATS.US, label: "1,234.56" },
        { value: AMOUNT_FORMATS.EU_DOT, label: "1.234,56" },
        { value: AMOUNT_FORMATS.EU_SPACE, label: "1 234,56" },
        { value: AMOUNT_FORMATS.COMMA, label: "1234,56" }
    ]
};

const DETECTION_MESSAGES = {
    detected: "A matching format was suggested automatically. You can change it.",
    ambiguous: "Several formats match these values. Please confirm the correct format.",
    mixed_or_invalid:
        "No single format recognizes enough values. The column may contain mixed or invalid data.",
    unrecognized: "The format could not be recognized. Please select it manually.",
    unavailable: "The column is not mapped."
};

// Get a readable label for a detected format.
function getFormatLabel(field, format) {
    return FORMAT_OPTIONS[field].find((option) => option.value === format)?.label ?? format;
}

// Display the detection status and best-matching formats.
function FormatDetectionInfo({ field, detection }) {
    if (!detection) return null;

    const topCandidates = (detection.candidates ?? []).slice(0, 2);

    return (
        <div className={`format-detection format-detection--${detection.status}`}>
            <p className="format-detection-title">
                {detection.status === "detected"
                    ? "Suggested automatically"
                    : detection.status === "ambiguous"
                      ? "Confirmation required"
                      : "Manual review required"}
            </p>

            <p className="format-detection-message">
                {DETECTION_MESSAGES[detection.status] ?? "Please review the format."}
            </p>

            {topCandidates.length > 0 && (
                <ul className="format-detection-candidates">
                    {topCandidates.map((candidate) => (
                        <li key={candidate.format}>
                            <span>{getFormatLabel(field, candidate.format)}</span>
                            <span>{(candidate.coverage * 100).toFixed(1)}% recognized</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

// Display editable formats with automatic detection information.
export default function DataFormatSettings({
    formats,
    onChange,
    detection = null,
    disabled = false
}) {
    // Update one format while preserving the other selections.
    function handleChange(field, value) {
        onChange({
            ...formats,
            [field]: field === "twoDigitYearCentury" ? Number(value) : value
        });
    }

    const exampleYear = Number(formats.twoDigitYearCentury) === 1900 ? 1926 : 2026;

    return (
        <section className="data-formats" aria-labelledby="data-formats-title">
            <div className="data-formats-header">
                <h2 id="data-formats-title">Data Format Review</h2>

                <p>
                    We checked your CSV values and suggested formats where possible. Please review
                    them before validation.
                </p>
            </div>

            <div className="data-formats-grid">
                <div className="data-formats-field">
                    <label className="data-formats-label" htmlFor="date-format">
                        Date format
                        <span className="data-formats-required"> *</span>
                    </label>

                    <select
                        className="data-formats-select"
                        id="date-format"
                        value={formats.date}
                        onChange={(event) => handleChange("date", event.target.value)}
                        disabled={disabled}
                        required
                    >
                        <option value="">Select date format</option>

                        {FORMAT_OPTIONS.date.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>

                    <FormatDetectionInfo field="date" detection={detection?.date} />
                </div>

                <div className="data-formats-field">
                    <label className="data-formats-label" htmlFor="amount-format">
                        Amount format
                        <span className="data-formats-required"> *</span>
                    </label>

                    <select
                        className="data-formats-select"
                        id="amount-format"
                        value={formats.amount}
                        onChange={(event) => handleChange("amount", event.target.value)}
                        disabled={disabled}
                        required
                    >
                        <option value="">Select amount format</option>

                        {FORMAT_OPTIONS.amount.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>

                    <FormatDetectionInfo field="amount" detection={detection?.amount} />
                </div>

                <div className="data-formats-field">
                    <label className="data-formats-label" htmlFor="year-century">
                        Century for two-digit years
                    </label>

                    <select
                        className="data-formats-select"
                        id="year-century"
                        value={formats.twoDigitYearCentury}
                        onChange={(event) =>
                            handleChange("twoDigitYearCentury", event.target.value)
                        }
                        disabled={disabled}
                    >
                        <option value={2000}>2000–2099</option>
                        <option value={1900}>1900–1999</option>
                    </select>
                </div>
            </div>

            <div className="data-formats-notice">
                <div className="data-formats-notice-icon" aria-hidden="true">
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <rect x="3" y="5" width="18" height="16" rx="2" />
                        <path d="M7 3v4M17 3v4M3 10h18" />
                    </svg>
                </div>

                <div>
                    <p className="data-formats-notice-title">Your date interpretation</p>

                    <p className="data-formats-notice-text">
                        Two-digit year 26 is interpreted as {exampleYear}. Four-digit years are not
                        affected.
                    </p>
                </div>
            </div>
        </section>
    );
}
