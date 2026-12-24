import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import "./KpiCard.css";

// Display a reusable analytics KPI with an optional change or description.
export default function KpiCard({ title, value, change, description, valueRef }) {
    const hasChange = change !== null && change !== undefined && change !== "" && change !== "N/A";

    const isPositive = hasChange && String(change).startsWith("+");
    const isNegative = hasChange && String(change).startsWith("-");

    const trend = isPositive ? "positive" : isNegative ? "negative" : "neutral";

    const TrendIcon = isPositive ? ArrowUpRight : isNegative ? ArrowDownRight : Minus;

    return (
        <article className="kpi-card">
            <p className="kpi-card-title">{title}</p>

            <p
                ref={valueRef}
                className="kpi-card-value"
                title={value != null ? String(value) : undefined}
            >
                {value ?? "Not available"}
            </p>

            {hasChange ? (
                <div className="kpi-card-trend">
                    <span className={`kpi-card-change kpi-change-${trend}`}>
                        <TrendIcon size={18} strokeWidth={2} aria-hidden="true" />
                        <span>{change}</span>
                    </span>

                    <span className="kpi-card-caption">vs. previous month</span>
                </div>
            ) : description ? (
                <p className="kpi-card-caption">{description}</p>
            ) : (
                <p className="kpi-card-caption">Monthly change unavailable</p>
            )}
        </article>
    );
}
