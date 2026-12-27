import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
    autoUpdate,
    flip,
    FloatingPortal,
    offset,
    shift,
    useDismiss,
    useFloating,
    useInteractions,
    useRole
} from "@floating-ui/react";

import "./ChartHeading.css";

const CLUSTER_COLORS = ["#C4B5FD", "#9B70D9", "#6D28D9", "#7C3AED", "#4C1D95"];

const compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumSignificantDigits: 3
});

const formatNumber = (value) =>
    Number(value).toLocaleString("en-US", {
        maximumFractionDigits: 2
    });

// Choose a readable step for the spending axis.
function getNiceStep(maxValue, targetSteps = 5) {
    const roughStep = maxValue / targetSteps;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalized = roughStep / magnitude;

    let multiplier;

    if (normalized <= 1) {
        multiplier = 1;
    } else if (normalized <= 2) {
        multiplier = 2;
    } else if (normalized <= 5) {
        multiplier = 5;
    } else {
        multiplier = 10;
    }

    return multiplier * magnitude;
}

// Generate deterministic jitter without changing actual customer data.
function getJitter(customerId, index) {
    const key = String(customerId ?? index);

    let hash = 0;

    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }

    const normalized = (hash >>> 0) / 4294967295;

    // Move the marker by at most 5 pixels horizontally.
    return (normalized - 0.5) * 10;
}

// Display real customer RFM data as an interactive scatter plot.
export default function SegmentationScatterPlot({
    customers = [],
    profiles = [],
    controls = null
}) {
    const chartData = useMemo(() => {
        const points = customers.filter(
            (customer) => Number.isFinite(customer.frequency) && Number.isFinite(customer.monetary)
        );

        const maximumFrequency = Math.max(1, ...points.map((customer) => customer.frequency));

        const maximumMonetary = Math.max(1, ...points.map((customer) => customer.monetary));

        const xMax = Math.ceil(maximumFrequency);

        const yStep = getNiceStep(maximumMonetary);
        const yMax = Math.ceil(maximumMonetary / yStep) * yStep;

        const xStep = Math.max(1, Math.ceil(xMax / 5));

        const xTicks = [];

        for (let value = 0; value <= xMax; value += xStep) {
            xTicks.push(value);
        }

        if (xTicks.at(-1) !== xMax) {
            xTicks.push(xMax);
        }

        const yTicks = [];

        for (let value = 0; value <= yMax; value += yStep) {
            yTicks.push(value);
        }

        return {
            points,
            xMax,
            yMax,
            xTicks,
            yTicks
        };
    }, [customers]);

    const { points, xMax, yMax, xTicks, yTicks } = chartData;
    const container = useRef(null);
    const [mobileWidth, setMobileWidth] = useState(0);
    const hasPoints = points.length > 0;
    useLayoutEffect(() => {
        if (!hasPoints || !window.matchMedia) return;
        const media = window.matchMedia("(max-width: 767px)");
        const node = container.current;
        const measure = () => setMobileWidth(media.matches ? node.clientWidth : 0);
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        media.addEventListener("change", measure);
        measure();
        return () => {
            observer.disconnect();
            media.removeEventListener("change", measure);
        };
    }, [hasPoints]);

    // On phones, keep one SVG unit per CSS pixel, including after rotation.
    const mobile = mobileWidth > 0;
    const WIDTH = mobileWidth || 820;
    const HEIGHT = mobile ? 360 : 330;
    const LEFT = mobile ? 52 : 58;
    const RIGHT = mobile ? WIDTH - 24 : 790;
    const TOP = mobile ? 36 : 24;
    const BOTTOM = mobile ? 300 : 270;
    const radius = mobile ? (points.length > 150 ? 4 : 5) : 3;
    const tickLabel = (value) =>
        mobile && value >= 1000 ? compact.format(value) : formatNumber(value);

    const [activePoint, setActivePoint] = useState(null);
    const point = activePoint && points.includes(activePoint.customer) ? activePoint : null;
    const {
        refs: { setFloating },
        floatingStyles,
        context
    } = useFloating({
        open: point !== null,
        onOpenChange: (open) => {
            if (!open) setActivePoint(null);
        },
        elements: { reference: point?.element ?? null },
        placement: "top",
        strategy: "fixed",
        whileElementsMounted: autoUpdate,
        middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })]
    });
    const dismiss = useDismiss(context);
    const role = useRole(context, { role: "tooltip" });
    const { getReferenceProps, getFloatingProps } = useInteractions([dismiss, role]);

    function showPoint(event, customer, trigger) {
        const element = event.currentTarget;
        setActivePoint((current) =>
            trigger === "press" && current?.element === element && current.trigger === "press"
                ? null
                : { element, customer, trigger }
        );
    }

    function hidePoint(event, trigger) {
        const element = event.currentTarget;
        setActivePoint((current) =>
            current?.element === element && current.trigger === trigger ? null : current
        );
    }

    const xPosition = (value) => LEFT + (value / xMax) * (RIGHT - LEFT);

    const yPosition = (value) => BOTTOM - (value / yMax) * (BOTTOM - TOP);
    // Reserve room for both endpoints, even when the last interval is short.
    const frequencyTicks = mobile ? [0] : xTicks;
    if (mobile) {
        for (const tick of xTicks.slice(1, -1)) {
            if (
                xPosition(tick) - xPosition(frequencyTicks.at(-1)) >= 48 &&
                RIGHT - xPosition(tick) >= 48
            )
                frequencyTicks.push(tick);
        }
        frequencyTicks.push(xMax);
    }

    // Spread only markers sharing a small screen cell. Keep spending exact.
    const cells = new Map();
    function markerX(customer, index, y) {
        const x = xPosition(customer.frequency);
        const clamp = (value) => Math.max(LEFT + radius, Math.min(RIGHT - radius, value));
        if (!mobile) return clamp(x + getJitter(customer.customerId, index));

        const key = Math.round(x / radius) + ":" + Math.round(y / radius);
        const count = cells.get(key) ?? 0;
        cells.set(key, count + 1);
        const offsets =
            x > RIGHT - 3 * radius
                ? [0, -2, -1]
                : x < LEFT + 3 * radius
                  ? [0, 2, 1]
                  : [0, 2, -2, 1, -1];
        return clamp(clamp(x) + offsets[count % offsets.length] * radius);
    }

    return (
        <section className="segmentation-chart-card">
            <div className="segmentation-chart-topbar">
                <div className="chart-heading">
                    <h3>Customer Segmentation</h3>
                    <p>Customer groups based on purchasing behavior</p>
                </div>

                {controls}
            </div>

            {points.length === 0 ? (
                <p>No customer data available for the chart.</p>
            ) : (
                <>
                    <div className="segmentation-chart-container" ref={container}>
                        <svg
                            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                            role="group"
                            aria-label="Customer segmentation scatter plot: purchase frequency versus total spending, colored by segment"
                        >
                            <text x={LEFT} y={mobile ? 16 : 14} className="segmentation-axis-title">
                                Total Spending
                            </text>

                            {/* Horizontal grid lines and readable spending values. */}
                            {yTicks.map((value) => {
                                const y = yPosition(value);

                                return (
                                    <g key={`y-${value}`}>
                                        <line
                                            x1={LEFT}
                                            x2={RIGHT}
                                            y1={y}
                                            y2={y}
                                            className="segmentation-grid-line"
                                        />

                                        <text
                                            x={LEFT - 12}
                                            y={y + 4}
                                            textAnchor="end"
                                            className="segmentation-tick"
                                        >
                                            {tickLabel(value)}
                                        </text>
                                    </g>
                                );
                            })}

                            {/* Frequency is an integer number of orders. */}
                            {frequencyTicks.map((value) => (
                                <text
                                    key={`x-${value}`}
                                    x={xPosition(value)}
                                    y={BOTTOM + 22}
                                    textAnchor="middle"
                                    className="segmentation-tick"
                                >
                                    {mobile ? tickLabel(value) : value}
                                </text>
                            ))}

                            {/* Each marker represents one real customer. */}
                            {points.map((customer, index) => {
                                const color =
                                    CLUSTER_COLORS[customer.cluster % CLUSTER_COLORS.length];

                                const y = yPosition(customer.monetary);
                                const jitteredX = markerX(customer, index, y);
                                const isActive = point?.customer === customer;
                                const markerProps = {
                                    "aria-label": `Customer ID: ${customer.customerId}`,
                                    onPointerEnter: (event) => {
                                        if (event.pointerType === "mouse")
                                            showPoint(event, customer, "hover");
                                    },
                                    onPointerLeave: (event) => hidePoint(event, "hover"),
                                    onFocus: (event) => {
                                        if (event.currentTarget.matches(":focus-visible")) {
                                            showPoint(event, customer, "focus");
                                        }
                                    },
                                    onBlur: (event) => hidePoint(event, "focus"),
                                    onClick: (event) => showPoint(event, customer, "press"),
                                    onKeyDown: (event) => {
                                        if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault();
                                            showPoint(event, customer, "focus");
                                        }
                                    }
                                };

                                return (
                                    <g key={customer.customerId ?? index}>
                                        <circle
                                            cx={jitteredX}
                                            cy={y}
                                            r={radius}
                                            className="segmentation-point"
                                            role="button"
                                            tabIndex={0}
                                            {...(isActive
                                                ? getReferenceProps(markerProps)
                                                : markerProps)}
                                        />
                                        <circle
                                            cx={jitteredX}
                                            cy={y}
                                            r={radius}
                                            fill={color}
                                            fillOpacity={0.75}
                                            className="segmentation-point-marker"
                                            aria-hidden="true"
                                        />
                                    </g>
                                );
                            })}

                            <text
                                x={mobile ? WIDTH / 2 : (LEFT + RIGHT) / 2}
                                y={HEIGHT - 8}
                                textAnchor="middle"
                                className="segmentation-axis-title"
                            >
                                Purchase Frequency (orders)
                            </text>
                        </svg>
                    </div>

                    {point && (
                        <FloatingPortal>
                            <div
                                ref={setFloating}
                                style={floatingStyles}
                                {...getFloatingProps({ className: "segmentation-tooltip" })}
                            >
                                <p>
                                    Customer ID <strong>{point.customer.customerId}</strong>
                                </p>
                                <dl>
                                    <dt>Segment</dt>
                                    <dd>{point.customer.cluster + 1}</dd>
                                    <dt>Purchase frequency</dt>
                                    <dd>{point.customer.frequency}</dd>
                                    <dt>Total spending</dt>
                                    <dd>{formatNumber(point.customer.monetary)}</dd>
                                    <dt>Recency (days)</dt>
                                    <dd>{point.customer.recency}</dd>
                                </dl>
                            </div>
                        </FloatingPortal>
                    )}

                    <div className="segmentation-legend" aria-label="Customer segment legend">
                        {profiles.map((profile) => (
                            <span key={profile.cluster} className="segmentation-legend-item">
                                <span
                                    className="segmentation-color-dot"
                                    style={{
                                        backgroundColor:
                                            CLUSTER_COLORS[profile.cluster % CLUSTER_COLORS.length]
                                    }}
                                />

                                <span>
                                    Segment {profile.cluster + 1} - {profile.label}
                                </span>
                            </span>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}
