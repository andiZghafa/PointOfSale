import React, { useEffect, useMemo, useState } from "react";
import { Head, router } from "@inertiajs/react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import InputSelect from "@/Components/Dashboard/InputSelect";
import Pagination from "@/Components/Dashboard/Pagination";
import {
    IconBox,
    IconCoin,
    IconDatabaseOff,
    IconDiscount2,
    IconFilter,
    IconReceipt,
    IconReceipt2,
    IconSearch,
    IconShoppingBag,
    IconX,
    IconFileSpreadsheet,
    IconTrendingUp,
} from "@tabler/icons-react";

// Summary Card Component
const SummaryCard = ({ icon, title, value, description, color }) => (
    <div
        className={`relative overflow-hidden rounded-2xl p-5 ${color} text-white shadow-lg`}
    >
        <div className="absolute top-0 right-0 w-24 h-24 opacity-20">
            {React.cloneElement(icon, {
                size: 96,
                strokeWidth: 0.5,
                className: "transform translate-x-4 -translate-y-4",
            })}
        </div>
        <div className="relative z-10">
            <div className="flex items-center gap-2 mb-2">
                <div className="p-2 rounded-xl bg-white/20">
                    {React.cloneElement(icon, { size: 18 })}
                </div>
                <span className="text-sm font-medium opacity-90">{title}</span>
            </div>
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-sm opacity-80 mt-1">{description}</p>
        </div>
    </div>
);

const defaultFilterState = {
    start_date: "",
    end_date: "",
    warehouse_ids: [],
    product_ids: [],
};

const formatCurrency = (value = 0) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    }).format(value);

const formatNumber = (value = 0) =>
    new Intl.NumberFormat("id-ID").format(value);

const formatTransactionDate = (value) => {
    if (!value) return "-";

    const normalized = /(Z|[+-]\d{2}:\d{2})$/.test(value)
        ? value
        : `${String(value).replace(" ", "T")}+07:00`;
    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
    }).format(date);
};

const castFilterString = (value) =>
    typeof value === "number" ? String(value) : value ?? "";

const castFilterArray = (value) => {
    if (Array.isArray(value)) return value.map(String);
    if (value === null || value === undefined || value === "") return [];
    return [String(value)];
};

const Products = ({
    products,
    details,
    summary,
    filters,
    warehouses = [],
    availableProducts = [],
}) => {
    const [showFilters, setShowFilters] = useState(false);
    const [filterData, setFilterData] = useState({
        ...defaultFilterState,
        start_date: castFilterString(filters?.start_date),
        end_date: castFilterString(filters?.end_date),
        warehouse_ids: castFilterArray(filters?.warehouse_ids),
        product_ids: castFilterArray(filters?.product_ids),
    });

    // Format products for InputSelect
    const productOptions = useMemo(
        () =>
            availableProducts.map((p) => ({
                id: p.id,
                name: `${p.title}${p.sku ? ` (${p.sku})` : ""}`,
            })),
        [availableProducts]
    );

    const warehousesFromFilters = useMemo(
        () =>
            warehouses.filter((warehouse) =>
                filterData.warehouse_ids.includes(String(warehouse.id))
            ),
        [warehouses, filterData.warehouse_ids]
    );

    const productsFromFilters = useMemo(
        () =>
            productOptions.filter((prod) =>
                filterData.product_ids.includes(String(prod.id))
            ),
        [productOptions, filterData.product_ids]
    );

    const [selectedWarehouses, setSelectedWarehouses] =
        useState(warehousesFromFilters);
    const [selectedProducts, setSelectedProducts] =
        useState(productsFromFilters);

    useEffect(
        () => setSelectedWarehouses(warehousesFromFilters),
        [warehousesFromFilters]
    );
    useEffect(
        () => setSelectedProducts(productsFromFilters),
        [productsFromFilters]
    );

    const handleSelectWarehouses = (selected) => {
        const next = Array.isArray(selected) ? selected : selected ? [selected] : [];
        setSelectedWarehouses(next);
        setFilterData((prev) => ({
            ...prev,
            warehouse_ids: next.map((w) => String(w.id)),
        }));
    };

    const handleSelectProducts = (selected) => {
        const next = Array.isArray(selected) ? selected : selected ? [selected] : [];
        setSelectedProducts(next);
        setFilterData((prev) => ({
            ...prev,
            product_ids: next.map((p) => String(p.id)),
        }));
    };

    const handleChange = (field, value) => {
        setFilterData((prev) => ({ ...prev, [field]: value }));
    };

    const applyFilters = (e) => {
        e?.preventDefault();
        const cleaned = {};
        Object.entries(filterData).forEach(([key, val]) => {
            if (Array.isArray(val) && val.length > 0) cleaned[key] = val;
            else if (typeof val === "string" && val.trim() !== "")
                cleaned[key] = val.trim();
        });
        router.get(route("reports.products.index"), cleaned, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const resetFilters = () => {
        setFilterData(defaultFilterState);
        setSelectedWarehouses([]);
        setSelectedProducts([]);
        router.get(route("reports.products.index"), {}, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const hasActiveFilters =
        Boolean(filterData.start_date) ||
        Boolean(filterData.end_date) ||
        filterData.warehouse_ids.length > 0 ||
        filterData.product_ids.length > 0;

    const buildExportUrl = () => {
        const params = new URLSearchParams();
        if (filterData.start_date) params.set("start_date", filterData.start_date);
        if (filterData.end_date) params.set("end_date", filterData.end_date);
        filterData.warehouse_ids.forEach((id) =>
            params.append("warehouse_ids[]", id)
        );
        filterData.product_ids.forEach((id) =>
            params.append("product_ids[]", id)
        );
        const query = params.toString();
        return `${route("reports.products.export")}${query ? `?${query}` : ""}`;
    };

    const rows = products?.data || [];
    const paginationLinks = products?.links || [];
    const currentPage = products?.current_page || 1;
    const perPage = products?.per_page || 10;
    const detailRows = details?.data || [];
    const detailPaginationLinks = details?.links || [];
    const detailCurrentPage = details?.current_page || 1;
    const detailPerPage = details?.per_page || 15;

    return (
        <>
            <Head title="Laporan Produk" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <IconBox size={28} className="text-primary-500" />
                            Laporan Penjualan Produk
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                            Rincian detail penjualan per produk, kuantitas terjual, diskon, dan omzet bersih
                        </p>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setShowFilters(!showFilters)}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border font-medium text-sm transition-all ${
                                hasActiveFilters || showFilters
                                    ? "bg-primary-50 border-primary-200 text-primary-700 dark:bg-primary-950/50 dark:border-primary-800 dark:text-primary-300"
                                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                            }`}
                        >
                            <IconFilter size={18} />
                            <span>Filter</span>
                            {hasActiveFilters && (
                                <span className="w-2 h-2 rounded-full bg-primary-500 animate-pulse" />
                            )}
                        </button>

                        <a
                            href={buildExportUrl()}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm shadow-sm transition-colors"
                        >
                            <IconFileSpreadsheet size={18} />
                            <span>Export Excel</span>
                        </a>
                    </div>
                </div>

                {/* Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <SummaryCard
                        icon={<IconBox />}
                        title="Produk Terjual"
                        value={`${formatNumber(summary.products_count)} SKU`}
                        description="Variasi produk"
                        color="bg-primary-500"
                    />
                    <SummaryCard
                        icon={<IconShoppingBag />}
                        title="Qty Terjual"
                        value={`${formatNumber(summary.total_qty)} Pcs`}
                        description="Total kuantitas item"
                        color="bg-primary-500"
                    />
                    <SummaryCard
                        icon={<IconReceipt2 />}
                        title="Penjualan Kotor"
                        value={formatCurrency(summary.gross_sales)}
                        description="Gross sales"
                        color="bg-primary-500"
                    />
                    <SummaryCard
                        icon={<IconDiscount2 />}
                        title="Total Diskon"
                        value={formatCurrency(summary.total_discount)}
                        description="Potongan harga produk"
                        color="bg-[#45c1d1]"
                    />
                    <SummaryCard
                        icon={<IconTrendingUp />}
                        title="Penjualan Bersih"
                        value={formatCurrency(summary.net_sales)}
                        description="Net sales produk"
                        color="bg-[#45c1d1]"
                    />
                    <SummaryCard
                        icon={<IconReceipt />}
                        title="Jumlah Transaksi"
                        value={`${formatNumber(summary.transactions_count)} Order`}
                        description="Total transaksi terkait"
                        color="bg-[#45c1d1]"
                    />
                </div>

                {/* Filters Panel */}
                {showFilters && (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 animate-slide-up">
                        <form onSubmit={applyFilters}>
                            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                        Tanggal Mulai
                                    </label>
                                    <input
                                        type="date"
                                        value={filterData.start_date}
                                        onChange={(e) =>
                                            handleChange(
                                                "start_date",
                                                e.target.value
                                            )
                                        }
                                        className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                        Tanggal Akhir
                                    </label>
                                    <input
                                        type="date"
                                        value={filterData.end_date}
                                        onChange={(e) =>
                                            handleChange(
                                                "end_date",
                                                e.target.value
                                            )
                                        }
                                        className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all text-sm"
                                    />
                                </div>
                                <InputSelect
                                    label="Tenant / Outlet"
                                    data={warehouses}
                                    selected={selectedWarehouses}
                                    setSelected={handleSelectWarehouses}
                                    placeholder="Semua tenant"
                                    multiple
                                    searchable
                                />
                                <InputSelect
                                    label="Pilih Produk"
                                    data={productOptions}
                                    selected={selectedProducts}
                                    setSelected={handleSelectProducts}
                                    placeholder="Semua produk"
                                    multiple
                                    searchable
                                />
                            </div>

                            <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                                {hasActiveFilters && (
                                    <button
                                        type="button"
                                        onClick={resetFilters}
                                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-sm font-medium"
                                    >
                                        <IconX size={18} />
                                        <span>Reset Filter</span>
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-medium transition-colors text-sm"
                                >
                                    <IconSearch size={18} />
                                    <span>Terapkan</span>
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        Ringkasan per Produk
                    </h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Akumulasi penjualan berdasarkan produk sesuai filter aktif.
                    </p>
                </div>

                {/* Product summary table */}
                {rows.length > 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            No
                                        </th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Nama Produk
                                        </th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            SKU
                                        </th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Kategori
                                        </th>
                                        <th className="px-4 py-3.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Qty Terjual
                                        </th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Penjualan Kotor (Gross)
                                        </th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Diskon
                                        </th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Penjualan Bersih (Net)
                                        </th>
                                        <th className="px-4 py-3.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Transaksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {rows.map((item, i) => (
                                        <tr
                                            key={item.product_id}
                                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                                        >
                                            <td className="px-4 py-3.5 text-sm text-slate-500 dark:text-slate-400">
                                                {i +
                                                    1 +
                                                    (currentPage - 1) * perPage}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm font-semibold text-slate-900 dark:text-white">
                                                {item.product_name}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 dark:text-slate-400 font-mono text-xs">
                                                {item.product_sku || "-"}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 dark:text-slate-400">
                                                <span className="px-2 py-0.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                    {item.category_name || "Tanpa Kategori"}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                <span className="px-2.5 py-0.5 text-xs font-semibold bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 rounded-full">
                                                    {formatNumber(item.total_qty)}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                                                {formatCurrency(item.gross_sales)}
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm">
                                                {Number(item.total_discount || 0) > 0 ? (
                                                    <span className="text-rose-600 dark:text-rose-400 font-medium">
                                                        -{formatCurrency(item.total_discount)}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">Rp 0</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm font-bold text-slate-900 dark:text-white">
                                                {formatCurrency(item.net_sales)}
                                            </td>
                                            <td className="px-4 py-3.5 text-center text-sm text-slate-600 dark:text-slate-400">
                                                <span className="px-2 py-0.5 rounded-md text-xs bg-slate-100 dark:bg-slate-800 font-medium">
                                                    {formatNumber(item.transactions_count)}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                {/* Totals Row */}
                                <tfoot>
                                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-bold text-slate-900 dark:text-white">
                                        <td
                                            colSpan={4}
                                            className="px-4 py-3.5 text-sm uppercase tracking-wider text-slate-700 dark:text-slate-300"
                                        >
                                            TOTAL KESELURUHAN ({summary.products_count} Produk)
                                        </td>
                                        <td className="px-4 py-3.5 text-center text-sm text-primary-700 dark:text-primary-300 font-bold">
                                            {formatNumber(summary.total_qty)} Pcs
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-sm font-bold">
                                            {formatCurrency(summary.gross_sales)}
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-sm text-rose-600 dark:text-rose-400 font-bold">
                                            {summary.total_discount > 0
                                                ? `-${formatCurrency(summary.total_discount)}`
                                                : "Rp 0"}
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-sm text-emerald-600 dark:text-emerald-400 font-extrabold">
                                            {formatCurrency(summary.net_sales)}
                                        </td>
                                        <td className="px-4 py-3.5 text-center text-sm font-bold">
                                            {formatNumber(summary.transactions_count)} Order
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                        <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                            <IconDatabaseOff
                                size={32}
                                className="text-slate-400"
                            />
                        </div>
                        <h3 className="text-lg font-medium text-slate-800 dark:text-slate-200 mb-1">
                            Tidak Ada Data
                        </h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Tidak ada penjualan produk sesuai filter yang dipilih.
                        </p>
                    </div>
                )}

                {paginationLinks.length > 3 && (
                    <Pagination links={paginationLinks} />
                )}

                <div className="pt-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        Detail Transaksi Produk
                    </h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Rincian nomor dan tanggal transaksi, kategori produk, serta tenant tempat penjualan.
                    </p>
                </div>

                {detailRows.length > 0 ? (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1280px]">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40">
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">No</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Nomor Transaksi</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tanggal Transaksi</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Produk</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Kategori</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tenant / Warehouse</th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Harga Satuan</th>
                                        <th className="px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Qty</th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Gross</th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Diskon</th>
                                        <th className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Net</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {detailRows.map((item, i) => (
                                        <tr
                                            key={item.detail_id}
                                            className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="px-4 py-3.5 text-sm text-slate-500 dark:text-slate-400">
                                                {i + 1 + (detailCurrentPage - 1) * detailPerPage}
                                            </td>
                                            <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                                                {item.transaction_number || "-"}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-600 dark:text-slate-400">
                                                {formatTransactionDate(item.transaction_date)}
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.product_name}</p>
                                                <p className="mt-0.5 font-mono text-xs text-slate-400">{item.product_sku || "-"}</p>
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 dark:text-slate-400">
                                                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                    {item.category_name || "Tanpa Kategori"}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 dark:text-slate-400">
                                                {item.warehouse_name || "Tanpa Tenant"}
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                                                {formatCurrency(item.unit_price)}
                                            </td>
                                            <td className="px-4 py-3.5 text-center text-sm font-semibold text-primary-700 dark:text-primary-300">
                                                {formatNumber(item.total_qty)}
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm text-slate-700 dark:text-slate-300">
                                                {formatCurrency(item.gross_sales)}
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm text-rose-600 dark:text-rose-400">
                                                {Number(item.total_discount || 0) > 0
                                                    ? `-${formatCurrency(item.total_discount)}`
                                                    : "Rp 0"}
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm font-bold text-slate-900 dark:text-white">
                                                {formatCurrency(item.net_sales)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        Tidak ada detail transaksi produk sesuai filter yang dipilih.
                    </div>
                )}

                {detailPaginationLinks.length > 3 && (
                    <Pagination links={detailPaginationLinks} />
                )}
            </div>
        </>
    );
};

Products.layout = (page) => <DashboardLayout children={page} />;

export default Products;
