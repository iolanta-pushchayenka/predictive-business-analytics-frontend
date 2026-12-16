// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Link, Routes, Route } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import App from "../src/App.jsx";
import { AuthContext } from "../src/context/AuthContext";
import { apiRequest } from "../src/api/apiClient.js";
import SavedAnalysisPage from "../src/pages/SavedAnalysisPage.jsx";

vi.mock("../src/api/apiClient.js", () => ({ apiRequest: vi.fn() }));
// The shared layout normally creates a worker for the upload wizard.
const runTask = vi.hoisted(() => vi.fn());
vi.mock("../src/hooks/useCsvUpload", () => ({ useCsvUpload: () => ({ runTask }) }));
// jsdom has no layout dimensions. Keep the actual dashboard and chart data preparation.
vi.mock("recharts", async (importOriginal) => ({
    ...(await importOriginal()),
    ResponsiveContainer: () => null
}));

const id = "550e8400-e29b-41d4-a716-446655440000";
const otherId = "550e8400-e29b-41d4-a716-446655440001";
const analysis = {
    id,
    filename: "Sales.csv",
    name: "Annual sales",
    dataset: { minDate: "2025-01-01", maxDate: "2025-01-02" }
};
const eda = {
    eda: {
        totalRevenue: 120.5,
        monthlySales: [{ month: "2025-01", revenue: 120.5 }],
        dailySales: [{ date: "2025-01-02", revenue: 120.5 }]
    }
};
const forecast = {
    forecast: {
        finalForecast: {
            regression: Array.from({ length: 7 }, (_, index) => ({
                date: `2025-01-0${index + 3}`,
                predictedRevenue: 10
            }))
        }
    }
};
const segmentation = {
    segmentation: {
        settings: { mode: "manual", k: 4 },
        customers: [{ customerId: "A", cluster: 0, frequency: 2, monetary: 12, recency: 1 }],
        profiles: [{ cluster: 0, label: "Regulars", description: "Frequent buyers" }]
    }
};

function openPage(content = <SavedAnalysisPage />) {
    return render(
        <AuthContext.Provider value={{ user: { id: "owner" }, token: "test-token" }}>
            <MemoryRouter initialEntries={[`/history/${id}`]}>
                <Routes>
                    <Route path="/history/:analysisId" element={content} />
                    <Route path="/history" element={<p>History list</p>} />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>
    );
}

afterEach(() => {
    cleanup();
    vi.resetAllMocks();
});

it("keeps the history link available while loading", () => {
    apiRequest.mockReturnValue(new Promise(() => {}));
    openPage();
    expect(screen.getByRole("status").textContent).toMatch(/loading saved analysis/i);
    fireEvent.click(screen.getByRole("link", { name: "Back to History" }));
    expect(screen.getByText("History list")).toBeTruthy();
});

it("retries a failed GET and shows the saved name without a missing period", async () => {
    apiRequest.mockRejectedValueOnce({ status: 0 }).mockResolvedValueOnce({
        analysis: { id, name: "Annual sales" },
        results: { eda }
    });
    openPage();
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Annual sales" })).toBeTruthy();
    expect(screen.queryByText(/Dataset period/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(apiRequest.mock.calls[1]).toEqual(apiRequest.mock.calls[0]);
});

it("opens the protected route and switches all views with only one history GET", async () => {
    apiRequest.mockResolvedValue({ analysis, results: { eda, forecast, segmentation } });
    render(
        <AuthContext.Provider value={{ user: { id: "owner" }, token: "test-token" }}>
            <MemoryRouter initialEntries={[`/history/${id}`]}>
                <App />
            </MemoryRouter>
        </AuthContext.Provider>
    );
    expect(await screen.findByText("Sales.csv", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText("2025-01-01")).toBeTruthy();
    expect(screen.getByText("2025-01-02")).toBeTruthy();
    expect(screen.getByText("120.50")).toBeTruthy();
    const tabs = within(screen.getByRole("navigation", { name: "Analysis sections" }));
    expect(tabs.getAllByRole("button")).toHaveLength(3);
    fireEvent.click(tabs.getByRole("button", { name: "Sales Forecasts" }));
    expect(screen.getByText("70.00")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Sales Forecast" })).toBeTruthy();
    fireEvent.click(tabs.getByRole("button", { name: "Customer Segmentation" }));
    expect(screen.getByText("Manual selection")).toBeTruthy();
    expect(screen.getByText("Frequent buyers")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Customer ID: A" }));
    expect(await screen.findByRole("tooltip")).toBeTruthy();
    fireEvent.click(tabs.getByRole("button", { name: "Exploratory Analysis" }));
    expect(screen.getByText("Total Sales")).toBeTruthy();
    expect(apiRequest.mock.calls).toEqual([
        [`/analyses/history/${id}`, { method: "GET", token: "test-token" }]
    ]);
    expect(runTask).not.toHaveBeenCalled();
});

it.each([
    [{ eda }, "Exploratory Analysis", "Total Sales"],
    [{ forecast }, "Sales Forecasts", "No chart data is available."],
    [{ segmentation }, "Customer Segmentation", "Frequent buyers"]
])("shows only the available section for %j", async (results, label, content) => {
    apiRequest.mockResolvedValue({ analysis, results });
    openPage();
    const tabs = within(await screen.findByRole("navigation"));
    expect(tabs.getAllByRole("button")).toHaveLength(1);
    expect(tabs.getByRole("button", { name: label }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByText(content)).toBeTruthy();
});

it("resets the selection when navigating to a different set of results", async () => {
    apiRequest
        .mockResolvedValueOnce({ analysis, results: { eda, segmentation } })
        .mockResolvedValueOnce({ analysis: { id: otherId }, results: { forecast, segmentation } });
    openPage(
        <>
            <Link to={`/history/${otherId}`}>Next</Link>
            <SavedAnalysisPage />
        </>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Customer Segmentation" }));
    fireEvent.click(screen.getByText("Next"));
    expect(screen.queryByText("Frequent buyers")).toBeNull();
    expect(await screen.findByText("Forecasted Sales")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Exploratory Analysis" })).toBeNull();
});

it("shows an empty state without tabs for an analysis with no results", async () => {
    apiRequest.mockResolvedValue({
        analysis,
        results: { eda: null, forecast: null, segmentation: null }
    });
    openPage();
    expect(await screen.findByText(/No results are available/)).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
});
