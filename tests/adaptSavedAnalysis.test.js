import { describe, expect, it } from "vitest";
import { adaptSavedAnalysis } from "../src/utils/adaptSavedAnalysis.js";
import { formatMoney } from "../src/utils/formatMoney.js";

const analysis = {
    id: "analysis-1",
    resultVersion: 1,
    dataset: { totalRows: 12, minDate: null, maxDate: null }
};
const eda = {
    totalRevenue: 120.125,
    averageOrderValue: 30.03,
    numberOfOrders: 4,
    uniqueCustomers: 3,
    dailySales: [
        { date: "2026-01-01", revenue: 125.125 },
        { date: "2026-01-04", revenue: 0 },
        { date: "2026-01-05", revenue: -5 }
    ],
    monthlySales: [{ month: "2026-01", revenue: 120.125 }],
    salesByCategory: [{ category: "Books", revenue: 120.125 }],
    monthlySalesByCategory: [],
    dailySalesByCategory: [],
    monthlyChanges: { changes: { orders: "+5%" } },
    salesPerformanceHeatmap: [{ year: 2026, month: 1, daysCount: 3 }],
    revenueConcentration: { status: "unavailable" }
};
const forecast = {
    evaluation: {
        test: { regression: { metrics: { mae: 0 } }, naive: { metrics: { mae: 2.7 } } }
    },
    finalForecast: {
        model: { intercept: -2, coefficients: [1, 2] },
        regression: [{ date: "2026-01-06", predictedRevenue: 15.125 }],
        naive: [{ date: "2026-01-06", predictedRevenue: -5 }],
        explainability: {
            featureImportance: { features: [{ feature: "trend", meanAbsoluteShap: 1 }] },
            forecasts: [{ date: "2026-01-06", contributions: [1, -2] }]
        }
    }
};
const segmentation = {
    settings: { mode: "manual", k: 4, seed: 42 },
    metrics: { silhouetteScore: 0.53, converged: true },
    profiles: [{ cluster: 0, label: "Regulars" }],
    customers: [{ customerId: "Customer 1", frequency: 2, recency: 3, monetary: 15, cluster: 0 }],
    evaluation: null
};
const detail = {
    analysis,
    results: { segmentation: { segmentation }, forecast: { forecast }, eda: { eda } }
};

describe("adaptSavedAnalysis", () => {
    it("unwraps the full dashboard in tab order and preserves chart and model data", () => {
        expect(adaptSavedAnalysis(detail)).toEqual({
            metadata: analysis,
            eda: { ...eda, totalRevenue: "120.125", averageOrderValue: "30.03" },
            forecast,
            segmentation,
            historicalPoints: [
                { date: "2026-01-01", dailyRevenue: 125.125 },
                { date: "2026-01-04", dailyRevenue: 0 },
                { date: "2026-01-05", dailyRevenue: -5 }
            ],
            availableTabs: ["eda", "forecasts", "segmentation"]
        });
    });

    it("preserves order, gaps and missing revenue for EDA alone", () => {
        const dailySales = [
            { date: "2026-01-07", revenue: null },
            { date: "2026-01-01", revenue: 0.123456 }
        ];
        const result = adaptSavedAnalysis({ results: { eda: { eda: { dailySales } } } });
        expect(result.availableTabs).toEqual(["eda"]);
        expect(result.historicalPoints).toEqual([
            { date: "2026-01-07", dailyRevenue: null },
            { date: "2026-01-01", dailyRevenue: 0.123456 }
        ]);
        expect(result.eda.totalRevenue).toBeNull();
        expect(result.eda.averageOrderValue).toBeNull();
    });

    it("keeps a standalone forecast without inventing observations", () => {
        const result = adaptSavedAnalysis({ results: { eda: null, forecast: { forecast } } });
        expect(result.availableTabs).toEqual(["forecasts"]);
        expect(result.forecast).toEqual(forecast);
        expect(result.historicalPoints).toEqual([]);
        expect(result.eda).toBeNull();
    });

    it("keeps stored manual K and RFM points for segmentation alone", () => {
        const result = adaptSavedAnalysis({ results: { segmentation: { segmentation } } });
        expect(result.availableTabs).toEqual(["segmentation"]);
        expect(result.segmentation).toEqual(segmentation);
        expect(result.segmentation.settings.k).toBe(4);
        expect(result.forecast).toBeNull();
    });

    it.each([null, {}, { eda: { metrics: {} }, forecast: { forecast: {} }, segmentation: null }])(
        "ignores availability flags without actual results (%j)",
        (results) => {
            const metadata = { ...analysis, availableResults: { eda: true, forecast: true } };
            expect(adaptSavedAnalysis({ analysis: metadata, results })).toEqual({
                metadata,
                eda: null,
                forecast: null,
                segmentation: null,
                historicalPoints: [],
                availableTabs: []
            });
        }
    );

    it.each([
        [0, "0", "0.00"],
        [-12.125, "-12.125", "-12.13"],
        [0.000001, "0.000001", "0.00"],
        ["42.500000", "42.500000", "42.50"],
        [null, null, null]
    ])("adapts both monetary KPIs for formatMoney (%j)", (value, decimal, display) => {
        const kpis = { totalRevenue: value, averageOrderValue: value };
        const result = adaptSavedAnalysis({ results: { eda: { eda: kpis } } });
        for (const key of ["totalRevenue", "averageOrderValue"]) {
            expect(result.eda[key]).toBe(decimal);
            expect(formatMoney(result.eda[key])).toBe(display);
        }
    });

    it("does not mutate the input", () => {
        const input = structuredClone(detail);
        adaptSavedAnalysis(input);
        expect(input).toStrictEqual(detail);
    });
});
