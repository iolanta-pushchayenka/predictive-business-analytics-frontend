import { apiRequest } from "./apiClient.js";

// GET /api/analyses/history — get saved analyses of the current user.
export async function getAnalysisHistory(token) {
    return apiRequest("/analyses/history", {
        method: "GET",
        token
    });
}

// GET /api/analyses/history/:analysisId — restore a saved dashboard.
export async function getAnalysisHistoryById(analysisId, token) {
    return apiRequest(`/analyses/history/${encodeURIComponent(analysisId)}`, {
        method: "GET",
        token
    });
}
