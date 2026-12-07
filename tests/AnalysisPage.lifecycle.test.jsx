// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UploadContext } from "../src/context/UploadContext";
import AnalysisPage from "../src/pages/AnalysisPage.jsx";

import { useAuth } from "../src/hooks/useAuth";
import { useAnalysisExecution } from "../src/hooks/useAnalysisExecution.js";

// Mock authentication without contacting the backend.
vi.mock("../src/hooks/useAuth", () => ({
    useAuth: vi.fn()
}));

// Mock analytical execution to test the page independently.
vi.mock("../src/hooks/useAnalysisExecution.js", () => ({
    useAnalysisExecution: vi.fn()
}));

// Replace tabs with simple buttons for navigation tests.
vi.mock("../src/components/analytics/AnalysisTabs", () => ({
    default: ({ onChange }) => (
        <nav aria-label="Analysis tabs">
            <button type="button" onClick={() => onChange("eda")}>
                EDA
            </button>
            <button type="button" onClick={() => onChange("forecasts")}>
                Forecasts
            </button>
            <button type="button" onClick={() => onChange("segmentation")}>
                Segmentation
            </button>
        </nav>
    )
}));

// Mock visual components that are unrelated to lifecycle behavior.
vi.mock("../src/components/analytics/KpiCard", () => ({
    default: ({ title }) => <div>{title}</div>
}));

vi.mock("../src/components/analytics/SalesDynamicsChart", () => ({
    default: () => <div>Sales Dynamics Chart</div>
}));

vi.mock("../src/components/analytics/SalesByCategoryChart.jsx", () => ({
    default: () => <div>Sales By Category Chart</div>
}));

vi.mock("../src/components/analytics/SalesDistributionChart", () => ({
    default: () => <div>Sales Distribution Chart</div>
}));

vi.mock("../src/components/analytics/CorrelationMatrix.jsx", () => ({
    default: () => <div>Correlation Matrix</div>
}));

// Show the forecast result without rendering the real chart.
vi.mock("../src/components/analytics/ForecastResultsView.jsx", () => ({
    default: ({ forecast }) => (
        <div data-testid="forecast-results">Forecast result: {forecast?.testValue}</div>
    )
}));

// Show segmentation state without rendering its real chart.
vi.mock("../src/components/analytics/SegmentationResultsView.jsx", () => ({
    default: ({ segmentation, loading, error }) => (
        <div data-testid="segmentation-results">
            {loading
                ? "Segmentation loading"
                : error
                  ? error
                  : `Segmentation result: ${segmentation?.testValue}`}
        </div>
    )
}));

// Create a validated upload session for AnalysisPage.
function createUpload() {
    return {
        validationResult: {
            report: {
                totalRows: 100
            }
        },
        confirmedMapping: {
            date: "Date",
            amount: "Sales"
        },
        processingMode: "client"
    };
}

// Create EDA data with the fields required by the page.
// Create EDA data using the actual monetary value format.
function createEda() {
    return {
        totalRevenue: "1000",
        numberOfOrders: 10,
        averageOrderValue: "100",
        uniqueCustomers: 5,
        monthlyChanges: { changes: {} },
        monthlySales: [],
        salesByCategory: [],
        salesDistribution: [],
        correlationAnalysis: null
    };
}
// Create independent results for all three analytical operations.
function createAnalysis(overrides = {}) {
    return {
        eda: {
            eda: createEda(),
            metrics: null,
            loading: false,
            error: null,
            retry: vi.fn()
        },
        forecast: {
            forecast: { testValue: "READY" },
            historicalPoints: [],
            loading: false,
            error: null,
            retry: vi.fn()
        },
        segmentation: {
            segmentation: { testValue: "READY" },
            loading: false,
            error: null,
            retry: vi.fn()
        },
        segmentationMode: "auto",
        setSegmentationMode: vi.fn(),
        segmentationK: 3,
        setSegmentationK: vi.fn(),
        ...overrides
    };
}

// Render AnalysisPage with an existing upload session.
function renderAnalysisPage(analysis) {
    useAnalysisExecution.mockReturnValue(analysis);

    return render(
        <UploadContext.Provider value={createUpload()}>
            <AnalysisPage />
        </UploadContext.Provider>
    );
}

// Remove rendered components after every test.
afterEach(() => {
    cleanup();
});

describe("AnalysisPage lifecycle", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useAuth.mockReturnValue({ token: "test-token" });
    });

    it("keeps all tabs accessible while EDA is loading", () => {
        const analysis = createAnalysis({
            eda: {
                eda: null,
                metrics: null,
                loading: true,
                error: null,
                retry: vi.fn()
            }
        });

        renderAnalysisPage(analysis);

        expect(screen.getByText("Calculating EDA in your browser...")).toBeTruthy();

        // Forecasting remains accessible before EDA finishes.
        fireEvent.click(screen.getByRole("button", { name: "Forecasts" }));

        expect(screen.getByTestId("forecast-results").textContent).toContain("READY");

        // Segmentation is also accessible.
        fireEvent.click(screen.getByRole("button", { name: "Segmentation" }));

        expect(screen.getByTestId("segmentation-results").textContent).toContain("READY");
    });

    it("does not block other tabs when EDA fails", () => {
        const retryEda = vi.fn();

        const analysis = createAnalysis({
            eda: {
                eda: null,
                metrics: null,
                loading: false,
                error: "EDA calculation failed.",
                retry: retryEda
            }
        });

        renderAnalysisPage(analysis);

        expect(screen.getByRole("alert").textContent).toContain("EDA calculation failed.");

        fireEvent.click(screen.getByRole("button", { name: "Forecasts" }));

        expect(screen.getByTestId("forecast-results").textContent).toContain("READY");

        fireEvent.click(screen.getByRole("button", { name: "Segmentation" }));

        expect(screen.getByTestId("segmentation-results").textContent).toContain("READY");

        // Return to EDA and retry only that operation.
        fireEvent.click(screen.getByRole("button", { name: "EDA" }));
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        expect(retryEda).toHaveBeenCalledTimes(1);
        expect(analysis.forecast.retry).not.toHaveBeenCalled();
        expect(analysis.segmentation.retry).not.toHaveBeenCalled();
    });

    it("does not recreate analytical execution when switching tabs", () => {
        const analysis = createAnalysis();

        renderAnalysisPage(analysis);

        fireEvent.click(screen.getByRole("button", { name: "Forecasts" }));
        fireEvent.click(screen.getByRole("button", { name: "Segmentation" }));
        fireEvent.click(screen.getByRole("button", { name: "EDA" }));

        expect(screen.getByText("Total Sales")).toBeTruthy();

        // The same hook is used by the page, without switching enabled flags.
        expect(useAnalysisExecution).toHaveBeenCalled();

        for (const [options] of useAnalysisExecution.mock.calls) {
            expect(options.upload).toEqual(createUpload());
            expect(options.token).toBe("test-token");
        }
    });

    it("shows a forecast error without hiding EDA or Segmentation", () => {
        const retryForecast = vi.fn();

        const analysis = createAnalysis({
            forecast: {
                forecast: null,
                historicalPoints: [],
                loading: false,
                error: "Forecast calculation failed.",
                retry: retryForecast
            }
        });

        renderAnalysisPage(analysis);

        expect(screen.getByText("Total Sales")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Forecasts" }));

        expect(screen.getByRole("alert").textContent).toContain("Forecast calculation failed.");

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        expect(retryForecast).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Segmentation" }));

        expect(screen.getByTestId("segmentation-results").textContent).toContain("READY");
    });

    it("shows a message when no validated dataset is available", () => {
        useAnalysisExecution.mockReturnValue(createAnalysis());

        render(
            <UploadContext.Provider
                value={{
                    validationResult: null,
                    confirmedMapping: null,
                    processingMode: "client"
                }}
            >
                <AnalysisPage />
            </UploadContext.Provider>
        );

        expect(screen.getByText("Upload and validate a CSV file to view analytics.")).toBeTruthy();
    });
});
