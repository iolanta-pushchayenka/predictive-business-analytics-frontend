import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

const baseURL = "http://127.0.0.1:5188";
export default defineConfig({
    testDir: "./tests",
    testMatch: "**/*.e2e.js",
    outputDir: join(tmpdir(), "ba-adaptive-edge-5188"),
    fullyParallel: true,
    workers: 3,
    reporter: "dot",
    use: {
        baseURL,
        channel: process.platform === "win32" ? "msedge" : "chromium",
        serviceWorkers: "block",
        reducedMotion: "reduce"
    },
    webServer: {
        command: "npm run dev -- --host 127.0.0.1 --port 5188 --strictPort",
        url: baseURL,
        env: { VITE_API_URL: baseURL + "/api" }
    }
});
