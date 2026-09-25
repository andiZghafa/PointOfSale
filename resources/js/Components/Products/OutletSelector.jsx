import React from "react";
import { IconBuildingStore, IconCheck } from "@tabler/icons-react";

export default function OutletSelector({
    warehouses = [],
    selectedIds = [],
    onChange,
    error,
}) {
    const selected = new Set(selectedIds.map(Number));
    const allSelected =
        warehouses.length > 0 &&
        warehouses.every((warehouse) => selected.has(Number(warehouse.id)));

    const toggle = (warehouseId) => {
        const id = Number(warehouseId);
        onChange(
            selected.has(id)
                ? selectedIds.filter((item) => Number(item) !== id)
                : [...selectedIds.map(Number), id]
        );
    };

    const toggleAll = () => {
        onChange(allSelected ? [] : warehouses.map((warehouse) => Number(warehouse.id)));
    };

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                        <IconBuildingStore size={18} />
                        Tampil di Outlet POS
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Pilih outlet yang boleh menampilkan dan menjual produk ini.
                        Perubahan pilihan tidak mengubah stok outlet.
                    </p>
                </div>

                {warehouses.length > 0 && (
                    <button
                        type="button"
                        onClick={toggleAll}
                        className="shrink-0 rounded-xl border border-primary-200 px-3 py-2 text-xs font-semibold text-primary-700 transition hover:bg-primary-50 dark:border-primary-800 dark:text-primary-300 dark:hover:bg-primary-950/40"
                    >
                        {allSelected ? "Batalkan semua" : "Pilih semua"}
                    </button>
                )}
            </div>

            {warehouses.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                    {warehouses.map((warehouse) => {
                        const checked = selected.has(Number(warehouse.id));

                        return (
                            <label
                                key={warehouse.id}
                                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${
                                    checked
                                        ? "border-primary-500 bg-primary-50 dark:bg-primary-950/30"
                                        : "border-slate-200 bg-slate-50 hover:border-primary-300 dark:border-slate-700 dark:bg-slate-800"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggle(warehouse.id)}
                                    className="rounded border-slate-300 text-primary-500 focus:ring-primary-500"
                                />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                                        {warehouse.name}
                                    </span>
                                    <span className="mt-0.5 block text-xs text-slate-500">
                                        {warehouse.code} · {warehouse.type === "main" ? "Utama" : "Cabang"}
                                    </span>
                                </span>
                                {checked && (
                                    <IconCheck
                                        size={18}
                                        className="shrink-0 text-primary-600"
                                    />
                                )}
                            </label>
                        );
                    })}
                </div>
            ) : (
                <div className="rounded-xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-700 dark:border-warning-900 dark:bg-warning-950/30 dark:text-warning-300">
                    Belum ada outlet aktif. Produk tetap dapat disimpan, tetapi
                    belum akan tampil pada POS.
                </div>
            )}

            {error && <p className="mt-3 text-xs text-danger-500">{error}</p>}

            {warehouses.length > 0 && selected.size === 0 && (
                <p className="mt-3 text-xs font-medium text-warning-600 dark:text-warning-400">
                    Produk tidak akan tampil pada POS mana pun sampai minimal satu
                    outlet dipilih.
                </p>
            )}
        </div>
    );
}
