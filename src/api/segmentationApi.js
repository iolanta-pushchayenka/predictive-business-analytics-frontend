import { apiRequest } from "./apiClient.js";

// POST /api/analyses/segmentation — run customer segmentation on the backend.
export async function requestSegmentation(payload, token) {
    return apiRequest("/analyses/segmentation", {
        method: "POST",
        body: payload,
        token
    });
}
