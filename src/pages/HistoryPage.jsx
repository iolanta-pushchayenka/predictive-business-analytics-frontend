import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import HistoryCard from "../components/history/HistoryCard";
import "../css/HistoryPage.css";
import { getAnalysisHistory } from "../api/historyApi.js";

// Return the beginning of a date range for filtering.
function getDateThreshold(period) {
    if (period === "all") return null;

    const days = Number(period);
    const threshold = new Date();

    threshold.setDate(threshold.getDate() - days);

    return threshold;
}

// Filter and sort a saved analysis list without extra API requests.
function filterAnalyses(analyses, search, resultType, period, sortBy) {
    const keyword = search.trim().toLowerCase();
    const threshold = getDateThreshold(period);

    const filtered = analyses.filter((analysis) => {
        const name = (analysis.name || "").toLowerCase();
        const filename = (analysis.filename || "").toLowerCase();

        const matchesSearch = name.includes(keyword) || filename.includes(keyword);

        const matchesType =
            resultType === "all" || analysis.availableResults?.[resultType] === true;

        const createdAt = new Date(analysis.createdAt);

        const matchesPeriod =
            threshold === null || (!Number.isNaN(createdAt.getTime()) && createdAt >= threshold);

        return matchesSearch && matchesType && matchesPeriod;
    });

    return filtered.sort((a, b) => {
        if (sortBy === "oldest") {
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        }

        if (sortBy === "name") {
            const nameA = a.filename || a.name || "";
            const nameB = b.filename || b.name || "";

            return nameA.localeCompare(nameB, undefined, {
                sensitivity: "base"
            });
        }

        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
}

// Display the authenticated user's saved analyses.
export default function HistoryPage() {
    const { token } = useAuth();

    const [analyses, setAnalyses] = useState([]);
    const [loading, setLoading] = useState(Boolean(token));
    const [error, setError] = useState("");
    // Track which authenticated session owns the loaded history.
    const [loadedForToken, setLoadedForToken] = useState(null);

    const [search, setSearch] = useState("");
    const [resultType, setResultType] = useState("all");
    const [period, setPeriod] = useState("all");
    const [sortBy, setSortBy] = useState("newest");

    // Load the history list from the protected backend endpoint.

    // Load the history for the current authenticated session.
    useEffect(() => {
        let active = true;

        if (!token) {
            return () => {
                active = false;
            };
        }

        // Request analyses belonging to the current session.
        async function loadHistory() {
            try {
                const data = await getAnalysisHistory(token);

                if (!Array.isArray(data?.analyses)) {
                    throw new Error("Invalid history response.");
                }

                if (active) {
                    setAnalyses(data.analyses);
                    setError("");
                }
            } catch (requestError) {
                if (active) {
                    setAnalyses([]);
                    setError(
                        requestError instanceof Error
                            ? requestError.message
                            : "Failed to load analysis history."
                    );
                }
            } finally {
                if (active) {
                    setLoadedForToken(token);
                    setLoading(false);
                }
            }
        }

        // Start loading; request errors are handled inside loadHistory().
        void loadHistory();

        return () => {
            active = false;
        };
    }, [token]);

    const visibleAnalyses = useMemo(
        () => filterAnalyses(analyses, search, resultType, period, sortBy),
        [analyses, search, resultType, period, sortBy]
    );

    const hasFilters = search !== "" || resultType !== "all" || period !== "all";

    // Restore the default search, filter and sort settings.
    function resetFilters() {
        setSearch("");
        setResultType("all");
        setPeriod("all");
        setSortBy("newest");
    }

    // Show analyses only for the current authenticated session.
    const belongsToCurrentSession = Boolean(token) && loadedForToken === token;

    const displayError = !token
        ? "Please sign in to view your analysis history."
        : belongsToCurrentSession
          ? error
          : "";

    const isLoading = Boolean(token) && (loading || !belongsToCurrentSession);

    const visibleList = belongsToCurrentSession ? visibleAnalyses : [];

    return (
        <main className="history-page">
            <div className="history-page__content">
                <h1 className="history-page__title">Analysis History</h1>

                <div className="history-page__toolbar">
                    <div className="history-page__search">
                        <input
                            type="search"
                            aria-label="Search analyses"
                            placeholder="Search analyses..."
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />

                        <svg
                            width="19"
                            height="19"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            aria-hidden="true"
                        >
                            <circle cx="11" cy="11" r="7" />
                            <path d="m20 20-4-4" />
                        </svg>
                    </div>

                    <details className="history-page__dropdown">
                        <summary className="history-page__toolbar-button">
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
                                <path d="M4 5h16l-6 7v6l-4 2v-8z" />
                            </svg>
                            Filter
                            {(resultType !== "all" || period !== "all") && (
                                <span className="history-page__filter-dot" />
                            )}
                        </summary>

                        <div className="history-page__dropdown-panel">
                            <label htmlFor="history-result-type">Result type</label>

                            <select
                                id="history-result-type"
                                value={resultType}
                                onChange={(event) => setResultType(event.target.value)}
                            >
                                <option value="all">All analyses</option>
                                <option value="eda">EDA</option>
                                <option value="forecast">Forecast</option>
                                <option value="segmentation">Segmentation</option>
                            </select>

                            <label htmlFor="history-period">Date created</label>

                            <select
                                id="history-period"
                                value={period}
                                onChange={(event) => setPeriod(event.target.value)}
                            >
                                <option value="all">All time</option>
                                <option value="7">Last 7 days</option>
                                <option value="30">Last 30 days</option>
                                <option value="90">Last 90 days</option>
                            </select>
                        </div>
                    </details>

                    <details className="history-page__dropdown">
                        <summary className="history-page__toolbar-button">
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
                                <path d="M4 6h16M7 12h10M10 18h4" />
                            </svg>
                            Sort
                        </summary>

                        <div className="history-page__dropdown-panel">
                            <label htmlFor="history-sort">Sort by</label>

                            <select
                                id="history-sort"
                                value={sortBy}
                                onChange={(event) => setSortBy(event.target.value)}
                            >
                                <option value="newest">Newest first</option>
                                <option value="oldest">Oldest first</option>
                                <option value="name">Name A–Z</option>
                            </select>
                        </div>
                    </details>
                </div>

                {!isLoading && !displayError && (
                    <div className="history-page__results-info">
                        <span>
                            Showing {visibleList.length} of {analyses.length} analyses
                        </span>

                        {hasFilters && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="history-page__reset"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>
                )}

                {isLoading && (
                    <p className="history-page__message" role="status">
                        Loading analysis history...
                    </p>
                )}

                {!isLoading && displayError && (
                    <p className="history-page__message history-page__message--error" role="alert">
                        {displayError}
                    </p>
                )}

                {!isLoading && !displayError && analyses.length === 0 && (
                    <div className="history-page__empty">
                        <h2>No saved analyses yet</h2>
                        <p>Analyses performed in server-side mode will appear here.</p>
                    </div>
                )}

                {!isLoading && !displayError && analyses.length > 0 && visibleList.length === 0 && (
                    <div className="history-page__empty">
                        <h2>No matching analyses</h2>
                        <p>Try another search or change your filters.</p>
                    </div>
                )}

                {!isLoading && !displayError && (
                    <div className="history-page__list">
                        {visibleList.map((analysis) => (
                            <HistoryCard key={analysis.id} analysis={analysis} />
                        ))}
                    </div>
                )}
            </div>
        </main>
    );
}
