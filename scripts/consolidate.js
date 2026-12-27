import { isDeepStrictEqual as equal } from "node:util";
import { verifyPair } from "../src/research/collection.js";

function identity(meta) {
    const copy = { ...meta };
    for (const key of ["summary", "runs", "outcome", "endedUtc"]) delete copy[key];
    return copy;
}
export function consolidate(pairs) {
    const series = new Map(),
        ids = new Map(),
        devices = new Map();
    const duplicates = [];
    let build;
    for (const { records, meta } of pairs) {
        const report = verifyPair(records, meta);
        const {
            experimentId,
            deviceId,
            frontendCommit,
            backendCommit,
            coreCommit,
            frontendDirty,
            buildMode,
            production,
            exportVersion
        } = meta;
        const version = {
            frontendCommit,
            backendCommit,
            coreCommit,
            frontendDirty,
            buildMode,
            production,
            exportVersion
        };
        if (build && !equal(version, build))
            throw Error("Inconsistent build versions: " + experimentId);
        build = version;
        if (devices.has(deviceId) && !equal(devices.get(deviceId), meta.environment))
            throw Error("Inconsistent environment for " + deviceId);
        devices.set(deviceId, meta.environment);
        const prior = series.get(experimentId);
        if (prior && !equal(identity(prior.meta), identity(meta)))
            throw Error("Conflicting series metadata: " + experimentId);
        for (const [i, row] of records.entries()) {
            const old = ids.get(row.runId);
            if (old && !equal(old, row)) throw Error("Conflicting runId: " + row.runId);
            if (old) duplicates.push(row.runId);
            if (prior?.records[i] && prior.records[i].runId !== row.runId)
                throw Error("Conflicting execution order: " + experimentId + " #" + (i + 1));
            ids.set(row.runId, row);
        }
        if (prior) {
            const shorter = records.length < prior.records.length ? meta : prior.meta;
            if (
                (records.length !== prior.records.length && shorter.outcome !== "Interrupted") ||
                (meta.outcome !== "Interrupted" &&
                    prior.meta.outcome !== "Interrupted" &&
                    !equal(prior.meta, meta))
            )
                throw Error("Conflicting series outcomes: " + experimentId);
            if (
                records.length < prior.records.length ||
                (records.length === prior.records.length && meta.outcome === "Interrupted")
            )
                continue;
        }
        series.set(experimentId, { records, meta, report });
    }
    const selected = [...series.values()];
    const all = selected.flatMap(({ records }) => records);
    const measured = all.filter((r) => !r.isWarmup),
        warmups = all.filter((r) => r.isWarmup);
    const reports = selected.map(({ report, meta }) => ({
        ...report,
        deviceId: meta.deviceId,
        experimentType: meta.experiment,
        summary: meta.summary
    }));
    const summary = {
        devices: [...devices.keys()],
        attempts: all.length,
        measured: measured.length,
        warmups: warmups.length,
        failed: all.filter((r) => r.status === "failed").length,
        incomplete: all.filter((r) => r.status === "incomplete").length,
        duplicates,
        checksPassed: reports.length > 0 && reports.every((r) => r.ready),
        series: reports
    };
    return { measured, warmups, metadata: selected.map((s) => s.meta), summary };
}
