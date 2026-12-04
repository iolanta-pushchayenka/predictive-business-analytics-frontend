/**
 * Aggregate normalized sales records into daily revenue points.
 * Missing dates are not filled with zero revenue.
 */
export function buildDailyRevenue(rows) {
    const dailyTotals = new Map();

    for (const row of rows) {
        const date = row.date;
        const amount = Number(row.amount);

        if (
            typeof date !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            row.amount === null ||
            row.amount === undefined ||
            row.amount === "" ||
            !Number.isFinite(amount)
        ) {
            throw new Error("Invalid normalized sales record.");
        }

        dailyTotals.set(date, (dailyTotals.get(date) ?? 0) + amount);
    }

    return [...dailyTotals.entries()]
        .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
        .map(([date, dailyRevenue]) => ({
            date,
            dailyRevenue
        }));
}
