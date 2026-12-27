export const operations = ["eda", "forecast", "segmentation"];
export const modes = ["client", "server"];
export const deadlineMs = 90000;
export function matrix(config) {
    const plan = [];
    for (const datasetId of [...config.datasetIds].sort()) {
        for (const operation of operations.filter((op) => config.operations.includes(op))) {
            const selected = modes.filter((mode) => config.modes.includes(mode));
            for (let i = 0; i < config.warmups + config.repetitions; i++) {
                const isWarmup = i < config.warmups;
                const repetition = i + 1 - (isWarmup ? 0 : config.warmups);
                for (const mode of i % 2 ? [...selected].reverse() : selected) {
                    plan.push({
                        datasetId,
                        operation,
                        mode,
                        repetition,
                        isWarmup,
                        executionOrder: plan.length + 1
                    });
                }
            }
        }
    }
    return plan;
}

export function ttfrPlan(config) {
    return matrix({ ...config, operations: ["eda"] }).map((step) => ({
        ...step,
        operation: "ttfr"
    }));
}

export function summary(records) {
    const measured = records.filter((r) => !r.isWarmup);
    return {
        attempts: records.length,
        failed: measured.filter((r) => r.status === "failed").length,
        incomplete: measured.filter((r) => r.status === "incomplete").length,
        measured: measured.length,
        warmups: records.length - measured.length,
        successful: measured.filter((r) => r.status === "success").length,
        missing: measured.filter((r) => r.timingUnavailable).length,
        mismatches: measured.filter((r) => r.consistencyStatus === "failed").length
    };
}
