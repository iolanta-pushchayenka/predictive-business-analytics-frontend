// Combine heatmap observations across years using observed-day counts.
export function aggregateHeatmap(data, selectedYear) {
    const groups = new Map();

    for (const point of data) {
        if (selectedYear !== "all" && String(point.year) !== selectedYear) {
            continue;
        }

        const key = `${point.month}-${point.weekdayIndex}`;

        const existing = groups.get(key) ?? {
            month: point.month,
            weekdayIndex: point.weekdayIndex,
            totalRevenue: 0,
            daysCount: 0
        };

        existing.totalRevenue += point.totalRevenue;
        existing.daysCount += point.daysCount;

        groups.set(key, existing);
    }

    return [...groups.values()].map((item) => ({
        ...item,
        averageRevenue: item.daysCount > 0 ? item.totalRevenue / item.daysCount : 0
    }));
}
