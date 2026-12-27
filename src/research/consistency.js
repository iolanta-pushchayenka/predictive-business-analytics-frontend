export const tolerance = { absolute: 1e-8, relative: 1e-6 };

function equal(a, b) {
    if (typeof a === "number" || typeof b === "number") {
        return (
            Number.isFinite(a) &&
            Number.isFinite(b) &&
            Math.abs(a - b) <=
                Math.max(
                    tolerance.absolute,
                    tolerance.relative * Math.max(Math.abs(a), Math.abs(b))
                )
        );
    }
    if (a === b) return true;
    if (
        !a ||
        !b ||
        typeof a !== "object" ||
        typeof b !== "object" ||
        Array.isArray(a) !== Array.isArray(b)
    )
        return false;
    return (
        Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
    );
}

// Compare decimal amounts exactly, allowing insignificant trailing zeros.
function money(value) {
    const text = String(value);
    if (!/^-?\d+(\.\d+)?$/.test(text)) throw new Error("Missing amount");
    return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

function eda(x) {
    if (!Number.isInteger(x.numberOfOrders) || !Number.isInteger(x.uniqueCustomers)) return null;
    const aggregates = {};
    for (const key of [
        "dailySales",
        "monthlySales",
        "salesByCategory",
        "dailySalesByCategory",
        "monthlySalesByCategory"
    ]) {
        if (!x[key]?.length) return null;
        aggregates[key] = x[key]
            .map(({ date, month, category, revenue }) => {
                if (
                    (key.startsWith("daily") && !date) ||
                    (key.startsWith("monthly") && !month) ||
                    (key.includes("Category") && !category)
                )
                    throw new Error("Missing aggregate key");
                return JSON.stringify([date, month, category, money(revenue)]);
            })
            .sort();
    }
    return {
        aggregates,
        orders: String(x.numberOfOrders),
        customers: String(x.uniqueCustomers),
        total: money(x.totalRevenue),
        average: money(x.averageOrderValue),
        changes: x.monthlyChanges,
        heatmap: x.salesPerformanceHeatmap,
        distribution: x.salesDistribution,
        concentration: x.revenueConcentration,
        correlation: x.correlationAnalysis
    };
}

function forecast(x) {
    const output = {};
    for (const model of ["regression", "naive"]) {
        const points = x.finalForecast?.[model];
        if (
            points?.length !== 7 ||
            !points.every((p) => p.date && Number.isFinite(p.predictedRevenue))
        )
            return null;
        output[model] = points.map((p) => [p.date, p.predictedRevenue]);
        for (const period of ["validation", "test"]) {
            const scores = x.evaluation?.[period]?.[model]?.metrics;
            if (!Number.isFinite(scores?.mae) || !Number.isFinite(scores?.rmse)) return null;
            output[period + model] = [scores.mae, scores.rmse];
        }
    }
    return output;
}

// Canonicalize clusters by member IDs, carrying the corresponding centroid and size.
function segmentation(x) {
    const k = x.settings?.k;
    const { silhouetteScore, inertia } = x.metrics;
    if (
        !Number.isInteger(k) ||
        k < 2 ||
        x.clusterSizes.length !== k ||
        x.centroids.length !== k ||
        !Number.isFinite(silhouetteScore) ||
        !Number.isFinite(inertia)
    )
        return null;
    const members = Array.from({ length: k }, () => []);
    const ids = new Set();
    for (const { customerId, cluster } of x.customers) {
        if (!customerId || ids.has(customerId) || !Number.isInteger(cluster)) return null;
        ids.add(customerId);
        members[cluster].push(customerId);
    }
    const clusters = members
        .map((group, i) => {
            const centroid = x.centroids[i];
            if (
                !group.length ||
                group.length !== x.clusterSizes[i] ||
                centroid.length !== 3 ||
                !centroid.every(Number.isFinite)
            )
                throw new Error("Incomplete cluster");
            return { members: group.sort(), size: String(group.length), centroid };
        })
        .sort((a, b) => a.members[0].localeCompare(b.members[0]));
    return { k: String(k), clusters, silhouetteScore, inertia };
}

export function compareResults(operation, first, second) {
    try {
        const project = { eda, forecast, segmentation }[operation];
        const a = project(first),
            b = project(second);
        if (!a || !b) return "not_evaluated";
        return equal(a, b) ? "passed" : "failed";
    } catch {
        return "not_evaluated";
    }
}
