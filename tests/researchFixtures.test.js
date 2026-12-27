import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "node:process";
import { it, expect, vi } from "vitest";
import { datasets, loadDatasets } from "../src/research/datasets.js";
import { compareResults } from "../src/research/consistency.js";
import { execute, matrix, operations } from "../src/research/runner.js";

// Optional integration check with the original Stage 2 artifacts. No API connection.
const directory = env.RESEARCH_FIXTURES;
it.runIf(directory)(
    "checks Stage 2 files with installed core and actual Worker handler",
    async () => {
        const worker = { postMessage: vi.fn() };
        vi.stubGlobal("self", worker);
        try {
            await import("../src/workers/analysis.worker.js");
            async function runTask(type, payload) {
                await worker.onmessage({ data: { id: 1, type, payload } });
                const response = worker.postMessage.mock.lastCall[0];
                worker.postMessage.mockClear();
                expect(response.type).toBe("SUCCESS");
                return response;
            }
            const file = async (folder, name) =>
                new File([await readFile(join(directory, folder, name))], name);
            const manifest = await file("results", "synthetic-manifest.json");
            for (const ref of datasets) {
                const loaded = await loadDatasets(
                    [await file("data", ref.id + ".csv")],
                    manifest,
                    runTask
                );
                expect(loaded[0].info.validRows).toBe(ref.rowCount);
                const plan = matrix({
                    datasetIds: [ref.id],
                    operations,
                    modes: ["client"],
                    warmups: 0,
                    repetitions: 1
                });
                const records = await execute(
                    plan,
                    loaded,
                    {},
                    {
                        shouldStop: () => false,
                        runTask: async (type, payload) => {
                            const response = await runTask(type, payload);
                            const operation = type.slice(10).toLowerCase();
                            const value =
                                operation === "eda" ? response.result : response.result[operation];
                            expect(
                                compareResults(operation, value, JSON.parse(JSON.stringify(value)))
                            ).toBe("passed");
                            return response;
                        }
                    }
                );
                expect(records.map((r) => r.status)).toEqual(["success", "success", "success"]);
            }
        } finally {
            vi.unstubAllGlobals();
        }
    },
    120000
);
