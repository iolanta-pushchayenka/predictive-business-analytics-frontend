// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import BenchmarkPage from "../src/research/BenchmarkPage.jsx";
import { loadDatasets } from "../src/research/datasets.js";

vi.mock("../src/hooks/useAuth.js", () => ({ useAuth: () => ({ token: null }) }));
vi.mock("../src/hooks/useAnalysisWorker.js", () => ({
    useAnalysisWorker: () => ({
        runTask: vi.fn().mockResolvedValue({
            result: { totalRevenue: "1.00", numberOfOrders: 1 },
            metrics: { operationComputeMs: 1, computationMs: 2, totalTimeMs: 3 }
        })
    })
}));
vi.mock("../src/research/datasets.js", async (original) => ({
    ...(await original()),
    loadDatasets: vi.fn()
}));

it("requires authentication only for Server and invalidates selections on file change", async () => {
    loadDatasets.mockResolvedValue([
        {
            info: {
                datasetId: "D1",
                filename: "D1.csv",
                eligibility: { overallNetSales: "available" }
            }
        }
    ]);
    render(<BenchmarkPage />);
    try {
        const file = screen.getByLabelText(/D1.csv/);
        fireEvent.change(file, { target: { files: [new File([], "D1.csv")] } });
        fireEvent.click(screen.getByText("Validate files"));
        await screen.findByText("30 measured + 12 warm-ups = 42 attempts");
        fireEvent.change(screen.getByPlaceholderText("phone-01"), {
            target: { value: "phone-01" }
        });
        const start = screen.getByText("Start");
        expect(start.disabled).toBe(true);
        fireEvent.click(screen.getByLabelText("server"));
        expect(start.disabled).toBe(false);

        fireEvent.change(screen.getByLabelText("Device model"), { target: { value: "Model A" } });
        fireEvent.click(start);
        fireEvent.click(screen.getByText("Pause after mode group"));
        await screen.findByText("Resume");
        expect(screen.getByText("Export JSON").disabled).toBe(false);
        fireEvent.click(screen.getByText("Stop after current attempt"));
        await screen.findByText(/^Stopped/);
        expect(screen.getByText("Export METADATA").disabled).toBe(false);
        const saved = JSON.parse(localStorage.getItem(localStorage.key(0)));
        expect(saved.records).toHaveLength(1);
        expect(saved.meta.environment.manual.deviceModel).toBe("Model A");
        fireEvent.change(file, { target: { files: [] } });
        expect(start.disabled).toBe(true);
    } finally {
        cleanup();
    }
});
