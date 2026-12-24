import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Настройка Vite и автоматизированного тестирования.

function researchBuild() {
    const build = { frontendCommit: null, dirty: null, coreCommit: null };
    try {
        const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
        build.frontendCommit = git("rev-parse", "HEAD");
        build.dirty = !!git("status", "--porcelain", "--untracked-files=all");
    } catch {
        /* Source archives may lack Git metadata. */
    }
    try {
        const resolved = (file) =>
            JSON.parse(readFileSync(file, "utf8")).packages["node_modules/analytics-core"].resolved;
        const installed = resolved("node_modules/.package-lock.json");
        if (installed === resolved("package-lock.json"))
            build.coreCommit = installed.match(/#([a-f0-9]{40})$/i)?.[1] ?? null;
    } catch {
        /* Missing npm installation provenance. */
    }
    return build;
}
export default defineConfig({
    define: { __RESEARCH_BUILD__: JSON.stringify(researchBuild()) },
    plugins: [react()],

    test: {
        coverage: {
            provider: "v8",
            reporter: ["text", "html", "lcov"],

            include: ["src/**/*.{js,jsx,ts,tsx}"],

            exclude: ["**/*.{test,spec}.{js,jsx,ts,tsx}", "**/__tests__/**", "**/*.d.ts"]
        },

        // Fail tests if global coverage falls below 71%.
        thresholds: {
            statements: 71,
            branches: 71,
            functions: 71,
            lines: 71
        }
    }
});
