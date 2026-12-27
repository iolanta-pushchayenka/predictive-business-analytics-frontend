import { inapplicable } from "./protocol.js";
import { formats, mapping } from "./datasets.js";
import { deadlineMs } from "./runner.js";
import { metadata } from "./export.js";

export { ttfrPlan } from "./plan.js";
export function ttfrMetadata(experiment, config, datasets, imported, userAgent, researcher) {
    const meta = metadata(
        experiment,
        { ...config, operations: ["ttfr"] },
        datasets,
        imported,
        userAgent,
        researcher
    );
    delete meta.tolerance;
    return {
        ...meta,
        experiment: "B",
        experimentType: "B",
        cachePolicy:
            "Fresh workspace and segmentation cache per trial. No end-to-end cache evidence.",
        options: { mode: "auto", seed: 42 },
        selectedFirstKpi: "Total Sales",
        observation: "Continue click to visible value at or after second animation frame",
        serverHistory: false,
        worker: "One prepared Worker reused. Fresh mounted pages per attempt."
    };
}

function visible(node) {
    if (
        !node.isConnected ||
        document.visibilityState !== "visible" ||
        !/^-?\d{1,3}(,\d{3})*\.\d{2}$/.test(node.textContent)
    )
        return false;
    if (
        node.checkVisibility &&
        !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
        return false;
    const rect = node.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
        y = rect.top + rect.height / 2;
    return (
        rect.width > 0 &&
        rect.height > 0 &&
        x >= 0 &&
        y >= 0 &&
        x < innerWidth &&
        y < innerHeight &&
        document.elementFromPoint(x, y) === node
    );
}

// Separate the observation from the barrier for outstanding analytical work.
export function createTrial(step, dataset, experiment, { runTask, cancelAll, progress }) {
    const { datasetChecksum, rowCount, customerCount, calendarDays } = dataset.info;
    const record = {
        ...experiment,
        experimentType: "B",
        exportVersion: 2,
        cacheHit: null,
        ...inapplicable.B,
        ...step,
        datasetChecksum,
        rowCount,
        customerCount,
        calendarDays,
        runId: crypto.randomUUID(),
        timestampUtc: new Date().toISOString(),
        selectedFirstKpi: "Total Sales",
        ttfrMs: null,
        status: "incomplete",
        errorCategory: null
    };
    const pending = new Set();
    let start = null,
        closed = false,
        timer,
        resolve;
    const done = new Promise((r) => {
        resolve = r;
    });
    function finish(errorCategory) {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", visibility);
        record.errorCategory = errorCategory;
        record.status =
            !errorCategory && record.ttfrMs > 0
                ? "success"
                : ["timeout", "cancelled", "hidden", "unmounted"].includes(errorCategory)
                  ? "incomplete"
                  : "failed";
        if (errorCategory && errorCategory !== "unmounted") cancelAll();
        progress(record);
        // Keep the series locked until even requests already sent to Node settle.
        Promise.allSettled([...pending]).then(() => resolve(record));
    }
    function visibility() {
        if (document.visibilityState !== "visible") finish("hidden");
    }
    function deadline() {
        finish("timeout");
    }
    timer = setTimeout(deadline, deadlineMs);
    document.addEventListener("visibilitychange", visibility);
    const trial = {
        record,
        done,
        finish: (category) => finish(category || "missing_result"),
        continueRef: { current: null },
        continueToAnalysis(navigate) {
            if (trial.begin())
                navigate("/research/benchmark", {
                    replace: true,
                    state: { analysisRun: record.runId }
                });
        },
        begin() {
            if (start !== null || closed) return false;
            start = performance.now();
            record.timestampUtc = new Date().toISOString();
            clearTimeout(timer);
            timer = setTimeout(deadline, deadlineMs);
            visibility();
            return !closed;
        },
        // React development StrictMode replays mount effects. Skip the discarded setup.
        launch(active, execute) {
            const task = Promise.resolve().then(() => {
                if (!closed && active()) return execute();
            });
            pending.add(task);
            task.then(
                () => pending.delete(task),
                () => finish("execution")
            );
        },
        valueRef(node) {
            if (!node || closed || start === null || record.ttfrMs !== null) return;
            let frame;
            function observe() {
                if (closed || record.ttfrMs !== null) return;
                if (!visible(node)) {
                    frame = requestAnimationFrame(observe);
                    return;
                }
                const elapsed = performance.now() - start;
                if (elapsed >= deadlineMs) deadline();
                else if (Number.isFinite(elapsed) && elapsed > 0) {
                    record.ttfrMs = elapsed;
                    // Freeze TTFR immediately. Require a clean workload before another attempt.
                    Promise.allSettled([...pending]).then(() => finish(null));
                } else finish("clock");
            }
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(observe);
            });
            return () => cancelAnimationFrame(frame);
        }
    };
    trial.upload = {
        currentStep: 4,
        validationResult: dataset.validation,
        columns: dataset.columns,
        fullRows: dataset.rows,
        confirmedMapping: mapping,
        formats,
        processingMode: step.mode,
        analysisVersion: record.runId,
        file: { name: dataset.info.filename },
        trial,
        runTask: (...args) =>
            closed && record.errorCategory
                ? Promise.reject(new DOMException("Stopped", "AbortError"))
                : runTask(...args)
    };
    return trial;
}

export async function executeTtfr(plan, datasets, experiment, services) {
    if (plan.some((step) => step.mode === "server") && !services.token)
        throw new Error("Sign in for Server mode.");
    const records = [];
    for (const step of plan) {
        if (services.shouldStop()) break;
        const dataset = datasets.find((d) => d.info.datasetId === step.datasetId);
        const trial = createTrial(step, dataset, experiment, {
            ...services,
            progress: (record) => {
                records.push(record);
                services.progress([...records]);
            }
        });
        services.mount(trial);
        const record = await trial.done;
        services.mount(null);
        if (record.status !== "success") break;
        if (services.betweenAttempts) await services.betweenAttempts(records.length);
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return records;
}
