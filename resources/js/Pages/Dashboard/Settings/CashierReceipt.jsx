import React from "react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import { Head, Link, useForm } from "@inertiajs/react";
import toast from "react-hot-toast";
import {
    IconArrowLeft,
    IconBuildingWarehouse,
    IconCheck,
    IconChefHat,
    IconDiscount2,
    IconFileDescription,
    IconPrinter,
} from "@tabler/icons-react";
import { UiScaleControl } from "@/Components/Common/UiScaleControl";

export default function CashierReceipt({ tenant, settings }) {
    const { data, setData, put, processing, errors } = useForm({
        receipt_paper_size: settings?.receipt_paper_size || "80mm",
        kitchen_receipt_enabled: settings?.kitchen_receipt_enabled ?? true,
        allowed_discount_types: settings?.allowed_discount_types || "both",
    });

    const submit = (e) => {
        e.preventDefault();
        put(route("cashier.receipt-settings.update"), {
            preserveScroll: true,
            onSuccess: () => toast.success("Pengaturan struk tenant berhasil disimpan"),
            onError: () => toast.error("Gagal menyimpan pengaturan struk"),
        });
    };

    return (
        <DashboardLayout>
            <Head title={`Format Struk - ${tenant?.name || "Tenant"}`} />

            <div className="max-w-4xl mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-950/50 dark:text-primary-400">
                                <IconFileDescription size={24} />
                            </div>
                            <div>
                                <h1 className="text-xl font-bold text-slate-800 dark:text-white">
                                    Pengaturan Struk Kasir
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                    Kustomisasi format cetak struk dan diskon khusus tenant Anda
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href={route("transactions.index")}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white dark:border-slate-700 shadow-sm transition-all"
                        >
                            <IconArrowLeft size={16} />
                            <span>Kembali ke POS</span>
                        </Link>
                    </div>
                </div>

                {/* Tenant Info Card */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-primary-500/10 via-accent-500/10 to-transparent border border-primary-100 dark:border-primary-900/40">
                    <div className="flex items-start gap-3.5">
                        <div className="p-2 rounded-lg bg-primary-600 text-white shrink-0 mt-0.5">
                            <IconBuildingWarehouse size={18} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                    {tenant?.name || "Outlet Kasir"}
                                </span>
                                {tenant?.code && (
                                    <span className="px-2 py-0.5 text-xs font-mono font-medium rounded-md bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                        {tenant.code}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                                {tenant?.address || "Tidak ada alamat tercatat"}
                            </p>
                            <p className="text-xs text-primary-700 dark:text-primary-300 mt-2 font-medium">
                                * Pengaturan di halaman ini tersimpan spesifik per tenant dan hanya dapat diubah oleh peran kasir.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Settings Form */}
                <form onSubmit={submit} className="space-y-6">
                    {/* Paper Size Setting */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <IconPrinter size={20} className="text-primary-600 dark:text-primary-400" />
                            <div>
                                <h2 className="text-base font-semibold text-slate-800 dark:text-white">
                                    Ukuran Kertas Struk
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Pilih lebar kertas printer kasir yang digunakan di tenant ini
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                            <button
                                type="button"
                                onClick={() => setData("receipt_paper_size", "58mm")}
                                className={`text-left p-4 rounded-xl border-2 transition-all relative ${
                                    data.receipt_paper_size === "58mm"
                                        ? "border-primary-600 bg-primary-50/50 dark:bg-primary-950/30 dark:border-primary-500"
                                        : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="font-bold text-slate-900 dark:text-white text-base">
                                        58 mm
                                    </span>
                                    {data.receipt_paper_size === "58mm" && (
                                        <span className="p-1 rounded-full bg-primary-600 text-white">
                                            <IconCheck size={14} />
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Ukuran ringkas (32 kolom). Cocok untuk mobile printer Bluetooth portabel atau struk mini EDC.
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setData("receipt_paper_size", "80mm")}
                                className={`text-left p-4 rounded-xl border-2 transition-all relative ${
                                    data.receipt_paper_size === "80mm"
                                        ? "border-primary-600 bg-primary-50/50 dark:bg-primary-950/30 dark:border-primary-500"
                                        : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="font-bold text-slate-900 dark:text-white text-base">
                                        80 mm
                                    </span>
                                    {data.receipt_paper_size === "80mm" && (
                                        <span className="p-1 rounded-full bg-primary-600 text-white">
                                            <IconCheck size={14} />
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Ukuran standar (48 kolom). Format kasir penuh dengan detail transaksi, subtotal, dan pajak.
                                </p>
                            </button>
                        </div>
                        {errors.receipt_paper_size && (
                            <p className="text-xs text-danger-600 mt-1">
                                {errors.receipt_paper_size}
                            </p>
                        )}
                    </div>

                    {/* Kitchen Receipt Setting */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <IconChefHat size={20} className="text-amber-500" />
                            <div>
                                <h2 className="text-base font-semibold text-slate-800 dark:text-white">
                                    Struk Dapur (Kitchen Receipt)
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Pengaturan pencetakan tiket pesanan dapur
                                </p>
                            </div>
                        </div>

                        <label className="flex items-start gap-3.5 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors">
                            <input
                                type="checkbox"
                                checked={data.kitchen_receipt_enabled}
                                onChange={(e) =>
                                    setData("kitchen_receipt_enabled", e.target.checked)
                                }
                                className="mt-1 h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-800"
                            />
                            <div className="space-y-0.5">
                                <span className="text-sm font-semibold text-slate-800 dark:text-white block">
                                    Wajibkan Struk Dapur
                                </span>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Jika diaktifkan, struk khusus pesanan dapur akan otomatis diikutsertakan saat mencetak transaksi kasir. Matikan opsi ini jika tenant tidak memiliki bagian dapur.
                                </p>
                            </div>
                        </label>
                        {errors.kitchen_receipt_enabled && (
                            <p className="text-xs text-danger-600 mt-1">
                                {errors.kitchen_receipt_enabled}
                            </p>
                        )}
                    </div>

                    {/* Allowed Discount Types Setting */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <IconDiscount2 size={20} className="text-emerald-600 dark:text-emerald-400" />
                            <div>
                                <h2 className="text-base font-semibold text-slate-800 dark:text-white">
                                    Jenis Diskon Manual yang Diizinkan
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Atur tipe input diskon manual yang boleh digunakan kasir pada layar pembayaran
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            {[
                                {
                                    value: "both",
                                    label: "Semua (Rp & %)",
                                    desc: "Kasir bebas memilih input Rupiah atau Persentase",
                                },
                                {
                                    value: "rupiah",
                                    label: "Hanya Rupiah (Rp)",
                                    desc: "Hanya nilai nominal Rupiah langsung",
                                },
                                {
                                    value: "percent",
                                    label: "Hanya Persen (%)",
                                    desc: "Hanya diskon persentase (0 - 100%)",
                                },
                            ].map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setData("allowed_discount_types", opt.value)}
                                    className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                                        data.allowed_discount_types === opt.value
                                            ? "border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 dark:border-emerald-500"
                                            : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1.5">
                                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                                            {opt.label}
                                        </span>
                                        {data.allowed_discount_types === opt.value && (
                                            <span className="p-0.5 rounded-full bg-emerald-600 text-white">
                                                <IconCheck size={12} />
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                        {opt.desc}
                                    </p>
                                </button>
                            ))}
                        </div>
                        {errors.allowed_discount_types && (
                            <p className="text-xs text-danger-600 mt-1">
                                {errors.allowed_discount_types}
                            </p>
                        )}
                    </div>

                    {/* Submit Actions */}
                    <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-primary-600 hover:bg-primary-700 active:bg-primary-800 disabled:opacity-60 shadow-sm transition-all"
                        >
                            {processing ? "Menyimpan..." : "Simpan Pengaturan Tenant"}
                        </button>
                    </div>
                </form>

                {/* In-App UI Scale Setting Card */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
                    <UiScaleControl />
                </div>
            </div>
        </DashboardLayout>
    );
}
