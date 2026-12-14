import { useState } from "react";

import {
    autoUpdate,
    flip,
    FloatingPortal,
    offset,
    shift,
    useClick,
    useDismiss,
    useFloating,
    useFocus,
    useHover,
    useInteractions,
    useRole
} from "@floating-ui/react";

// Format numeric revenue values.
function formatRevenue(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2
    }).format(value);
}

// Display a sales cell with its explanatory information card.
export default function BestSalesDayCell({
    cell,
    month,
    weekday,
    variant = "grid",
    backgroundColor
}) {
    const [open, setOpen] = useState(false);

    const { refs, floatingStyles, context } = useFloating({
        open,
        onOpenChange: setOpen,
        placement: "top",
        whileElementsMounted: autoUpdate,
        middleware: [offset(12), flip(), shift({ padding: 12 })]
    });

    const hover = useHover(context, {
        mouseOnly: true,
        move: false
    });

    const focus = useFocus(context);
    const click = useClick(context, { ignoreMouse: true });
    const dismiss = useDismiss(context);
    const role = useRole(context, { role: "tooltip" });

    const { getReferenceProps, getFloatingProps } = useInteractions([
        hover,
        focus,
        click,
        dismiss,
        role
    ]);

    const isDetail = variant === "detail";
    const cellClass = isDetail ? "best-sales-day-value" : "best-sales-cell";

    // Missing observations are displayed without inventing revenue.
    if (!cell) {
        return (
            <div
                className={`${cellClass} ${cellClass}--empty`}
                aria-label={`${weekday}, ${month}: No observations`}
            >
                {isDetail ? "—" : null}
            </div>
        );
    }

    const countLabel = cell.daysCount === 1 ? "observed" : "observed";

    const weekdayPlural = cell.daysCount === 1 ? weekday : `${weekday}s`;

    return (
        <>
            <button
                type="button"
                ref={(node) => refs.setReference(node)}
                {...getReferenceProps({
                    "aria-label": `${weekday}, ${month}: average daily revenue ${formatRevenue(cell.averageRevenue)}`
                })}
                className={cellClass}
                style={{ backgroundColor }}
            >
                {isDetail ? formatRevenue(cell.averageRevenue) : null}
            </button>

            {open && (
                <FloatingPortal>
                    <div
                        ref={(node) => refs.setFloating(node)}
                        style={floatingStyles}
                        {...getFloatingProps({
                            className: "best-sales-tooltip"
                        })}
                    >
                        <div className="best-sales-tooltip__heading">
                            <h3>
                                {weekday}, {month}
                            </h3>
                            <p>Sales performance</p>
                        </div>

                        <div className="best-sales-tooltip__main">
                            <span>Average daily revenue</span>
                            <strong>{formatRevenue(cell.averageRevenue)}</strong>
                        </div>

                        <div className="best-sales-tooltip__stats">
                            <div>
                                <span>Total revenue</span>
                                <strong>{formatRevenue(cell.totalRevenue)}</strong>
                            </div>

                            <div>
                                <span>Observed days</span>
                                <strong>{cell.daysCount}</strong>
                            </div>
                        </div>

                        <div className="best-sales-tooltip__explanation">
                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="9" />
                                <path d="M12 11v5" />
                                <path d="M12 8h.01" />
                            </svg>

                            <div>
                                <h4>Explanation</h4>
                                <p>
                                    This value represents average revenue across {cell.daysCount}{" "}
                                    {countLabel} {weekdayPlural} in {month}. Days without records
                                    are excluded.
                                </p>
                            </div>
                        </div>
                    </div>
                </FloatingPortal>
            )}
        </>
    );
}
