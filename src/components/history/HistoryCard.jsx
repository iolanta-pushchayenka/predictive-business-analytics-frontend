import { useNavigate } from "react-router-dom";
import "./HistoryPage.css";

// Format numbers using English grouping separators.
function formatNumber(value) {
    return value == null ? "—" : Number(value).toLocaleString("en-US");
}

// Format the date when an analysis was created.
function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

// Format the creation time.
function formatTime(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

// Show the dataset period using stored minimum and maximum dates.
function formatPeriod(minDate, maxDate) {
    if (!minDate || !maxDate) return "Not available";

    const startYear = String(minDate).slice(0, 4);
    const endYear = String(maxDate).slice(0, 4);

    return startYear === endYear ? startYear : `${startYear}–${endYear}`;
}

// Display a saved analysis and navigate to its dashboard.
export default function HistoryCard({ analysis }) {
    const navigate = useNavigate();

    const { id, name, filename, createdAt, dataset, availableResults = {} } = analysis;

    const displayName = filename || name || "Untitled analysis";

    return (
        <article className="history-card">
            <div className="history-card__top">
                <div className="history-card__main">
                    <h3 className="history-card__title" title={displayName}>
                        {displayName}
                    </h3>

                    <div className="history-card__badges">
                        {availableResults.eda && <span className="history-card__badge">EDA</span>}

                        {availableResults.forecast && (
                            <span className="history-card__badge">Forecasts</span>
                        )}

                        {availableResults.segmentation && (
                            <span className="history-card__badge">Segmentation</span>
                        )}
                    </div>
                </div>

                <div className="history-card__date">
                    <div className="history-card__date-line">
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <rect x="3" y="5" width="18" height="16" rx="2" />
                            <path d="M16 3v4M8 3v4M3 10h18" />
                        </svg>
                        <span>{formatDate(createdAt)}</span>
                    </div>

                    <span className="history-card__created-time">
                        Created at {formatTime(createdAt)}
                    </span>
                </div>
            </div>

            <div className="history-card__bottom">
                <div className="history-card__statistics">
                    <div className="history-card__stat">
                        <span>Rows</span>
                        <strong>{formatNumber(dataset?.totalRows)}</strong>
                    </div>

                    <div className="history-card__stat">
                        <span>Columns</span>
                        <strong>{formatNumber(dataset?.totalColumns)}</strong>
                    </div>

                    <div className="history-card__stat">
                        <span>Data period</span>
                        <strong>{formatPeriod(dataset?.minDate, dataset?.maxDate)}</strong>
                    </div>
                </div>

                <button
                    className="history-card__open"
                    type="button"
                    onClick={() => navigate(`/history/${id}`)}
                >
                    Open analysis
                    <span aria-hidden="true">▶</span>
                </button>
            </div>
        </article>
    );
}
