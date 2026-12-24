import { formatMoney } from "../../utils/formatMoney.js";
import KpiCard from "./KpiCard";
import SalesDynamicsChart from "./SalesDynamicsChart";
import SalesByCategoryChart from "./SalesByCategoryChart.jsx";
import BestSalesDays from "./BestSalesDays";
import RevenueConcentrationChart from "./RevenueConcentrationChart";

// Display completed EDA calculations without managing their execution.
export default function EdaResultsView({ eda, valueRef }) {
    const {
        totalRevenue,
        numberOfOrders,
        averageOrderValue,
        uniqueCustomers,
        monthlyChanges,
        monthlySales,
        dailySales,
        salesByCategory,
        monthlySalesByCategory,
        dailySalesByCategory,
        salesPerformanceHeatmap,
        revenueConcentration
    } = eda;

    return (
        <div className="analysis-content">
            <div className="kpi-grid">
                <KpiCard
                    title="Total Sales"
                    valueRef={valueRef}
                    value={formatMoney(totalRevenue)}
                    change={monthlyChanges?.changes?.totalSales}
                />

                <KpiCard
                    title="Orders"
                    value={numberOfOrders?.toLocaleString()}
                    change={monthlyChanges?.changes?.orders}
                />

                <KpiCard
                    title="Customers"
                    value={uniqueCustomers?.toLocaleString()}
                    change={monthlyChanges?.changes?.customers}
                />

                <KpiCard
                    title="Average Order Value"
                    value={formatMoney(averageOrderValue)}
                    change={monthlyChanges?.changes?.averageOrderValue}
                />
            </div>

            <div className="analysis-charts-grid">
                <div className="analysis-charts-grid__wide">
                    <SalesDynamicsChart monthlySales={monthlySales} dailySales={dailySales} />
                </div>
                <SalesByCategoryChart
                    data={salesByCategory}
                    monthlyData={monthlySalesByCategory}
                    dailyData={dailySalesByCategory}
                />
                <RevenueConcentrationChart data={revenueConcentration} />
                <div className="analysis-charts-grid__wide">
                    <BestSalesDays data={salesPerformanceHeatmap} />
                </div>
            </div>
        </div>
    );
}
