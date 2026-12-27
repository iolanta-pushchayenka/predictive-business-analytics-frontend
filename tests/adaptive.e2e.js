import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Same response shapes and sample data as HistoryPage and SavedAnalysisPage unit tests.
const user = { id: "owner", email: "owner@example.test" };
const analysis = {
    id: "550e8400-e29b-41d4-a716-446655440000",
    name: "Annual sales",
    filename: "Sales.csv",
    createdAt: "2026-03-10T12:05:00",
    availableResults: { eda: true },
    dataset: { totalRows: 12345, totalColumns: 6, minDate: "2025-01-01", maxDate: "2025-01-02" }
};
const eda = {
    totalRevenue: 120.5,
    monthlySales: [{ month: "2025-01", revenue: 120.5 }],
    dailySales: [{ date: "2025-01-02", revenue: 120.5 }]
};
const saved = "/history/" + analysis.id;
const routes = {
    "/login": ".auth-button",
    "/register": ".auth-button",
    "/home": ".csv-upload-button",
    "/upload": "input[type=file]",
    "/analysis": "text=Analysis results",
    "/history": ".history-page__list",
    [saved]: ".analysis-tabs"
};
// The native file input delegates pointer activation to its visible wrapping label.
const controls =
    'a[href],button,input:not(.upload-file-input),label:has(.upload-file-input),textarea,select,summary,[role=button],[tabindex="0"]';
const menu = ".app-header-menu";

test.beforeEach(async ({ page, baseURL }) => {
    const responses = {
        "/api/auth/me": { user },
        "/api/analyses/history": { analyses: [analysis] },
        ["/api/analyses" + saved]: { analysis, results: { eda: { eda } } }
    };
    await page.route("**/*", (route) => {
        const { origin, pathname } = new URL(route.request().url());
        if (origin !== baseURL) return route.abort();
        if (!pathname.startsWith("/api/")) return route.continue();
        return responses[pathname] ? route.fulfill({ json: responses[pathname] }) : route.abort();
    });
});

async function settle(page) {
    await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
}

async function visit(page, path, width, height = width < 768 ? 812 : 900) {
    await page.setViewportSize({ width, height });
    if (!["/login", "/register"].includes(path)) {
        await page.addInitScript(
            (user) =>
                sessionStorage.setItem(
                    "business-analytics-auth",
                    JSON.stringify({ user, token: "test-token" })
                ),
            user
        );
    }
    await page.goto(path);
    await expect(page.locator(routes[path]).first()).toBeAttached();
    await expect(page).toHaveURL(path);
    await settle(page);
}

async function layout(page, label) {
    const issues = await page.evaluate((controls) => {
        const failures = [];
        const root = document.documentElement;
        if (root.scrollWidth > root.clientWidth) failures.push("overflow " + root.scrollWidth);
        for (const el of document.querySelectorAll(controls + ",h1,h2,h3,label,p,span")) {
            if (!el.checkVisibility({ visibilityProperty: true }) || !el.getClientRects().length)
                continue;
            if (
                el.closest(".app-sidebar") &&
                document.querySelector(".app-header-menu").offsetWidth &&
                !el.closest(".app-sidebar--open")
            )
                continue;
            const name = el.tagName + "." + el.className + " " + el.innerText?.slice(0, 30);
            const rect = el.getBoundingClientRect();
            if (rect.left < -0.5 || rect.right > innerWidth + 0.5) failures.push(name + " outside");
            const style = getComputedStyle(el);
            if (
                (/hidden|clip/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
                (/hidden|clip/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1)
            )
                failures.push(name + " clipped");
            if (!el.matches(controls) || el.matches(":disabled")) continue;
            el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
            const r = el.getBoundingClientRect();
            if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
                failures.push(name + " unreachable");
        }
        scrollTo(0, 0);
        return failures;
    }, controls);
    expect.soft(issues, label).toEqual([]);
}

async function targets(page, scope) {
    const small = await page
        .locator(scope)
        .locator(controls)
        .evaluateAll((elements) =>
            elements
                .filter(
                    (el) =>
                        el.checkVisibility({ visibilityProperty: true }) &&
                        !el.matches(":disabled") &&
                        (!el.closest(".app-sidebar") || el.closest(".app-sidebar--open"))
                )
                .map((el) => {
                    const { width, height } = el.getBoundingClientRect();
                    if (width < 44 || height < 44)
                        return (
                            el.className +
                            " " +
                            el.innerText?.slice(0, 25) +
                            " " +
                            width +
                            "x" +
                            height
                        );
                })
                .filter(Boolean)
        );
    expect.soft(small).toEqual([]);
}

for (const path of Object.keys(routes)) {
    test.describe(path, () => {
        for (const width of [320, 375, 768, 1024, 1440]) {
            test("layout " + width, async ({ page }) => {
                await visit(page, path, width);
                await layout(page, String(width));
            });
        }
        for (const width of [320, 375]) {
            test("touch " + width, async ({ page }) => {
                await visit(page, path, width);
                await targets(page, "body");
                if (await page.locator(menu).isVisible()) {
                    await page.locator(menu).click();
                    await targets(page, ".app-sidebar");
                }
            });
        }
        for (const width of [375, 1440]) {
            test("WCAG " + width, async ({ page }) => {
                await visit(page, path, width);
                const { violations, incomplete } = await new AxeBuilder({ page })
                    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
                    .analyze();
                for (const rule of incomplete)
                    test.info().annotations.push({ type: "manual", description: rule.id });
                expect(
                    violations.flatMap((v) => v.nodes.map((n) => v.id + " " + n.target.join(" ")))
                ).toEqual([]);
            });
        }
        test("rotate and 200% reflow", async ({ page }) => {
            await visit(page, path, 1440, 900);
            // Effective CSS viewport at 200% desktop zoom, not native browser zoom.
            for (const [width, height] of [
                [720, 450],
                [375, 812],
                [812, 375],
                [375, 812]
            ]) {
                await page.setViewportSize({ width, height });
                await settle(page);
                await layout(page, width + "x" + height);
            }
        });
        test("Tab focus", async ({ page }) => {
            await visit(page, path, 375);
            const count = await page.locator(controls).count();
            const problems = [];
            let visited = 0;
            for (let i = 0; i <= count; i++) {
                await page.keyboard.press("Tab");
                await settle(page);
                const focus = await page.evaluate(() => {
                    const active = document.activeElement;
                    const el = active.matches(".upload-file-input")
                        ? active.closest("label")
                        : active;
                    if (el === document.body) return null;
                    const r = el.getBoundingClientRect();
                    const s = getComputedStyle(el);
                    return {
                        name: el.className + " " + el.innerText?.slice(0, 20),
                        visible:
                            el.contains(
                                document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
                            ) &&
                            el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
                        indicator:
                            active.matches(":focus-visible") &&
                            ((parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== "none") ||
                                s.boxShadow !== "none")
                    };
                });
                if (!focus) break;
                visited++;
                if (!focus.visible || !focus.indicator) problems.push(focus);
            }
            expect(visited).toBeGreaterThan(0);
            expect(problems).toEqual([]);
        });
    });
}

test("keyboard menu focus and return", async ({ page }) => {
    await visit(page, "/home", 375);
    const toggle = page.locator(menu);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect.soft(page.locator(".app-sidebar :focus")).toHaveCount(1, { timeout: 1000 });
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused({ timeout: 1000 });
});

test("menu click and Escape", async ({ page }) => {
    await visit(page, "/home", 375);
    const toggle = page.locator(menu);
    const sidebar = page.locator(".app-sidebar");
    for (const method of ["close", "Escape"]) {
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(sidebar).toBeInViewport();
        if (method === "close") await sidebar.locator(".app-sidebar-close").click();
        else await page.keyboard.press("Escape");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(sidebar).not.toBeInViewport();
    }
});
for (const width of [375, 768, 1440]) {
    test("navigation " + width, async ({ page }) => {
        await visit(page, "/home", width);
        for (const path of ["/upload", "/analysis", "/history", "/home"]) {
            if (width === 375) await page.locator(menu).click();
            await page.locator('.app-sidebar a[href="' + path + '"]').click();
            await expect(page).toHaveURL(path);
            await expect(page.locator(routes[path]).first()).toBeAttached();
            if (width === 375) await expect(page.locator(".app-sidebar")).not.toBeInViewport();
        }
    });
}

for (const count of [30, 180]) {
    test("segmentation chart readability with " + count + " customers", async ({ page }) => {
        const segmentation = {
            customers: Array.from({ length: count }, (_, i) => ({
                customerId: "C" + i,
                cluster: i % 2,
                // The first two customers share both coordinates.
                frequency: i === 1 ? 1 : 1 + ((i * 13) % 41),
                monetary: i === 1 ? 12500 : (i + 1) * 12500,
                recency: 10
            })),
            profiles: [
                { cluster: 0, label: "Regular customers" },
                { cluster: 1, label: "Frequent shoppers" }
            ]
        };
        await page.route("**/api/analyses" + saved, (route) =>
            route.fulfill({
                json: { analysis, results: { segmentation: { segmentation } } }
            })
        );
        await visit(page, saved, 320);
        const chart = page.locator(".segmentation-chart-container svg");
        await expect(chart).toBeVisible();
        for (const width of [320, 375, 767, 768, 1440, 320]) {
            await page.setViewportSize({ width, height: width === 767 ? 375 : 812 });
            await settle(page);
            const stats = await chart.evaluate((svg) => {
                const bounds = svg.getBoundingClientRect();
                const labels = Array.from(svg.querySelectorAll("text"), (el) =>
                    el.getBoundingClientRect()
                );
                const dots = Array.from(svg.querySelectorAll(".segmentation-point-marker"), (el) =>
                    el.getBoundingClientRect()
                );
                const legend = document.querySelector(".segmentation-legend-item");
                return {
                    view: svg.getAttribute("viewBox"),
                    legend: parseFloat(getComputedStyle(legend).fontSize),
                    size: Math.min(...labels.map((r) => r.height)),
                    clipped: labels
                        .concat(dots)
                        .some(
                            (r) =>
                                r.left < bounds.left ||
                                r.right > bounds.right ||
                                r.top < bounds.top ||
                                r.bottom > bounds.bottom
                        ),
                    overlap: labels.some((r, i) =>
                        labels
                            .slice(i + 1)
                            .some(
                                (s) =>
                                    s.left < r.right &&
                                    r.left < s.right &&
                                    s.top < r.bottom &&
                                    r.top < s.bottom
                            )
                    ),
                    diameter: dots[0].width,
                    count: dots.length,
                    crowded: dots.filter((r, i) =>
                        dots.some(
                            (s, j) => i !== j && Math.hypot(s.x - r.x, s.y - r.y) < r.width / 2
                        )
                    ).length
                };
            });
            expect(stats.count).toBe(count);
            if (width <= 767) {
                expect(stats.clipped, JSON.stringify({ width, stats })).toBe(false);
                expect(stats.overlap).toBe(false);
                expect(stats.diameter).toBeGreaterThanOrEqual(7.9);
                expect(stats.size).toBeGreaterThanOrEqual(13);
                expect(stats.legend).toBeGreaterThanOrEqual(14);
                expect(stats.crowded).toBe(0);
            } else {
                expect(stats.view).toBe("0 0 820 330");
                expect(stats.legend).toBe(11);
            }
        }
    });
}
