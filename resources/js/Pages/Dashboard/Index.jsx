import DashboardLayout from "@/Layouts/DashboardLayout";
import { Head, Link } from "@inertiajs/react";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import Chart from "chart.js/auto";
import {
    IconBox,
    IconCategory,
    IconMoneybag,
    IconUsers,
    IconCoin,
    IconReceipt,
    IconTrendingUp,
    IconArrowUpRight,
    IconArrowDownRight,
    IconShoppingCart,
    IconChartBar,
    IconClock,
    IconAlertTriangle,
    IconPackageOff,
    IconTarget,
    IconMapPin,
    IconWallet,
} from "@tabler/icons-react";

const formatCurrency = (value = 0) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    }).format(value);

const formatCompact = (value = 0) =>
    new Intl.NumberFormat("id-ID", {
        notation: "compact",
        maximumFractionDigits: 1,
    }).format(value);

// Stat Card Component
function StatCard({
    title,
    value,
    subtitle,
    icon: Icon,
    variant = "surface",
    badgeClass = "",
    trend,
}) {
    const isFeatured = variant === "featured";

    return (
        <div
            className={`relative overflow-hidden rounded-2xl p-5 ${
                isFeatured
                    ? "bg-[#0d253d] dark:bg-slate-900 text-white border border-slate-800 shadow-sm"
                    : "bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-800 shadow-sm"
            }`}
        >
            {isFeatured && (
                <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/10 blur-2xl" />
            )}

            {/* Background Pattern */}
            <div
                className={`pointer-events-none absolute top-0 right-0 w-32 h-32 ${
                    isFeatured
                        ? "opacity-10 text-emerald-300"
                        : "opacity-[0.04] dark:opacity-[0.06] text-slate-900 dark:text-white"
                }`}
            >
                <Icon
                    size={128}
                    strokeWidth={0.5}
                    className="transform translate-x-8 -translate-y-8"
                />
            </div>

            <div className="relative z-10">
                <div className="flex items-center gap-2.5 mb-3">
                    <div
                        className={`p-2.5 rounded-xl ${
                            isFeatured
                                ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30"
                                : badgeClass
                        }`}
                    >
                        <Icon size={20} strokeWidth={1.75} />
                    </div>
                    <span
                        className={`text-sm font-medium ${
                            isFeatured
                                ? "text-slate-200"
                                : "text-slate-500 dark:text-slate-400"
                        }`}
                    >
                        {title}
                    </span>
                </div>

                <p
                    className={`text-3xl font-bold tracking-tight tabular-nums ${
                        isFeatured
                            ? "text-white"
                            : "text-slate-900 dark:text-white"
                    }`}
                >
                    {value}
                </p>

                {subtitle && (
                    <p
                        className={`mt-2 text-xs flex items-center gap-1 ${
                            isFeatured
                                ? "text-slate-300"
                                : trend === "up"
                                ? "font-medium text-emerald-700 dark:text-emerald-400"
                                : trend === "down"
                                ? "font-medium text-rose-600 dark:text-rose-400"
                                : "text-slate-500 dark:text-slate-400"
                        }`}
                    >
                        {trend === "up" && <IconArrowUpRight size={14} />}
                        {trend === "down" && <IconArrowDownRight size={14} />}
                        {subtitle}
                    </p>
                )}
            </div>
        </div>
    );
}

// Target Progress Card Component
function TargetCard({ title, current, target, icon: Icon }) {
    const { t } = useTranslation();
    const percentage = target > 0 ? Math.min((current / target) * 100, 100) : 0;
    const isAchieved = percentage >= 100;

    return (
        <div className="relative overflow-hidden rounded-2xl p-5 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-800 shadow-sm">
            {/* Background Pattern */}
            <div className="pointer-events-none absolute top-0 right-0 w-32 h-32 opacity-[0.04] dark:opacity-[0.06] text-slate-900 dark:text-white">
                <Icon
                    size={128}
                    strokeWidth={0.5}
                    className="transform translate-x-8 -translate-y-8"
                />
            </div>

            <div className="relative z-10">
                <div className="flex items-center gap-2.5 mb-3">
                    <div className="p-2.5 rounded-xl bg-primary-50 text-primary-700 ring-1 ring-primary-500/20 dark:bg-primary-950/60 dark:text-primary-400">
                        <Icon size={20} strokeWidth={1.75} />
                    </div>
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                        {title}
                    </span>
                </div>

                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                    {percentage.toFixed(0)}%
                </p>

                {/* Progress Bar */}
                <div className="mt-3 w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all duration-500 ${
                            isAchieved
                                ? "bg-emerald-500"
                                : "bg-primary-500"
                        }`}
                        style={{ width: `${percentage}%` }}
                    />
                </div>

                {target > 0 ? (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCurrency(current)} / {formatCurrency(target)}
                    </p>
                ) : (
                    <Link
                        href={route("settings.target")}
                        className="mt-2 inline-flex text-xs font-semibold text-primary-700 hover:underline dark:text-primary-400"
                    >
                        {t("dashboard.stats.setTarget")}
                    </Link>
                )}
            </div>
        </div>
    );
}

// Info Card Component
function InfoCard({ title, value, subtitle, icon: Icon }) {
    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {title}
                    </p>
                    <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {value}
                    </p>
                    {subtitle && (
                        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500 flex items-center gap-1">
                            <Icon size={14} />
                            {subtitle}
                        </p>
                    )}
                </div>
                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <Icon
                        size={24}
                        className="text-slate-600 dark:text-slate-400"
                        strokeWidth={1.5}
                    />
                </div>
            </div>
        </div>
    );
}

// List Card Component
function ListCard({ title, subtitle, icon: Icon, children, emptyMessage }) {
    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-primary-100 dark:bg-primary-900/30">
                        <Icon
                            size={18}
                            className="text-primary-600 dark:text-primary-400"
                        />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {title}
                        </h3>
                        {subtitle && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {subtitle}
                            </p>
                        )}
                    </div>
                </div>
            </div>
            <div className="p-5">
                {children || (
                    <div className="flex h-32 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
                        {emptyMessage}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function Dashboard({
    totalCategories,
    totalProducts,
    totalTransactions,
    totalCustomers,
    revenueTrend,
    totalRevenue,
    totalProfit,
    averageOrder,
    todayTransactions,
    todaySales = 0,
    todayProfit = 0,
    monthlyTarget = 0,
    currentMonthSales = 0,
    topProducts = [],
    slowMovingProducts = [],
    recentTransactions = [],
    topCustomers = [],
    topLocations = [],
    lowStockProducts = [],
    activeShifts = [],
}) {
    const { t } = useTranslation();
    const chartRef = useRef(null);
    const chartInstance = useRef(null);
    const revenueLabel = t("dashboard.chart.revenueLabel");

    const chartData = useMemo(() => revenueTrend ?? [], [revenueTrend]);

    // Setup chart
    useEffect(() => {
        if (!chartRef.current) return;

        if (chartInstance.current) {
            chartInstance.current.destroy();
            chartInstance.current = null;
        }

        if (!chartData.length) return;

        const labels = chartData.map((item) => item.label);
        const totals = chartData.map((item) => item.total);

        const ctx = chartRef.current.getContext("2d");
        const gradient = ctx.createLinearGradient(0, 0, 0, 200);
        gradient.addColorStop(0, "rgba(159, 187, 60, 0.28)");
        gradient.addColorStop(1, "rgba(159, 187, 60, 0.02)");

        chartInstance.current = new Chart(chartRef.current, {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: revenueLabel,
                        data: totals,
                        borderColor: "#9fbb3c",
                        backgroundColor: gradient,
                        borderWidth: 2,
                        fill: true,
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 6,
                        pointHoverBackgroundColor: "#9fbb3c",
                        pointHoverBorderColor: "#fff",
                        pointHoverBorderWidth: 2,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    intersect: false,
                    mode: "index",
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: "#1e293b",
                        titleColor: "#f1f5f9",
                        bodyColor: "#f1f5f9",
                        padding: 12,
                        borderRadius: 8,
                        displayColors: false,
                        callbacks: {
                            label: (ctx) => formatCurrency(ctx.raw),
                        },
                    },
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: (value) => formatCompact(value),
                            color: "#94a3b8",
                            font: { size: 11 },
                        },
                        grid: {
                            color: "rgba(148, 163, 184, 0.1)",
                            drawBorder: false,
                        },
                        border: { display: false },
                    },
                    x: {
                        ticks: {
                            color: "#94a3b8",
                            font: { size: 11 },
                        },
                        grid: { display: false },
                        border: { display: false },
                    },
                },
            },
        });

        return () => chartInstance.current?.destroy();
    }, [chartData, revenueLabel]);

    return (
        <>
            <Head title={t("dashboard.title")} />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                            {t("dashboard.title")}
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {t("dashboard.subtitle")}
                        </p>
                    </div>
                    <Link
                        href={route("transactions.index")}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0d253d] hover:bg-[#163554] text-white dark:bg-primary-500 dark:hover:bg-primary-400 dark:text-slate-950 text-sm font-semibold transition-colors shadow-sm"
                    >
                        <IconShoppingCart size={18} />
                        <span>{t("transactions.newTransaction")}</span>
                    </Link>
                </div>

                {/* Main Stat Cards - Reorganized */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                        title={t("dashboard.stats.todaySales")}
                        value={formatCurrency(todaySales)}
                        subtitle={t("dashboard.stats.todaySalesDesc")}
                        icon={IconCoin}
                        variant="featured"
                    />
                    <StatCard
                        title={t("dashboard.stats.todayProfit")}
                        value={formatCurrency(todayProfit)}
                        subtitle={t("dashboard.stats.todayProfitDesc")}
                        icon={IconTrendingUp}
                        badgeClass="bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/60 dark:text-emerald-400"
                        trend="up"
                    />
                    <TargetCard
                        title={t("dashboard.stats.monthlyTarget")}
                        current={currentMonthSales}
                        target={monthlyTarget}
                        icon={IconTarget}
                    />
                    <StatCard
                        title={t("dashboard.stats.todayTransactions")}
                        value={todayTransactions}
                        subtitle={t("dashboard.stats.transactionsDesc")}
                        icon={IconClock}
                        badgeClass="bg-sky-50 text-sky-600 ring-1 ring-sky-500/20 dark:bg-sky-950/60 dark:text-sky-400"
                    />
                </div>

                {/* Secondary Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <InfoCard
                        title={t("dashboard.widgets.totalCategories")}
                        value={totalCategories}
                        icon={IconCategory}
                    />
                    <InfoCard
                        title={t("dashboard.widgets.totalProducts")}
                        value={totalProducts}
                        icon={IconBox}
                    />
                    <InfoCard
                        title={t("dashboard.widgets.totalTransactions")}
                        value={totalTransactions}
                        icon={IconMoneybag}
                    />
                    <InfoCard
                        title={t("dashboard.stats.totalCustomers")}
                        value={totalCustomers}
                        icon={IconUsers}
                    />
                </div>

                {/* Revenue Chart - Full Width */}
                <ListCard
                    title={t("dashboard.chart.revenueTrend")}
                    subtitle={t("dashboard.chart.last12Data")}
                    icon={IconChartBar}
                    emptyMessage={t("dashboard.chart.emptyRevenue")}
                >
                    {chartData.length > 0 && (
                        <div className="h-72">
                            <canvas ref={chartRef} />
                        </div>
                    )}
                </ListCard>

                {/* Bottom Widgets */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    <ListCard
                        title={t("dashboard.cards.activeShifts")}
                        subtitle={t("dashboard.cards.activeShiftsSub")}
                        icon={IconWallet}
                        emptyMessage={t("dashboard.cards.activeShiftsEmpty")}
                    >
                        {activeShifts.length > 0 && (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {activeShifts.map((shift) => (
                                    <div
                                        key={shift.id}
                                        className="py-3 first:pt-0 last:pb-0"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                                                    {shift.user?.name || "-"}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {shift.transactions_count} {t("dashboard.cards.transactionsLower")}
                                                </p>
                                            </div>
                                            <span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                {formatCurrency(shift.expected_cash)}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </ListCard>

                    {/* Top Products */}
                    <ListCard
                        title={t("dashboard.cards.topProducts")}
                        subtitle={t("dashboard.cards.topProductsSub")}
                        icon={IconBox}
                        emptyMessage={t("dashboard.cards.emptyData")}
                    >
                        {topProducts.length > 0 && (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {topProducts.slice(0, 3).map((product, index) => (
                                    <div
                                        key={index}
                                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                                    >
                                        <div className="flex items-start gap-3 min-w-0 flex-1">
                                            <span className="w-7 h-7 shrink-0 rounded-full bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-400 text-sm font-semibold flex items-center justify-center">
                                                {index + 1}
                                            </span>
                                            <div className="space-y-1 min-w-0 flex-1">
                                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                                                    {product.name}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    SKU: {product.sku || "-"}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-base font-semibold text-primary-700 dark:text-primary-400 leading-tight tabular-nums">
                                                {product.qty}x
                                            </p>
                                            <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                                {t("dashboard.cards.sold")}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </ListCard>

                    {/* Slow Moving Products */}
                    <ListCard
                        title={t("dashboard.cards.slowMoving")}
                        subtitle={t("dashboard.cards.slowMovingSub")}
                        icon={IconPackageOff}
                        emptyMessage={t("dashboard.cards.slowMovingEmpty")}
                    >
                        {slowMovingProducts.length > 0 && (
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {slowMovingProducts.map((product, index) => (
                                    <li
                                        key={index}
                                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                                    >
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <span className="w-7 h-7 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-semibold flex items-center justify-center">
                                                {index + 1}
                                            </span>
                                            <span className="text-sm text-slate-700 dark:text-slate-300 min-w-0 flex-1 truncate">
                                                {product.name}
                                            </span>
                                        </div>
                                        <span className="shrink-0 text-xs text-warning-700 dark:text-warning-400 font-semibold tabular-nums">
                                            {product.stock} pcs
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </ListCard>

                    {/* Top Customers */}
                    <ListCard
                        title={t("dashboard.cards.topCustomers")}
                        subtitle={t("dashboard.cards.topCustomersSub")}
                        icon={IconUsers}
                        emptyMessage={t("dashboard.cards.emptyData")}
                    >
                        {topCustomers.length > 0 && (
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {topCustomers
                                    .slice(0, 5)
                                    .map((customer, index) => (
                                        <li
                                            key={index}
                                            className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                                        >
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <span className="w-7 h-7 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-semibold flex items-center justify-center">
                                                    {index + 1}
                                                </span>
                                                <span className="text-sm text-slate-700 dark:text-slate-300 min-w-0 flex-1 truncate">
                                                    {customer.name}
                                                </span>
                                            </div>
                                            <span className="shrink-0 text-xs text-slate-500 font-semibold tabular-nums">
                                                {customer.orders}x
                                            </span>
                                        </li>
                                    ))}
                            </ul>
                        )}
                    </ListCard>

                    {/* Top Locations */}
                    <ListCard
                        title={t("dashboard.cards.topLocations")}
                        subtitle={t("dashboard.cards.topLocationsSub")}
                        icon={IconMapPin}
                        emptyMessage={t("dashboard.cards.emptyData")}
                    >
                        {topLocations.length > 0 && (
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {topLocations.map((loc, index) => (
                                    <li
                                        key={index}
                                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                                    >
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <span className="w-7 h-7 shrink-0 rounded-full bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-400 text-sm font-semibold flex items-center justify-center">
                                                {index + 1}
                                            </span>
                                            <span className="text-sm text-slate-700 dark:text-slate-300 min-w-0 flex-1 truncate">
                                                {loc.name}
                                            </span>
                                        </div>
                                        <span className="shrink-0 text-xs text-slate-500 font-semibold tabular-nums">
                                            {loc.orders}x
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </ListCard>
                </div>

                {/* Recent Transactions */}
                <ListCard
                    title={t("dashboard.cards.recentTransactions")}
                    subtitle={t("dashboard.cards.recentTransactionsSub")}
                    icon={IconReceipt}
                    emptyMessage={t("dashboard.cards.recentTransactionsEmpty")}
                >
                    {recentTransactions.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {recentTransactions.map((trx, index) => (
                                <div
                                    key={index}
                                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                                >
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                            {trx.invoice}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            {trx.date} • {trx.customer}
                                        </p>
                                    </div>
                                    <p className="text-sm font-bold text-primary-700 dark:text-primary-400 tabular-nums">
                                        {formatCurrency(trx.total)}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}
                </ListCard>

                {/* Low Stock Highlight */}
                <ListCard
                    title={t("dashboard.cards.lowStock")}
                    subtitle={t("dashboard.cards.lowStockSub")}
                    icon={IconAlertTriangle}
                    emptyMessage={t("dashboard.cards.lowStockEmpty")}
                >
                    {lowStockProducts.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {lowStockProducts.map((product, index) => (
                                <div
                                    key={index}
                                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-800"
                                >
                                    <span className="text-sm font-semibold text-rose-800 dark:text-rose-200 min-w-0 flex-1 truncate">
                                        {product.name}
                                    </span>
                                    <span className="shrink-0 text-xs font-semibold text-rose-700 dark:text-rose-200 tabular-nums">
                                        {product.stock} pcs
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </ListCard>
            </div>
        </>
    );
}

Dashboard.layout = (page) => <DashboardLayout children={page} />;
