/* global __RESEARCH_BUILD__ */
import { manualEnvironment, protocolVersion } from "./protocol.js";
import { formats, mapping, options } from "./datasets.js";
import { deadlineMs, summary } from "./plan.js";
import { tolerance } from "./consistency.js";

function commit(value) {
    return /^[a-f0-9]{40}$/i.test(value ?? "") ? value : null;
}

export function identify(deviceId) {
    return {
        experimentId: crypto.randomUUID(),
        deviceId,
        frontendCommit: commit(__RESEARCH_BUILD__.frontendCommit),
        backendCommit: commit(import.meta.env.VITE_CONFIRMED_BACKEND_COMMIT),
        coreCommit: commit(__RESEARCH_BUILD__.coreCommit)
    };
}

export function metadata(
    experiment,
    config,
    datasets,
    imported,
    userAgent = navigator.userAgent,
    researcher = {}
) {
    const safari = userAgent.match(/Version\/(\d+).*Safari/);
    const browser =
        userAgent.match(/Edg\w*\/\d+/)?.[0] ??
        userAgent.match(/(?:Firefox|FxiOS|CriOS|Chrome)\/\d+/)?.[0] ??
        (safari ? "Safari/" + safari[1] : null);
    const os = ["Android", "iPhone", "iPad", "Windows", "Mac OS", "Linux"].find((name) =>
        userAgent.includes(name)
    );

    const dirty = __RESEARCH_BUILD__.dirty;
    const manual = manualEnvironment(researcher);
    const environment = { browser: browser ?? null, os: os ?? null, manual };
    const warnings = ["Draft protocol. Pilot validation pending."];
    if (dirty !== false)
        warnings.push(
            dirty
                ? "Dirty frontend. HEAD excludes local changes."
                : "Unknown frontend worktree state."
        );
    for (const [key, value] of Object.entries({ ...experiment, ...environment, ...manual }))
        if (value === null) warnings.push("Unknown " + key);
    return {
        ...experiment,
        exportVersion: 2,
        experimentType: "A",
        protocolStatus: "draft",
        frontendDirty: dirty,
        buildMode: import.meta.env.MODE,
        production: import.meta.env.PROD,
        warnings,
        warmupPolicy:
            "Configured warm-ups precede measured repetitions per dataset and operation, per mode.",
        observation:
            "Operation dispatch through usable response, including payload setup. Compute and preparation reported separately by Worker or API.",
        experiment: "A",
        protocolVersion,
        cachePolicy:
            "Fresh Worker task or API request per operation. No end-to-end cache evidence.",
        startedUtc: new Date().toISOString(),
        environment,
        config,
        mapping,
        formats,
        options,
        tolerance,
        deadlineMs,
        worker: "Single Worker reused after setup. Initial parsing, validation and Worker startup excluded.",
        checksumSource: imported ? "pinned + imported" : "pinned",
        datasets: datasets
            .filter((d) => config.datasetIds.includes(d.info.datasetId))
            .map((d) => d.info)
    };
}

export function serialize(kind, records, meta) {
    if (kind === "metadata")
        return JSON.stringify(
            {
                ...meta,
                summary: summary(records),
                runs: records.map(({ runId, executionOrder, status }) => ({
                    runId,
                    executionOrder,
                    status
                }))
            },
            null,
            2
        );
    if (kind === "json") return JSON.stringify(records, null, 2);
    if (!records.length) return "";
    const keys = [...new Set(records.flatMap(Object.keys))];
    const cell = (value) => (value == null ? "" : '"' + String(value).replaceAll('"', '""') + '"');
    return [keys.join(","), ...records.map((r) => keys.map((k) => cell(r[k])).join(","))].join(
        "\r\n"
    );
}

export function download(kind, records, meta) {
    const csv = kind === "csv";
    const blob = new Blob([serialize(kind, records, meta)], {
        type: csv ? "text/csv;charset=utf-8" : "application/json"
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download =
        [
            meta.experiment,
            meta.deviceId,
            meta.startedUtc.replaceAll(":", "-"),
            meta.experimentId,
            records.length,
            meta.outcome,
            kind
        ].join("_") + (csv ? ".csv" : ".json");
    document.body.append(link);
    try {
        link.click();
    } finally {
        link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
