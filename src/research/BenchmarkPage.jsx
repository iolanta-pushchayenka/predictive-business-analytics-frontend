import { environmentFields, fieldLimit, protocolVersion } from "./protocol.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useAnalysisWorker } from "../hooks/useAnalysisWorker.js";
import { loadDatasets } from "./datasets.js";
import { identify, metadata, download } from "./export.js";
import { matrix, execute, summary, operations, modes } from "./runner.js";
import "./benchmark.css";
import TrialView from "./TrialView.jsx";
import { executeTtfr, ttfrPlan, ttfrMetadata } from "./ttfr.js";
import { savedIds, readSeries, saveSeries, removeSeries, verifyDownloads } from "./collection.js";

function Choices({ title, items, value, change }) {
    return (
        <div>
            <strong>{title}</strong>
            <div className="bench-row">
                {items.map((item) => (
                    <label key={item}>
                        <input
                            type="checkbox"
                            checked={value.includes(item)}
                            onChange={(e) =>
                                change(
                                    e.target.checked
                                        ? [...value, item]
                                        : value.filter((x) => x !== item)
                                )
                            }
                        />
                        {item}
                    </label>
                ))}
            </div>
        </div>
    );
}

export default function BenchmarkPage() {
    const { token, initializing } = useAuth();
    const { runTask, cancelAll } = useAnalysisWorker();
    const [files, setFiles] = useState([]);
    const [manifest, setManifest] = useState();
    const [datasets, setDatasets] = useState([]);
    const [config, setConfig] = useState({
        datasetIds: [],
        operations,
        modes,
        warmups: 2,
        repetitions: 5
    });
    const [researcher, setResearcher] = useState({});
    const [device, setDevice] = useState("");
    const [phase, setPhase] = useState("Ready");
    const [error, setError] = useState("");
    const [records, setRecords] = useState([]);
    const [meta, setMeta] = useState(null);
    const [saved, setSaved] = useState(() => {
        try {
            return savedIds();
        } catch {
            return null;
        }
    });
    const [unsaved, setUnsaved] = useState(false);
    const [verification, setVerification] = useState("");
    const [checking, setChecking] = useState(false);
    async function check(event) {
        const files = [...event.target.files];
        event.target.value = "";
        setChecking(true);
        try {
            const r = await verifyDownloads(files);
            setVerification(
                `Files agree for ${r.experimentId}. ${r.outcome}, ${r.count}/${r.planned} attempts. ` +
                    r.warnings.join(" ") +
                    " " +
                    (r.ready
                        ? "All planned checks passed."
                        : `Review required. Timing issues on ${r.timingIssues} attempts, including ${r.deadlineOrders.length} late successes. Unconfirmed comparisons on ${r.comparisonIssues} attempts.`)
            );
        } catch (e) {
            setVerification(
                "Verification failed. " +
                    (e instanceof SyntaxError || e instanceof TypeError
                        ? "Invalid export format."
                        : e.message)
            );
        } finally {
            setChecking(false);
        }
    }
    function canReplace() {
        return (
            !unsaved ||
            window.confirm("Replace results that could not be saved? Export them first.")
        );
    }
    function restore(id) {
        if (!canReplace()) return;
        try {
            const snapshot = readSeries(id);
            setRecords(snapshot.records);
            setMeta(snapshot.meta);
            setPhase("Recovered");
            setUnsaved(false);
            setError("");
        } catch {
            setError("Cannot recover this checkpoint. It may be damaged or unavailable.");
        }
    }
    function discard(id) {
        if (!window.confirm("Delete this local checkpoint? Verify your exports first.")) return;
        try {
            removeSeries(id);
            setSaved((ids) => ids.filter((key) => key !== id));
            if (meta?.experimentId === id && !unsaved) {
                setRecords([]);
                setMeta(null);
                setPhase("Ready");
            }
        } catch {
            setError("Could not delete the checkpoint.");
        }
    }
    const stop = useRef(false);
    const pause = useRef(false);
    const resume = useRef(null);
    const paused = phase === "Paused";
    function release() {
        pause.current = false;
        resume.current?.();
        resume.current = null;
    }
    const current = useRef(null);
    const [trial, setTrial] = useState(null);
    const [ttfr, setTtfr] = useState(false);
    useEffect(
        () => () => {
            stop.current = true;
            release();
            current.current?.finish("unmounted");
        },
        []
    );
    const running = paused || phase === "Pausing" || phase === "Running" || phase === "Stopping";
    const busy = running || phase === "Validating" || checking;
    const validCounts =
        Number.isInteger(config.warmups) &&
        config.warmups >= 0 &&
        config.warmups <= 100 &&
        Number.isInteger(config.repetitions) &&
        config.repetitions >= 1 &&
        config.repetitions <= 100;
    const plan = useMemo(
        () => (validCounts ? (ttfr ? ttfrPlan : matrix)(config) : []),
        [config, validCounts, ttfr]
    );
    const server = config.modes.includes("server");
    const counts = summary(records);
    const last = records.at(-1);
    const change = (key, value) => setConfig({ ...config, [key]: value });

    function invalidate() {
        setDatasets([]);
        change("datasetIds", []);
        setError("");
    }
    async function validate() {
        invalidate();
        setPhase("Validating");
        try {
            const loaded = await loadDatasets(files, manifest, runTask);
            setDatasets(loaded);
            change(
                "datasetIds",
                loaded.map((d) => d.info.datasetId)
            );
        } catch (e) {
            setError(e instanceof SyntaxError ? "Invalid manifest JSON." : e.message);
        } finally {
            setPhase("Ready");
        }
    }
    async function start() {
        if (!canReplace()) return;
        if (
            records.length &&
            !unsaved &&
            !window.confirm(
                "Start a new series? Export first. Previous results remain in Local checkpoints."
            )
        )
            return;
        pause.current = false;
        stop.current = false;
        setError("");
        setRecords([]);
        setPhase("Running");
        const experiment = identify(device);
        const snapshot = (ttfr ? ttfrMetadata : metadata)(
            experiment,
            config,
            datasets,
            !!manifest,
            undefined,
            researcher
        );
        snapshot.planned = plan.length;
        snapshot.outcome = "Interrupted";
        let latest = [];
        function checkpoint(next, details) {
            latest = next;
            setRecords(next);
            try {
                saveSeries(next, details);
                setUnsaved(false);
                setSaved((ids) =>
                    ids?.includes(experiment.experimentId)
                        ? ids
                        : [experiment.experimentId, ...(ids ?? [])]
                );
            } catch {
                setUnsaved(true);
                stop.current = true;
            }
        }
        setMeta(snapshot);
        checkpoint([], snapshot);
        if (stop.current) {
            setPhase("Failed");
            setError(
                "Cannot start without checkpoint storage. Free browser storage or enable site data."
            );
            return;
        }
        let outcome = "Failed";
        try {
            const attempts = await (ttfr ? executeTtfr : execute)(plan, datasets, experiment, {
                token,
                runTask,
                cancelAll,
                shouldStop: () => stop.current,
                betweenAttempts(count) {
                    if (
                        !pause.current ||
                        stop.current ||
                        count === plan.length ||
                        count % config.modes.length
                    )
                        return;
                    setPhase("Paused");
                    return new Promise((resolve) => {
                        resume.current = resolve;
                    });
                },
                mount: (value) => {
                    current.current = value;
                    setTrial(value);
                },
                progress: (next) => checkpoint(next, snapshot)
            });
            if (stop.current && ttfr) outcome = "Stopped";
            else if (attempts.at(-1)?.errorCategory)
                setError(
                    "Series halted: " +
                        attempts.at(-1).errorCategory +
                        (ttfr && server
                            ? ". Confirm server work has ended before restarting."
                            : ". Check the environment before restarting.")
                );
            else outcome = attempts.length === plan.length ? "Complete" : "Stopped";
        } catch {
            setError("Runner interrupted. Export the available records.");
        } finally {
            setPhase(outcome);
            const finalMeta = {
                ...snapshot,
                outcome,
                endedUtc: new Date().toISOString(),
                planned: plan.length
            };
            setMeta(finalMeta);
            checkpoint(latest, finalMeta);
        }
    }

    if (trial)
        return (
            <TrialView
                pause={() => {
                    pause.current = true;
                }}
                key={trial.record.runId}
                trial={trial}
                settled={last?.runId === trial.record.runId}
                stop={() => {
                    stop.current = true;
                    setPhase("Stopping");
                    trial.finish("cancelled");
                }}
            />
        );
    return (
        <main className="benchmark">
            <header>
                <small>RESEARCH ONLY · {protocolVersion}</small>
                <h1>Analytics benchmark</h1>
                <p>
                    {ttfr
                        ? "Continue to visible Total Sales. The trial uses automatic segmentation and a 90 s timeout. Stop waits for outstanding requests."
                        : "One operation at a time."}{" "}
                    Keep this tab active. Pause after a mode group to export a partial snapshot
                    marked Interrupted, then resume. Export before leaving or starting another
                    series.
                </p>
            </header>
            <fieldset disabled={busy}>
                <h2>Local checkpoints</h2>
                <p>
                    Each settled attempt is saved in this browser. Recover for export only. Use one
                    tab and confirm server work has ended before restarting an interrupted series.
                </p>
                {saved === null && <p role="alert">Browser storage unavailable.</p>}
                {unsaved && (
                    <p role="alert">
                        Checkpoint failed. Export available results before leaving. The saved copy
                        may be stale.
                    </p>
                )}
                {saved?.length === 0 && <p>No saved series.</p>}
                {saved?.map((id) => (
                    <div key={id} className="bench-row">
                        <button onClick={() => restore(id)}>Recover {id}</button>
                        <button onClick={() => discard(id)}>Delete checkpoint</button>
                    </div>
                ))}
            </fieldset>
            <fieldset disabled={busy}>
                <h2>1. Verify synthetic data</h2>
                <label>
                    D1.csv – D5.csv
                    <input
                        type="file"
                        multiple
                        accept=".csv"
                        onChange={(e) => {
                            invalidate();
                            setFiles([...e.target.files]);
                        }}
                    />
                </label>
                <label>
                    Optional synthetic-manifest.json
                    <input
                        type="file"
                        accept=".json"
                        onChange={(e) => {
                            invalidate();
                            setManifest(e.target.files[0]);
                        }}
                    />
                </label>
                <button disabled={!files.length} onClick={validate}>
                    Validate files
                </button>
                {datasets.map(({ info: d }) => (
                    <details key={d.datasetId}>
                        <summary>
                            {d.filename} · {d.validRows}/{d.rowCount} valid rows · SHA-256 verified
                            · All operations eligible
                        </summary>
                        <p>
                            {d.csvBytes} bytes · {d.customerCount} eligible customers ·{" "}
                            {d.startDate} – {d.endDate} ({d.calendarDays} days)
                        </p>
                        <code>{d.datasetChecksum}</code>
                        {Object.entries(d.eligibility).map(([name, status]) => (
                            <div key={name}>
                                {name} · {status}
                            </div>
                        ))}
                    </details>
                ))}
            </fieldset>
            <fieldset disabled={busy}>
                <h2>2. Configure runs</h2>
                <label>
                    Experiment{" "}
                    <select
                        value={ttfr ? "B" : "A"}
                        onChange={(e) => setTtfr(e.target.value === "B")}
                    >
                        <option value="A">A - Isolated operations</option>
                        <option value="B">B - Time to First Result (TTFR)</option>
                    </select>
                </label>
                <label>
                    Device alias (changing it clears manual environment fields)
                    <input
                        placeholder="phone-01"
                        value={device}
                        onChange={(e) => {
                            setDevice(e.target.value);
                            setResearcher({});
                        }}
                        maxLength={40}
                    />
                </label>
                <details>
                    <summary>Research environment (manual, saved with metadata)</summary>
                    <p>
                        Enter non-identifying details only. Omit serial numbers, network names, IP
                        addresses, accounts and credentials. Leave unknown values blank.
                    </p>
                    {Object.entries(environmentFields).map(([key, title]) => (
                        <label key={key}>
                            {title}
                            <input
                                autoComplete="off"
                                maxLength={fieldLimit}
                                value={researcher[key] ?? ""}
                                onChange={(event) =>
                                    setResearcher({ ...researcher, [key]: event.target.value })
                                }
                            />
                        </label>
                    ))}
                </details>
                <Choices
                    title="Datasets"
                    items={datasets.map((d) => d.info.datasetId)}
                    value={config.datasetIds}
                    change={(v) => change("datasetIds", v)}
                />
                {!ttfr && (
                    <Choices
                        title="Operations"
                        items={operations}
                        value={config.operations}
                        change={(v) => change("operations", v)}
                    />
                )}
                <Choices
                    title="Modes"
                    items={modes}
                    value={config.modes}
                    change={(v) => change("modes", v)}
                />
                {!ttfr && <p>Manual K = 3 · Seed 42 · 100 iterations maximum · Tolerance 1e-6</p>}
                <div className="bench-row">
                    {["warmups", "repetitions"].map((key) => (
                        <label key={key}>
                            {key === "warmups" ? "Warm-ups" : "Measured repetitions"}
                            <input
                                type="number"
                                min={key === "warmups" ? 0 : 1}
                                max="100"
                                value={config[key]}
                                onChange={(e) =>
                                    change(key, e.target.value === "" ? "" : Number(e.target.value))
                                }
                            />
                        </label>
                    ))}
                </div>
                {server && (
                    <p>
                        {token
                            ? "Server mode sends verified synthetic rows to the configured API without a history session."
                            : "Sign in first for Server mode, or select Client only."}
                    </p>
                )}
                {(!meta?.frontendCommit || !meta?.backendCommit) && (
                    <small>Draft protocol. Unknown commits export as null.</small>
                )}
            </fieldset>
            <section>
                <h2>3. Run series</h2>
                <p>
                    {plan.filter((s) => !s.isWarmup).length} measured +{" "}
                    {plan.filter((s) => s.isWarmup).length} warm-ups = {plan.length} attempts
                </p>
                <div className="bench-row">
                    <button
                        disabled={
                            busy ||
                            !plan.length ||
                            !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(device) ||
                            (server && (initializing || !token))
                        }
                        onClick={start}
                    >
                        Start
                    </button>
                    <button
                        disabled={phase !== "Running" && !paused}
                        onClick={() => {
                            if (paused) {
                                setPhase("Running");
                                release();
                            } else {
                                pause.current = true;
                                setPhase("Pausing");
                            }
                        }}
                    >
                        {paused ? "Resume" : "Pause after mode group"}
                    </button>
                    <button
                        disabled={!running || phase === "Stopping"}
                        onClick={() => {
                            stop.current = true;
                            release();
                            setPhase("Stopping");
                        }}
                    >
                        Stop after current attempt
                    </button>
                </div>
                <p role="status">
                    {phase}{" "}
                    {running &&
                        plan[records.length] &&
                        " · " +
                            (plan[records.length].isWarmup ? "Warm-up" : "Measured") +
                            " · " +
                            plan[records.length].datasetId +
                            " / " +
                            plan[records.length].operation +
                            " / " +
                            plan[records.length].mode}
                </p>
                {error && <p role="alert">{error}</p>}
                {meta && (
                    <>
                        <small>
                            Experiment {meta.experiment} · Series {meta.experimentId} ·{" "}
                            {meta.deviceId} · {running ? phase : meta.outcome} · {meta.startedUtc}
                        </small>
                        {meta.warnings?.map((w) => (
                            <p key={w}>{w}</p>
                        ))}
                        <progress value={records.length} max={meta.planned ?? plan.length} />
                        <p>
                            {records.length} attempts · {counts.warmups} warm-ups ·{" "}
                            {counts.successful}/{counts.measured} measured successes ·{" "}
                            {counts.failed} failed · {counts.incomplete} incomplete ·{" "}
                            {meta.planned - records.length} remaining
                        </p>
                        {last && (
                            <p>
                                Last: {last.datasetId} / {last.operation} / {last.mode} ·{" "}
                                {last.status} ·{" "}
                                {last.operation === "ttfr"
                                    ? last.ttfrMs === null
                                        ? last.errorCategory
                                        : last.ttfrMs.toFixed(2) + " ms"
                                    : "consistency " + last.consistencyStatus}
                            </p>
                        )}
                        {meta.experiment === "A" && (
                            <p>
                                {counts.mismatches} measured records in mismatched pairs ·{" "}
                                {counts.missing} measured records missing expected timings
                            </p>
                        )}
                        {records.some((r) => r.timingUnavailable) && (
                            <p role="alert">
                                Timing fields missing or invalid (including warm-ups):{" "}
                                {[
                                    ...new Set(
                                        records
                                            .filter((r) => r.timingUnavailable)
                                            .map((r) => r.mode + " / " + r.operation)
                                    )
                                ].join(", ")}
                                . Check the deployed build.
                            </p>
                        )}
                        <div className="bench-row">
                            {["json", "csv", "metadata"].map((kind) => (
                                <button
                                    key={kind}
                                    disabled={(busy && !paused) || !records.length}
                                    onClick={() => {
                                        try {
                                            download(kind, records, meta);
                                        } catch {
                                            setError("Export failed. Retry in this browser.");
                                        }
                                    }}
                                >
                                    Export {kind.toUpperCase()}
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </section>
            <section>
                <h2>4. Verify downloads</h2>
                <label>
                    Select records JSON, CSV and metadata JSON from one series. Files stay on this
                    device.
                    <input
                        type="file"
                        multiple
                        accept=".csv,.json"
                        disabled={busy}
                        onChange={check}
                    />
                </label>
                <p role="status">{checking ? "Checking files…" : verification}</p>
            </section>
        </main>
    );
}
