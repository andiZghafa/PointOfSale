import React, { useMemo, useState } from "react";
import { Head, router, useForm } from "@inertiajs/react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import {
    IconBuildingStore,
    IconCheck,
    IconDeviceFloppy,
    IconSearch,
} from "@tabler/icons-react";
import toast from "react-hot-toast";

export default function Index({ warehouses = [], selectedWarehouseId, products = [] }) {
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const { data, setData, put, processing } = useForm({
        warehouse_id: selectedWarehouseId || "",
        product_ids: products.filter((product) => product.is_sellable).map((product) => product.id),
    });

    const categories = useMemo(
        () => [...new Set(products.map((product) => product.category).filter(Boolean))].sort(),
        [products]
    );

    const visibleProducts = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return products.filter((product) => {
            const matchesCategory = !category || product.category === category;
            const matchesSearch =
                !keyword ||
                [product.title, product.sku, product.barcode, product.category]
                    .filter(Boolean)
                    .some((value) => String(value).toLowerCase().includes(keyword));

            return matchesCategory && matchesSearch;
        });
    }, [products, search, category]);

    const selectedIds = new Set(data.product_ids.map(Number));
    const allVisibleSelected =
        visibleProducts.length > 0 && visibleProducts.every((product) => selectedIds.has(product.id));

    const toggleProduct = (productId) => {
        const id = Number(productId);
        setData(
            "product_ids",
            selectedIds.has(id)
                ? data.product_ids.filter((item) => Number(item) !== id)
                : [...data.product_ids, id]
        );
    };

    const toggleVisible = () => {
        const visibleIds = visibleProducts.map((product) => product.id);

        if (allVisibleSelected) {
            setData("product_ids", data.product_ids.filter((id) => !visibleIds.includes(Number(id))));
            return;
        }

        setData("product_ids", [...new Set([...data.product_ids.map(Number), ...visibleIds])]);
    };

    const changeWarehouse = (warehouseId) => {
        router.get(
            route("product-outlets.index"),
            { warehouse_id: warehouseId },
            { preserveScroll: true }
        );
    };

    const submit = (event) => {
        event.preventDefault();
        put(route("product-outlets.update"), {
            preserveScroll: true,
            onSuccess: () => toast.success("Mapping produk POS berhasil disimpan"),
            onError: () => toast.error("Mapping produk POS gagal disimpan"),
        });
    };

    return (
        <>
            <Head title="Mapping Produk POS" />

            <div className="space-y-6">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
                        <IconBuildingStore size={28} className="text-primary-500" />
                        Mapping Produk POS
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Tentukan produk yang boleh tampil dan dijual pada setiap outlet.
                    </p>
                </div>

                {warehouses.length === 0 ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-700">
                        Belum ada outlet aktif. Tambahkan outlet pada menu Gudang / Cabang terlebih dahulu.
                    </div>
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-3">
                            <div>
                                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Outlet
                                </label>
                                <select
                                    value={data.warehouse_id}
                                    onChange={(event) => changeWarehouse(event.target.value)}
                                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                    {warehouses.map((warehouse) => (
                                        <option key={warehouse.id} value={warehouse.id}>
                                            {warehouse.code} — {warehouse.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Cari produk
                                </label>
                                <div className="relative">
                                    <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                    <input
                                        value={search}
                                        onChange={(event) => setSearch(event.target.value)}
                                        placeholder="Nama, SKU, atau barcode"
                                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Kategori
                                </label>
                                <select
                                    value={category}
                                    onChange={(event) => setCategory(event.target.value)}
                                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                    <option value="">Semua kategori</option>
                                    {categories.map((item) => (
                                        <option key={item} value={item}>{item}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="font-semibold text-slate-900 dark:text-white">
                                        {data.product_ids.length} dari {products.length} produk aktif
                                    </p>
                                    <p className="text-xs text-slate-500">Stok produk tidak berubah saat mapping disimpan.</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={toggleVisible}
                                    className="rounded-xl border border-primary-200 px-4 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:border-primary-800 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                >
                                    {allVisibleSelected ? "Batalkan yang tampil" : "Pilih semua yang tampil"}
                                </button>
                            </div>

                            <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                                {visibleProducts.map((product) => {
                                    const checked = selectedIds.has(product.id);
                                    return (
                                        <label
                                            key={product.id}
                                            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${checked ? "border-primary-500 bg-primary-50 dark:bg-primary-950/30" : "border-slate-200 hover:border-primary-300 dark:border-slate-700"}`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleProduct(product.id)}
                                                className="mt-1 rounded border-slate-300 text-primary-500 focus:ring-primary-500"
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{product.title}</span>
                                                <span className="mt-1 block text-xs text-slate-500">{product.category || "Tanpa kategori"} · SKU {product.sku || "-"}</span>
                                                <span className="mt-2 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                                    {product.unlimited_stock ? "Stok unlimited" : `Stok outlet: ${product.stock}`}
                                                </span>
                                            </span>
                                            {checked && <IconCheck size={18} className="shrink-0 text-primary-600" />}
                                        </label>
                                    );
                                })}
                            </div>

                            {visibleProducts.length === 0 && (
                                <div className="p-10 text-center text-sm text-slate-500">Produk tidak ditemukan.</div>
                            )}
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={processing}
                                className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-primary-500/25 hover:bg-primary-600 disabled:opacity-50"
                            >
                                <IconDeviceFloppy size={18} />
                                {processing ? "Menyimpan..." : "Simpan Mapping"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </>
    );
}

Index.layout = (page) => <DashboardLayout children={page} />;
