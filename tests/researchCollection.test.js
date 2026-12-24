import { consolidate } from "../scripts/consolidate.js";
// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { datasets } from "../src/research/datasets.js";
import { identify, metadata, serialize } from "../src/research/export.js";
import { matrix } from "../src/research/runner.js";
import { ttfrMetadata, ttfrPlan } from "../src/research/ttfr.js";
import {
    inspectSeries,
    saveSeries,
    readSeries,
    savedIds,
    removeSeries,
    verifyDownloads
} from "../src/research/collection.js";

function fixture(b = false, alias = "phone-01") {
    const config = {
        datasetIds: ["D1"],
        modes: ["client", "server"],
        operations: ["eda"],
        warmups: 1,
        repetitions: 1
    };
    const experiment = identify(alias);
    const ref = datasets[0];
    const info = {
        datasetId: ref.id,
        datasetChecksum: ref.sha256,
        rowCount: ref.rowCount,
        customerCount: ref.eligibleCustomers,
        calendarDays: ref.calendarDays
    };
    const meta = (b ? ttfrMetadata : metadata)(
        experiment,
        config,
        [{ info, rows: ["private"] }],
        false
    );
    const records = (b ? ttfrPlan : matrix)(config).map((step) => ({
        ...experiment,
        experimentType: meta.experiment,
        cacheHit: null,
        exportVersion: 2,
        ...info,
        ...step,
        runId: crypto.randomUUID(),
        timestampUtc: meta.startedUtc,
        status: "success",
        errorCategory: null,
        ...(b
            ? {
                  selectedFirstKpi: "Total Sales",
                  ttfrMs: 123,
                  operationComputeMs: null,
                  computationMs: null,
                  operationLatencyMs: null,
                  preparationMs: null,
                  requestBytes: null,
                  consistencyStatus: null
              }
            : {
                  operationComputeMs: 1,
                  ttfrMs: null,
                  selectedFirstKpi: null,
                  operationLatencyMs: 2,
                  preparationMs: step.mode === "server" ? 0 : null,
                  requestBytes: step.mode === "server" ? 100 : null,
                  edaMs: step.mode === "server" ? 1 : null,
                  totalMs: step.mode === "server" ? 2 : null,
                  computationMs: step.mode === "client" ? 1 : null,
                  totalTimeMs: step.mode === "client" ? 2 : null,
                  forecastMs: null,
                  segmentationMs: null,
                  timingUnavailable: false,
                  consistencyStatus: "passed"
              })
    }));
    return {
        records,
        meta: { ...meta, planned: 4, outcome: "Complete", endedUtc: meta.startedUtc }
    };
}

it.each([false, true])(
    "checks downloaded triplets and rejects mixed files (TTFR %s)",
    async (b) => {
        const { records, meta } = fixture(b);
        const files = ["metadata", "csv", "json"].map((kind) => ({
            text: async () => serialize(kind, records, meta)
        }));
        expect(await verifyDownloads(files)).toMatchObject({ ready: true, count: 4 });
        files[1] = { text: async () => "wrong" };
        await expect(verifyDownloads(files)).rejects.toThrow("CSV");
        records[1].runId = records[0].runId;
        expect(() => inspectSeries(records, meta)).toThrow("duplicate");
    }
);

it("flags missing timings, unconfirmed pairs and wrong fixture identity", () => {
    const { records, meta } = fixture();
    records[0].operationComputeMs = null;
    records[2].consistencyStatus = "failed";
    expect(inspectSeries(records, meta)).toMatchObject({
        ready: false,
        timingIssues: 1,
        comparisonIssues: 2
    });
    meta.datasets[0].datasetChecksum = "wrong";
    expect(() => inspectSeries(records, meta)).toThrow("manifest");
});

it("retains separate checkpoints and preserves the last good prefix after quota failure", () => {
    const { records, meta } = fixture(true);
    const other = fixture();
    saveSeries(other.records, other.meta);
    saveSeries(records.slice(0, 2), { ...meta, outcome: "Interrupted", endedUtc: null });
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
        throw Error("quota");
    });
    try {
        expect(() => saveSeries(records, meta)).toThrow("quota");
    } finally {
        write.mockRestore();
    }
    const snapshot = readSeries(meta.experimentId);
    expect(snapshot.records).toEqual(records.slice(0, 2));
    expect(inspectSeries(snapshot.records, snapshot.meta).ready).toBe(false);
    expect(JSON.stringify(snapshot)).not.toContain("private");
    removeSeries(meta.experimentId);
    expect(savedIds()).toEqual([other.meta.experimentId]);
    removeSeries(other.meta.experimentId);
});

function exported({ records, meta }) {
    return { records, meta: JSON.parse(serialize("metadata", records, meta)) };
}
it.each([true, false])("accepts legacy exports and verifies v2 identity (B %s)", (b) => {
    const pair = fixture(b);
    const { records, meta } = pair;
    expect(meta).toMatchObject({
        exportVersion: 2,
        protocolStatus: "draft",
        protocolVersion: "1.0-draft"
    });
    expect(meta.warnings.join(" ")).toContain("Draft");
    expect(() => inspectSeries(records, { ...meta, protocolVersion: "approved" })).toThrow();
    expect(() => inspectSeries(records, { ...meta, exportVersion: 3 })).toThrow();
    expect(() => inspectSeries(records.slice(1), meta)).toThrow();
    delete records[0].experimentType;
    expect(() => inspectSeries(records, meta)).toThrow();

    records[0].experimentType = meta.experiment;
    meta.protocolVersion = b ? "stage5-v1" : "stage4-v1";
    delete meta.environment.manual;
    delete meta.cachePolicy;
    for (const row of records) {
        delete row.cacheHit;
        for (const k of b
            ? [
                  "operationComputeMs",
                  "computationMs",
                  "operationLatencyMs",
                  "preparationMs",
                  "requestBytes",
                  "consistencyStatus"
              ]
            : ["ttfrMs", "selectedFirstKpi"])
            delete row[k];
    }
    expect(consolidate([exported(pair)]).summary.checksPassed).toBe(true);
    for (const row of records) {
        delete row.experimentType;
        delete row.exportVersion;
    }
    for (const key of [
        "experimentType",
        "protocolStatus",
        "frontendDirty",
        "buildMode",
        "production",
        "warnings",
        "warmupPolicy"
    ])
        delete meta[key];
    meta.exportVersion = 1;
    expect(consolidate([exported(pair)]).summary.checksPassed).toBe(true);
});
it("combines laptop and phone and checks overlapping paused and final files in either order", () => {
    const laptop = exported(fixture(false, "laptop"));
    const phone = exported(fixture(true));
    const paused = exported({
        records: phone.records.slice(0, 2),
        meta: { ...phone.meta, outcome: "Interrupted", endedUtc: null }
    });
    expect(consolidate([paused]).summary.series[0]).toMatchObject({ ready: false, missing: 2 });
    for (const pairs of [
        [paused, laptop, phone],
        [phone, laptop, paused]
    ]) {
        const result = consolidate(pairs);
        expect(result.summary).toMatchObject({
            attempts: 8,
            warmups: 4,
            measured: 4,
            checksPassed: true,
            duplicates: paused.records.map((r) => r.runId)
        });
        expect(result.measured.every((r) => !r.isWarmup)).toBe(true);
        expect(result.warmups.every((r) => r.isWarmup)).toBe(true);
    }
    const conflict = JSON.parse(JSON.stringify(paused));
    conflict.records[0].ttfrMs++;
    expect(() => consolidate([phone, conflict])).toThrow("Conflicting runId");
    phone.meta.summary.measured++;
    expect(() => consolidate([phone])).toThrow("summary");
});
it.each(["Stopped", "Failed"])("retains %s observations and error details", (outcome) => {
    const { records, meta } = fixture(true);
    const last = records[2];
    const stopped = outcome === "Stopped";
    Object.assign(last, {
        status: stopped ? "incomplete" : "failed",
        errorCategory: stopped ? "cancelled" : "execution",
        ttfrMs: null
    });
    const pair = exported({ records: records.slice(0, 3), meta: { ...meta, outcome } });
    const result = consolidate([pair]);
    expect(result.measured).toEqual([last]);
    expect(result.summary.checksPassed).toBe(false);
});
it("checks timing nullability, raw fields, device and comparison status", () => {
    const { records, meta } = fixture();
    for (const patch of [
        { preparationMs: 0 },
        { requestBytes: 0 },
        { operationLatencyMs: Infinity },
        { operationComputeMs: -1 },
        { totalTimeMs: null },
        { edaMs: 0 }
    ]) {
        expect(
            inspectSeries([{ ...records[0], ...patch }, ...records.slice(1)], meta).timingIssues
        ).toBe(1);
    }
    expect(() => inspectSeries(records, { ...meta, deviceId: "other" })).toThrow();
    delete records[0].consistencyStatus;
    expect(() => inspectSeries(records, meta)).toThrow("consistency");
    const b = fixture(true);
    for (const x of [null, 0, 90000]) {
        b.records[0].ttfrMs = x;
        expect(inspectSeries(b.records, b.meta).ready).toBe(false);
    }
});

it.each([false, true])(
    "records only explicit manual environment fields for draft exports (B %s)",
    (b) => {
        const { records, meta } = fixture(b);
        const input = {
            deviceModel: "  Model X ",
            ram: "8 GB",
            processor: " ",
            network: "Wi-Fi",
            nodeVersion: "22",
            hosting: "Render",
            region: "EU",
            serialNumber: "secret"
        };
        const result = (b ? ttfrMetadata : metadata)(
            identify("test"),
            meta.config,
            [],
            false,
            "Android Chrome/123.0 private",
            input
        );
        expect(result.environment).toMatchObject({
            browser: "Chrome/123",
            os: "Android",
            manual: {
                deviceModel: "Model X",
                ram: "8 GB",
                processor: null,
                network: "Wi-Fi",
                nodeVersion: "22",
                hosting: "Render",
                region: "EU",
                browserVersion: null
            }
        });
        expect(result.warnings).toContain("Unknown processor");
        expect(JSON.stringify(result)).not.toMatch(/secret|private/);
        expect(result.cachePolicy).toBeTruthy();
        if (result.frontendDirty !== false)
            expect(result.warnings.join(" ")).toMatch(/Dirty frontend|Unknown frontend worktree/);
        delete meta.environment.manual.ram;
        expect(() => inspectSeries(records, meta)).toThrow("environment");
    }
);
it.each([false, true])("requires null cache and inapplicable fields (B %s)", (b) => {
    const { records, meta } = fixture(b);
    for (const x of [true, false, undefined]) {
        records[0].cacheHit = x;
        expect(() => inspectSeries(records, meta)).toThrow("cache");
    }
    records[0].cacheHit = null;
    records[0][b ? "operationComputeMs" : "ttfrMs"] = 0;
    expect(() => inspectSeries(records, meta)).toThrow("inapplicable");
});
it("reports late client and server successes without dropping them", () => {
    const pair = fixture();
    pair.records[0].operationLatencyMs = 89999.9;
    pair.records[2].operationLatencyMs = 90000;
    pair.records[3].operationLatencyMs = 90001;
    const result = consolidate([exported(pair)]);
    expect(result.summary.series[0]).toMatchObject({
        deadlineOrders: [3, 4],
        timingIssues: 2,
        ready: false
    });
    expect(result.measured).toHaveLength(2);
});
