import { useCallback, useEffect, useMemo, useState } from "react";
import { getAnalysisHistoryById } from "../api/historyApi.js";
import { adaptSavedAnalysis } from "../utils/adaptSavedAnalysis.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const signIn = "Please sign in to view this saved analysis.";
const invalidData = "The saved analysis could not be read.";

function requestError(error) {
    switch (error?.status) {
        case 401:
            return signIn;
        case 403:
            return "You do not have permission to view this analysis.";
        case 404:
            return "Analysis not found.";
        case 0:
            return "Unable to reach the server. Check your connection and try again.";
        default:
            return "Failed to load the saved analysis. Please try again.";
    }
}

export function useSavedAnalysis({ analysisId, token }) {
    const [attempt, setAttempt] = useState(0);
    const retry = useCallback(() => setAttempt((previous) => previous + 1), []);
    const [completed, setCompleted] = useState(null);

    // Each navigation or retry gets a distinct identity, even when returning to the same ID.
    const request = useMemo(() => {
        if (typeof analysisId !== "string" || !uuid.test(analysisId)) {
            return { error: "Invalid analysis ID." };
        }
        if (typeof token !== "string" || !token.trim()) return { error: signIn };
        return { analysisId, token, attempt };
    }, [analysisId, token, attempt]);

    useEffect(() => {
        if (request.error) return;
        let active = true;

        async function load() {
            let detail;
            try {
                detail = await getAnalysisHistoryById(request.analysisId, request.token);
            } catch (error) {
                if (active) setCompleted({ request, data: null, error: requestError(error) });
                return;
            }

            if (!active) return;
            try {
                if (
                    typeof detail?.analysis?.id !== "string" ||
                    detail.analysis.id.toLowerCase() !== request.analysisId.toLowerCase() ||
                    !detail.results ||
                    typeof detail.results !== "object" ||
                    Array.isArray(detail.results)
                ) {
                    throw new Error(invalidData);
                }
                const data = adaptSavedAnalysis(detail);
                setCompleted({ request, data, error: null });
            } catch {
                setCompleted({ request, data: null, error: invalidData });
            }
        }

        // Start loading; request and data errors are handled inside load().
        void load();
        return () => {
            active = false;
        };
    }, [request]);

    // Hide previous data during render, before the next effect runs.
    const current = completed?.request === request ? completed : null;
    return {
        data: current?.data ?? null,
        loading: !request.error && !current,
        error: request.error ?? current?.error ?? null,
        retry
    };
}
