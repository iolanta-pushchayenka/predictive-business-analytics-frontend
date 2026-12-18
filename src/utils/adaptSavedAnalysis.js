// A history entry may contain only metadata or timing information.
function savedResult(value) {
    return value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length
        ? value
        : null;
}

// formatMoney accepts decimal strings (up to six fractional digits) or null.
function moneyValue(value) {
    const decimal = typeof value === "number" ? String(value) : value;
    return typeof decimal === "string" && /^-?\d+(?:\.\d{1,6})?$/.test(decimal) ? decimal : null;
}

export function adaptSavedAnalysis(detail) {
    const results = detail?.results;
    const savedEda = savedResult(results?.eda?.eda);
    const eda = savedEda && {
        ...savedEda,
        totalRevenue: moneyValue(savedEda.totalRevenue),
        averageOrderValue: moneyValue(savedEda.averageOrderValue)
    };
    const forecast = savedResult(results?.forecast?.forecast);
    const segmentation = savedResult(results?.segmentation?.segmentation);

    const historicalPoints = Array.isArray(eda?.dailySales)
        ? eda.dailySales.map(({ date, revenue }) => ({ date, dailyRevenue: revenue }))
        : [];

    const availableTabs = [];
    if (eda) availableTabs.push("eda");
    if (forecast) availableTabs.push("forecasts");
    if (segmentation) availableTabs.push("segmentation");

    return {
        metadata: detail?.analysis ?? null,
        eda,
        forecast,
        segmentation,
        historicalPoints,
        availableTabs
    };
}
