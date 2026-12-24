import { inapplicable } from "./protocol.js";
import { apiRequest } from "../api/apiClient.js";
import { requestForecast } from "../api/forecastApi.js";
import { requestSegmentation } from "../api/segmentationApi.js";
import { durationMs, operationMetrics } from "../utils/operationMetrics.js";
import { mapping, formats, options } from "./datasets.js";
import { compareResults } from "./consistency.js";

import { deadlineMs } from "./plan.js";
export { deadlineMs, operations, modes, matrix, summary } from "./plan.js";
const requests = {
    eda: (body, token) => apiRequest("/analyses/eda", { method: "POST", body, token }),
    forecast: requestForecast,
    segmentation: requestSegmentation
};

function categorize(error, mode) {
    if (error.name === "AbortError") return "cancelled";
    if (error.name === "TimeoutError" || (error.status === 0 && error.message.includes("too long")))
        return "timeout";
    if (error.status > 0) return "http_" + error.status;
    if (error.name === "InvalidResult") return "invalid_result";
    return mode === "server" ? "network" : "worker";
}

function usable(operation, value) {
    if (operation === "eda")
        return value?.totalRevenue != null && Number.isInteger(value.numberOfOrders);
    if (operation === "forecast") {
        const points = value?.finalForecast?.regression;
        return (
            points?.length === 7 &&
            points.every((p) => p?.date && Number.isFinite(p.predictedRevenue))
        );
    }
    return (
        value?.settings?.k === options.k &&
        value?.customers?.length > 0 &&
        value.metrics?.converged === true
    );
}

async function attempt(record, dataset, { runTask, cancelAll, token }) {
    const { operation, mode } = record;
    const { rows, columns, validation } = dataset;
    const server = mode === "server";
    let timer, body;
    try {
        const start = performance.now();
        body = { rows, columns, mapping, formats };
        if (operation === "segmentation") body.options = options;
        let response;
        if (server) {
            response = await requests[operation](body, token);
        } else {
            const payload =
                operation === "eda"
                    ? { result: validation, mapping, columns, fullRows: rows }
                    : body;
            const task = runTask("CALCULATE_" + operation.toUpperCase(), payload);
            // Reject first, then terminate the actual Worker and clear pending tasks.
            const deadline = new Promise((_, reject) => {
                timer = setTimeout(() => {
                    reject(new DOMException("Worker deadline", "TimeoutError"));
                    cancelAll();
                }, deadlineMs);
            });
            response = await Promise.race([task, deadline]);
        }
        const value = server
            ? response?.[operation]
            : operation === "eda"
              ? response?.result
              : response?.result?.[operation];
        if (!usable(operation, value)) throw Object.assign(new Error(), { name: "InvalidResult" });
        const latency = performance.now() - start;
        const field = operation + "Ms";
        const metrics = operationMetrics(response.metrics, mode, field, latency);
        for (const key of ["operationComputeMs", "operationLatencyMs", "preparationMs"])
            record[key] = metrics[key];
        for (const key of server ? [field, "totalMs"] : ["computationMs", "totalTimeMs"])
            record[key] = durationMs(response.metrics?.[key]);
        record.timingUnavailable =
            record.operationComputeMs === null ||
            record.operationLatencyMs === null ||
            ((server || operation !== "eda") && record.preparationMs === null);
        // Timer callbacks can run late. Classify the captured latency without retiming it.
        if (record.operationLatencyMs >= deadlineMs) {
            record.errorCategory = "timeout";
            record.status = "incomplete";
            return null;
        }
        record.status = "success";
        return value;
    } catch (error) {
        record.errorCategory = categorize(error, mode);
        record.status = ["timeout", "network", "cancelled"].includes(record.errorCategory)
            ? "incomplete"
            : "failed";
        return null;
    } finally {
        clearTimeout(timer);
        if (server && body)
            record.requestBytes = new TextEncoder().encode(JSON.stringify(body)).byteLength;
    }
}

export async function execute(plan, datasets, experiment, services) {
    if (plan.some((step) => step.mode === "server") && !services.token)
        throw new Error("Sign in for Server mode.");
    const records = [];
    let previous = null;
    for (const step of plan) {
        if (services.shouldStop()) break;
        const dataset = datasets.find((d) => d.info.datasetId === step.datasetId);
        const info = { ...dataset.info };
        delete info.eligibility;
        const record = {
            ...experiment,
            experimentType: "A",
            exportVersion: 2,
            cacheHit: null,
            ...inapplicable.A,
            ...info,
            ...step,
            runId: crypto.randomUUID(),
            timestampUtc: new Date().toISOString(),
            operationComputeMs: null,
            preparationMs: null,
            operationLatencyMs: null,
            requestBytes: null,
            computationMs: null,
            totalTimeMs: null,
            totalMs: null,
            edaMs: null,
            forecastMs: null,
            segmentationMs: null,
            timingUnavailable: null,
            status: "incomplete",
            errorCategory: null,
            consistencyStatus: "not_evaluated"
        };
        const value = await attempt(record, dataset, services);
        records.push(record);
        // Only adjacent, paired attempts from the same phase can share a comparison.
        const pair = [step.datasetId, step.operation, step.isWarmup, step.repetition].join("/");
        if (previous?.pair === pair && previous.record.mode !== step.mode) {
            if (previous.value && value) {
                const status = compareResults(step.operation, previous.value, value);
                record.consistencyStatus = status;
                records[records.length - 2] = { ...previous.record, consistencyStatus: status };
            }
            previous = null;
        } else previous = { pair, record, value };
        services.progress?.([...records]);
        // A lost HTTP response cannot prove that the remote computation ended.
        if (record.status !== "success") break;
        if (services.betweenAttempts) await services.betweenAttempts(records.length);
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return records;
}
