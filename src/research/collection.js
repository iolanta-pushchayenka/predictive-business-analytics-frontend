import { protocolVersion, environmentFields, fieldLimit, inapplicable } from "./protocol.js";
import { tolerance } from "./consistency.js";
import { datasets, options, mapping, formats } from "./datasets.js";
import { matrix, modes, operations, ttfrPlan, deadlineMs } from "./plan.js";
import { serialize } from "./export.js";

const prefix = "research.benchmark.v1.";
const duration = (value) => Number.isFinite(value) && value >= 0;
const selection = (items, allowed) =>
    Array.isArray(items) &&
    items.length > 0 &&
    items.length === new Set(items).size &&
    items.every((item) => allowed.includes(item));

function requireCheck(ok, message) {
    if (!ok) throw new Error(message);
}

const utc = (value) =>
    typeof value === "string" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
const label = (value) => typeof value === "string" && !!value.trim();
const uuid = (value) =>
    typeof value === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const matches = (actual, expected) =>
    actual &&
    Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => actual[key] === value);
const revisions = ["frontendCommit", "backendCommit", "coreCommit"];
function checkOperation(r, current) {
    const server = r.mode === "server",
        success = r.status === "success";
    const raw = [
        "edaMs",
        "forecastMs",
        "segmentationMs",
        "totalMs",
        "computationMs",
        "totalTimeMs"
    ];
    const applicable = server ? [r.operation + "Ms", "totalMs"] : ["computationMs", "totalTimeMs"];
    requireCheck(
        ["passed", "failed", "not_evaluated"].includes(r.consistencyStatus) &&
            (success || r.consistencyStatus === "not_evaluated"),
        "Invalid consistencyStatus."
    );
    const timings = ["operationComputeMs", "operationLatencyMs", "preparationMs", ...raw];
    const lateTimeout =
        current && !success && r.errorCategory === "timeout" && r.operationLatencyMs >= deadlineMs;
    if (!success && !lateTimeout)
        return (
            timings.every((k) => r[k] === null) &&
            r.timingUnavailable === null &&
            (server
                ? r.requestBytes === null ||
                  (Number.isSafeInteger(r.requestBytes) && r.requestBytes > 0)
                : r.requestBytes === null)
        );
    return (
        r.timingUnavailable === false &&
        duration(r.operationComputeMs) &&
        duration(r.operationLatencyMs) &&
        (lateTimeout || r.operationLatencyMs < deadlineMs) &&
        (server || r.operation !== "eda" ? duration(r.preparationMs) : r.preparationMs === null) &&
        raw.every((k) => (applicable.includes(k) ? duration(r[k]) : r[k] === null)) &&
        (server
            ? Number.isSafeInteger(r.requestBytes) &&
              r.requestBytes > 0 &&
              r.operationComputeMs === r[r.operation + "Ms"]
            : r.requestBytes === null)
    );
}
export function inspectSeries(records, meta) {
    const { config: c, experiment, experimentId, deviceId } = meta;
    const b = experiment === "B";
    const current = meta.protocolVersion === protocolVersion;
    if (current) {
        const manual = meta.environment?.manual;
        requireCheck(
            meta.exportVersion === 2 &&
                label(meta.cachePolicy) &&
                manual &&
                Object.keys(manual).length === Object.keys(environmentFields).length &&
                Object.keys(environmentFields).every(
                    (k) =>
                        manual[k] === null || (label(manual[k]) && manual[k].length <= fieldLimit)
                ),
            "Invalid draft environment or cache policy."
        );
    }
    requireCheck(
        [1, 2].includes(meta.exportVersion) &&
            meta.deadlineMs === deadlineMs &&
            label(meta.worker) &&
            ["browser", "os"].every(
                (k) => meta.environment[k] === null || label(meta.environment[k])
            ) &&
            revisions.every(
                (k) =>
                    meta[k] === null ||
                    (typeof meta[k] === "string" &&
                        (meta.exportVersion === 1 ? /^[a-f0-9]{7,40}$/i : /^[a-f0-9]{40}$/i).test(
                            meta[k]
                        ))
            ) &&
            (meta.exportVersion === 1 ||
                (meta.experimentType === experiment &&
                    meta.protocolStatus === "draft" &&
                    [true, false, null].includes(meta.frontendDirty) &&
                    label(meta.buildMode) &&
                    typeof meta.production === "boolean" &&
                    label(meta.observation) &&
                    label(meta.warmupPolicy) &&
                    Array.isArray(meta.warnings) &&
                    meta.warnings.length > 0 &&
                    meta.warnings.every(label))) &&
            (b || experiment === "A") &&
            (current || meta.protocolVersion === (b ? "stage5-v1" : "stage4-v1")) &&
            uuid(experimentId) &&
            typeof deviceId === "string" &&
            matches(meta.mapping, mapping) &&
            matches(meta.formats, formats) &&
            (b
                ? matches(meta.options, { mode: "auto", seed: 42 }) &&
                  meta.serverHistory === false &&
                  meta.selectedFirstKpi === "Total Sales"
                : matches(meta.options, options) && matches(meta.tolerance, tolerance)) &&
            /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(deviceId) &&
            ["Complete", "Failed", "Stopped", "Interrupted"].includes(meta.outcome) &&
            utc(meta.startedUtc) &&
            (meta.outcome === "Interrupted"
                ? meta.endedUtc == null
                : utc(meta.endedUtc) && meta.endedUtc >= meta.startedUtc),
        "Invalid series identity, protocol or outcome."
    );
    requireCheck(
        selection(
            c.datasetIds,
            datasets.map((d) => d.id)
        ) &&
            selection(c.modes, modes) &&
            selection(c.operations, b ? ["ttfr"] : operations) &&
            Number.isInteger(c.warmups) &&
            c.warmups >= 0 &&
            c.warmups <= 100 &&
            Number.isInteger(c.repetitions) &&
            c.repetitions >= 1 &&
            c.repetitions <= 100,
        "Invalid series configuration."
    );
    const plan = (b ? ttfrPlan : matrix)(c);
    requireCheck(
        Array.isArray(records) &&
            records.length <= plan.length &&
            meta.planned === plan.length &&
            (meta.outcome !== "Complete" || records.length === plan.length),
        "Attempt count differs from plan."
    );
    requireCheck(
        meta.datasets.length === c.datasetIds.length &&
            c.datasetIds.every((id) => {
                const info = meta.datasets.find((d) => d.datasetId === id);
                const ref = datasets.find((d) => d.id === id);
                return (
                    info?.datasetChecksum === ref.sha256 &&
                    info.rowCount === ref.rowCount &&
                    info.calendarDays === ref.calendarDays &&
                    info.customerCount === ref.eligibleCustomers
                );
            }),
        "Dataset metadata differs from pinned manifest."
    );
    const ids = new Set();
    const deadlineOrders = [],
        timingOrders = [],
        comparisonOrders = [];
    records.forEach((r, i) => {
        const info = meta.datasets.find((d) => d.datasetId === r.datasetId);
        const success = r.status === "success";
        requireCheck(
            Object.entries(plan[i]).every(([k, v]) => r[k] === v) &&
                ["experimentId", "deviceId", "frontendCommit", "backendCommit", "coreCommit"].every(
                    (k) => r[k] === meta[k]
                ) &&
                ["datasetChecksum", "rowCount", "calendarDays", "customerCount"].every(
                    (k) => r[k] === info[k]
                ) &&
                uuid(r.runId) &&
                !ids.has(r.runId) &&
                utc(r.timestampUtc) &&
                r.timestampUtc >= (records[i - 1]?.timestampUtc ?? meta.startedUtc) &&
                (!meta.endedUtc || r.timestampUtc <= meta.endedUtc) &&
                (meta.exportVersion === 1
                    ? (r.experimentType === undefined || r.experimentType === experiment) &&
                      (r.exportVersion === undefined || r.exportVersion === 1)
                    : r.experimentType === experiment && r.exportVersion === 2) &&
                (success
                    ? r.errorCategory === null
                    : i === records.length - 1 &&
                      meta.outcome !== "Complete" &&
                      ["failed", "incomplete"].includes(r.status) &&
                      label(r.errorCategory) &&
                      (b
                          ? [
                                "timeout",
                                "cancelled",
                                "hidden",
                                "unmounted",
                                "execution",
                                "render",
                                "validation",
                                "clock",
                                "missing_result",
                                "eda_error",
                                "forecast_error",
                                "segmentation_error"
                            ].includes(r.errorCategory)
                          : /^(timeout|cancelled|network|worker|invalid_result|http_\d{3})$/.test(
                                r.errorCategory
                            )) &&
                      (r.status === "incomplete") ===
                          (b
                              ? ["timeout", "cancelled", "hidden", "unmounted"]
                              : ["timeout", "cancelled", "network"]
                          ).includes(r.errorCategory)),
            "Invalid, duplicate or out-of-order attempt #" + (i + 1)
        );
        if (current)
            requireCheck(
                r.cacheHit === null &&
                    Object.keys(inapplicable[experiment]).every((k) => r[k] === null),
                "Expected null cache evidence and inapplicable fields at #" + (i + 1)
            );
        ids.add(r.runId);
        if (b) {
            requireCheck(
                r.selectedFirstKpi === "Total Sales" &&
                    meta.selectedFirstKpi === "Total Sales" &&
                    (r.ttfrMs === null || duration(r.ttfrMs)),
                "Invalid TTFR observation."
            );

            if (r.ttfrMs === null ? success : !(r.ttfrMs > 0 && r.ttfrMs < meta.deadlineMs))
                timingOrders.push(i + 1);
        } else {
            if (success && r.operationLatencyMs >= deadlineMs) deadlineOrders.push(i + 1);
            if (!checkOperation(r, current)) timingOrders.push(i + 1);
            if (c.modes.length === 1)
                requireCheck(r.consistencyStatus === "not_evaluated", "Unexpected comparison.");
            if (
                c.modes.length === 2 &&
                (r.consistencyStatus !== "passed" || records[i ^ 1]?.consistencyStatus !== "passed")
            )
                comparisonOrders.push(i + 1);
        }
    });
    return {
        deadlineOrders,
        timingOrders,
        comparisonOrders,
        timingIssues: timingOrders.length,
        comparisonIssues: comparisonOrders.length,
        ready: meta.outcome === "Complete" && !timingOrders.length && !comparisonOrders.length
    };
}

export function saveSeries(records, meta) {
    localStorage.setItem(prefix + meta.experimentId, JSON.stringify({ records, meta }));
}

export function readSeries(id) {
    const snapshot = JSON.parse(localStorage.getItem(prefix + id));
    inspectSeries(snapshot.records, snapshot.meta);
    requireCheck(snapshot.meta.experimentId === id, "Wrong checkpoint.");
    return snapshot;
}

export function savedIds() {
    return Object.keys(localStorage)
        .filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length));
}

export function removeSeries(id) {
    localStorage.removeItem(prefix + id);
}

export function verifyPair(records, meta) {
    const report = inspectSeries(records, meta);
    const expected = JSON.parse(serialize("metadata", records, meta));
    requireCheck(
        JSON.stringify(meta.runs) === JSON.stringify(expected.runs) &&
            JSON.stringify(meta.summary) === JSON.stringify(expected.summary),
        "Metadata run index or summary differs from JSON."
    );
    return {
        ...report,
        experimentId: meta.experimentId,
        outcome: meta.outcome,
        count: records.length,
        planned: meta.planned,
        missing: meta.planned - records.length,
        warnings: meta.warnings ?? ["Legacy build provenance unverified. Draft protocol."]
    };
}
export async function verifyDownloads(files) {
    requireCheck(files.length === 3, "Select the original JSON, CSV and metadata files together.");
    const contents = await Promise.all(files.map((file) => file.text()));
    const json = contents.filter((text) => text.trimStart().startsWith("["));
    const metadata = contents.filter((text) => text.trimStart().startsWith("{"));
    requireCheck(
        json.length === 1 && metadata.length === 1,
        "Expected one records array and one metadata object."
    );
    const records = JSON.parse(json[0]),
        meta = JSON.parse(metadata[0]);
    const report = verifyPair(records, meta);
    requireCheck(
        records.length && contents.includes(serialize("csv", records, meta)),
        "CSV differs from JSON."
    );
    return report;
}
