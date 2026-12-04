import { apiRequest } from "./apiClient.js";

// POST /api/analyses/forecast — calculate sales forecasting on the backend.
export async function requestForecast(payload, token) {
    return apiRequest("/analyses/forecast", {
        method: "POST",
        body: payload,
        token
    });
}
