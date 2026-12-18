import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Настройка Vite и автоматизированного тестирования.
export default defineConfig({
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
