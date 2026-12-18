// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useParams } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AuthContext } from "../src/context/AuthContext";
import { apiRequest } from "../src/api/apiClient.js";
import HistoryPage from "../src/pages/HistoryPage.jsx";

vi.mock("../src/api/apiClient.js", () => ({ apiRequest: vi.fn() }));

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.resetAllMocks();
});

const sales = {
    id: "sales",
    name: "Annual revenue",
    filename: "Sales.csv",
    createdAt: "2026-03-10T12:05:00",
    dataset: { totalRows: 12345, totalColumns: 6, minDate: "2024-01-01", maxDate: "2025-12-31" },
    availableResults: { eda: true, forecast: true }
};
const buyers = {
    id: "customers",
    name: "Buyers",
    createdAt: "2026-03-12T12:00:00",
    dataset: { minDate: "2026-01-01", maxDate: "2026-02-01" },
    availableResults: { segmentation: true }
};
const archive = {
    id: "archive",
    filename: "archive.csv",
    createdAt: "2026-01-01T12:00:00",
    availableResults: { forecast: true }
};

// Stop at the route boundary. SavedAnalysisPage has its own lifecycle tests.
function Destination() {
    const { analysisId } = useParams();
    return <p>Opened {analysisId}</p>;
}

function page(token = "owner") {
    return (
        <AuthContext.Provider value={{ token }}>
            <MemoryRouter initialEntries={["/history"]}>
                <Routes>
                    <Route path="/history" element={<HistoryPage />} />
                    <Route path="/history/:analysisId" element={<Destination />} />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>
    );
}

async function openHistory(analyses = [sales, buyers, archive]) {
    apiRequest.mockResolvedValueOnce({ analyses });
    render(page());
    await screen.findByText(`Showing ${analyses.length} of ${analyses.length} analyses`);
}

const titles = () =>
    screen.queryAllByRole("heading", { level: 3 }).map((title) => title.textContent);
const change = (label, value) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("loads once with the current token and shows the newest cards with their own results and dataset details", async () => {
    const pending = Promise.withResolvers();
    apiRequest.mockReturnValueOnce(pending.promise);
    render(page());
    expect(screen.getByRole("status").textContent).toMatch(/Loading analysis history/);
    expect(screen.queryByText("No saved analyses yet")).toBeNull();
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/analyses/history", {
        method: "GET",
        token: "owner"
    });
    await act(async () => pending.resolve({ analyses: [sales, buyers] }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(titles()).toEqual(["Buyers", "Sales.csv"]);
    const [first, second] = screen.getAllByRole("article").map((card) => within(card));
    expect(first.getByText("Segmentation")).toBeTruthy();
    expect(first.queryByText("EDA")).toBeNull();
    expect(first.getByText("2026")).toBeTruthy();
    expect(second.queryByText("Segmentation")).toBeNull();
    for (const text of [
        "EDA",
        "Forecasts",
        "12,345",
        "6",
        "2024–2025",
        "10 Mar 2026",
        "Created at 12:05"
    ]) {
        expect(second.getByText(text)).toBeTruthy();
    }
});

it("opens the selected analysis by ID after sorting the list", async () => {
    await openHistory();
    fireEvent.click(screen.getByText("Sort"));
    change("Sort by", "oldest");
    const card = screen.getAllByRole("article")[0];
    fireEvent.click(within(card).getByRole("button", { name: "Open analysis" }));
    expect(await screen.findByText("Opened archive")).toBeTruthy();
    expect(apiRequest).toHaveBeenCalledTimes(1);
});

it("requests no history without a token and hides the list on logout", async () => {
    const { rerender } = render(page(null));
    expect(screen.getByRole("alert").textContent).toMatch(/sign in/);
    expect(apiRequest).not.toHaveBeenCalled();
    apiRequest.mockResolvedValueOnce({ analyses: [sales] });
    rerender(page());
    await screen.findByText("Sales.csv");
    rerender(page(null));
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/sign in/);
    expect(apiRequest).toHaveBeenCalledTimes(1);
});

it("distinguishes an empty account from a search with no matches", async () => {
    await openHistory([]);
    expect(screen.getByText("No saved analyses yet")).toBeTruthy();
    expect(screen.queryByText("No matching analyses")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
});

it("reports an API failure and fetches again on returning to history", async () => {
    apiRequest.mockRejectedValueOnce(new Error("Service unavailable"));
    const { unmount } = render(page());
    expect((await screen.findByRole("alert")).textContent).toBe("Service unavailable");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText("No saved analyses yet")).toBeNull();
    unmount();
    await openHistory([sales]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(titles()).toEqual(["Sales.csv"]);
    expect(apiRequest).toHaveBeenCalledTimes(2);
});

it("rejects malformed history instead of showing an empty account", async () => {
    apiRequest.mockResolvedValueOnce({ analyses: {} });
    render(page());
    expect((await screen.findByRole("alert")).textContent).toBe("Invalid history response.");
    expect(screen.queryByText("No saved analyses yet")).toBeNull();
});

it.each(["success", "failure"])("ignores late %s from a previous token", async (outcome) => {
    const old = Promise.withResolvers();
    apiRequest.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ analyses: [buyers] });
    const { rerender } = render(page());
    rerender(page("another-owner"));
    await screen.findByText("Buyers");
    expect(apiRequest).toHaveBeenLastCalledWith("/analyses/history", {
        method: "GET",
        token: "another-owner"
    });
    await act(async () => {
        if (outcome === "success") old.resolve({ analyses: [sales] });
        else old.reject(new Error("Expired session"));
    });
    expect(titles()).toEqual(["Buyers"]);
    expect(screen.queryByRole("alert")).toBeNull();
});

it("sorts locally by date and by case-insensitive filename with a name fallback", async () => {
    await openHistory();
    fireEvent.click(screen.getByText("Sort"));
    change("Sort by", "oldest");
    expect(titles()).toEqual(["archive.csv", "Sales.csv", "Buyers"]);
    change("Sort by", "name");
    expect(titles()).toEqual(["archive.csv", "Buyers", "Sales.csv"]);
    change("Sort by", "newest");
    expect(titles()).toEqual(["Buyers", "Sales.csv", "archive.csv"]);
    expect(apiRequest).toHaveBeenCalledTimes(1);
});

it("combines name and filename search with result and date filters and resets all controls", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-15T12:00:00"));
    await openHistory();
    change("Search analyses", "  REVENUE ");
    expect(titles()).toEqual(["Sales.csv"]);
    change("Search analyses", "CSV");
    expect(titles()).toEqual(["Sales.csv", "archive.csv"]);
    fireEvent.click(screen.getByText("Filter"));
    change("Result type", "forecast");
    change("Date created", "7");
    expect(titles()).toEqual(["Sales.csv"]);
    expect(screen.getByText("Showing 1 of 3 analyses")).toBeTruthy();
    change("Result type", "segmentation");
    expect(screen.getByText("No matching analyses")).toBeTruthy();
    expect(screen.getByText("Showing 0 of 3 analyses")).toBeTruthy();
    expect(titles()).toEqual([]);
    fireEvent.click(screen.getByText("Sort"));
    change("Sort by", "oldest");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("searchbox").value).toBe("");
    expect(screen.getByLabelText("Result type").value).toBe("all");
    expect(screen.getByLabelText("Date created").value).toBe("all");
    expect(screen.getByLabelText("Sort by").value).toBe("newest");
    expect(titles()).toEqual(["Buyers", "Sales.csv", "archive.csv"]);
    expect(screen.queryByText("Clear filters")).toBeNull();
    expect(apiRequest).toHaveBeenCalledTimes(1);
});

it("filters by available results even when some analyses have no result flags", async () => {
    await openHistory([
        sales,
        buyers,
        archive,
        { id: "empty", name: "Draft", createdAt: "2026-01-03" }
    ]);
    fireEvent.click(screen.getByText("Filter"));
    change("Result type", "forecast");
    expect(titles()).toEqual(["Sales.csv", "archive.csv"]);
    change("Result type", "eda");
    expect(titles()).toEqual(["Sales.csv"]);
    change("Result type", "segmentation");
    expect(titles()).toEqual(["Buyers"]);
    expect(apiRequest).toHaveBeenCalledTimes(1);
});

it.each(["7", "30", "90"])(
    "includes the exact %s-day cutoff but excludes older and invalid dates",
    async (period) => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-02-15T12:00:00"));
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - Number(period));
        await openHistory([
            { ...sales, createdAt: cutoff.toISOString() },
            { ...buyers, createdAt: new Date(cutoff.getTime() - 1).toISOString() },
            { ...archive, createdAt: "invalid" }
        ]);
        fireEvent.click(screen.getByText("Filter"));
        change("Date created", period);
        expect(titles()).toEqual(["Sales.csv"]);
        expect(screen.getByText("Showing 1 of 3 analyses")).toBeTruthy();
    }
);

it.each([null, "invalid"])(
    "keeps an unnamed record accessible with missing metadata and date %s",
    async (createdAt) => {
        await openHistory([{ id: "partial", createdAt }]);
        expect(titles()).toEqual(["Untitled analysis"]);
        expect(screen.getByText("Not available")).toBeTruthy();
        expect(screen.getByText("Created at —")).toBeTruthy();
        expect(screen.getAllByText("—")).toHaveLength(3);
        fireEvent.click(screen.getByRole("button", { name: "Open analysis" }));
        expect(await screen.findByText("Opened partial")).toBeTruthy();
    }
);

it("hides the previous user's history immediately when the token changes", async () => {
    // The first user receives their saved analyses.
    apiRequest.mockResolvedValueOnce({ analyses: [sales] });

    // Delay the response for the second user.
    const pending = Promise.withResolvers();
    apiRequest.mockReturnValueOnce(pending.promise);

    const { rerender } = render(page("user-A"));

    // User A can see their saved analysis.
    await screen.findByText("Sales.csv");
    expect(titles()).toEqual(["Sales.csv"]);

    // Switch to user B without unmounting HistoryPage.
    rerender(page("user-B"));

    // User A's analysis must disappear before B's request finishes.
    expect(screen.queryByText("Sales.csv")).toBeNull();
    expect(screen.queryByRole("article")).toBeNull();

    // The page should show the loading state for user B.
    expect(screen.getByRole("status").textContent).toMatch(/Loading analysis history/);

    expect(apiRequest).toHaveBeenLastCalledWith("/analyses/history", {
        method: "GET",
        token: "user-B"
    });

    // Complete the second user's API request.
    await act(async () => {
        pending.resolve({ analyses: [buyers] });
    });

    // Only user B's analysis should appear.
    expect(titles()).toEqual(["Buyers"]);
    expect(screen.queryByText("Sales.csv")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
});
