import React, { useEffect, useMemo, useState } from "react";
import { Head, router, useForm, usePage } from "@inertiajs/react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import Input from "@/Components/Dashboard/Input";
import toast from "react-hot-toast";
import {
    IconAlertTriangle,
    IconCalendarSearch,
    IconCash,
    IconListCheck,
    IconLock,
    IconRefresh,
    IconTrashX,
} from "@tabler/icons-react";

const rupiah = (value) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
    }).format(Number(value || 0));

const dateTime = (value) =>
    value
        ? new Intl.DateTimeFormat("id-ID", {
              dateStyle: "medium",
              timeStyle: "short",
          }).format(new Date(value))
        : "-";

function StatCard({ icon, label, value, danger = false }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div
                className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${
                    danger
                        ? "bg-danger-100 text-danger-600 dark:bg-danger-950/50"
                        : "bg-primary-100 text-primary-600 dark:bg-primary-950/50"
                }`}
            >
                {icon}
            </div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {label}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {value}
            </p>
        </div>
    );
}

export default function Cleanup({ filters, preview, confirmationText }) {
    const { security } = usePage().props;
    const [mode, setMode] = useState(filters.mode);
    const [date, setDate] = useState(filters.date);
    const [invoice, setInvoice] = useState(filters.invoice || "");
    const previewIsCurrent =
        preview !== null &&
        mode === filters.mode &&
        (mode === "invoice"
            ? invoice.trim() === (filters.invoice || "")
            : date === filters.date);

    const {
        data,
        setData,
        delete: destroy,
        processing,
        errors,
        clearErrors,
    } = useForm({
        mode: filters.mode,
        date: filters.date,
        invoice: filters.invoice || "",
        expected_count: preview?.count || 0,
        confirmation: "",
        _step_up_password: "",
    });

    useEffect(() => {
        setData((current) => ({
            ...current,
            mode: filters.mode,
            date: filters.date,
            invoice: filters.invoice || "",
            expected_count: preview?.count || 0,
            confirmation: "",
        }));
    }, [filters.mode, filters.date, filters.invoice, preview?.count]);

    const requiresPasswordConfirmation = useMemo(
        () =>
            !security?.stepUpFreshUntil ||
            new Date(security.stepUpFreshUntil).getTime() <= Date.now(),
        [security?.stepUpFreshUntil]
    );

    const showPreview = () => {
        clearErrors();
        router.get(
            route("transactions.cleanup"),
            {
                mode,
                date: mode === "invoice" ? undefined : date,
                invoice: mode === "invoice" ? invoice.trim() : undefined,
                preview: 1,
            },
            { preserveScroll: true, replace: true }
        );
    };

    const submitDelete = (event) => {
        event.preventDefault();

        destroy(route("transactions.cleanup.destroy"), {
            preserveScroll: true,
            onSuccess: () =>
                toast.success("Pembersihan transaksi berhasil dijalankan"),
            onError: () =>
                toast.error("Transaksi belum dihapus. Periksa isian kembali."),
        });
    };

    const canDelete =
        previewIsCurrent &&
        preview.count > 0 &&
        preview.open_shift_count === 0 &&
        data.confirmation === confirmationText &&
        (!requiresPasswordConfirmation || data._step_up_password.length > 0);
    const canPreview = mode === "invoice" ? invoice.trim().length > 0 : Boolean(date);

    return (
        <>
            <Head title="Pembersihan Transaksi" />

            <div className="mb-6">
                <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
                    <IconTrashX size={28} className="text-danger-500" />
                    Pembersihan Transaksi
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Hapus transaksi testing berdasarkan nomor transaksi, satu
                    tanggal, atau semua transaksi sebelum tanggal tertentu.
                </p>
            </div>

            <div className="mb-5 rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-900 dark:border-warning-900 dark:bg-warning-950/30 dark:text-warning-200">
                <div className="flex items-start gap-3">
                    <IconAlertTriangle className="mt-0.5 shrink-0" size={21} />
                    <div>
                        <p className="font-semibold">Penghapusan permanen</p>
                        <p className="mt-1 leading-6">
                            Detail barang, profit, piutang, retur, dan log approval
                            yang terkait ikut dibersihkan. Ringkasan shift dan loyalty
                            pelanggan dihitung ulang. Stok produk tidak berubah.
                        </p>
                    </div>
                </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
                    <label className="flex flex-col gap-2">
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            Cakupan penghapusan
                        </span>
                        <select
                            value={mode}
                            onChange={(event) => setMode(event.target.value)}
                            className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                            <option value="before">Sebelum tanggal</option>
                            <option value="exact">Tepat pada tanggal</option>
                            <option value="invoice">Nomor transaksi</option>
                        </select>
                    </label>

                    {mode === "invoice" ? (
                        <label className="flex flex-col gap-2">
                            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                Nomor transaksi
                            </span>
                            <input
                                type="text"
                                value={invoice}
                                onChange={(event) => setInvoice(event.target.value)}
                                placeholder="Contoh: TRX-1H3R6382AK"
                                className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            />
                        </label>
                    ) : (
                        <label className="flex flex-col gap-2">
                            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                Tanggal batas
                            </span>
                            <input
                                type="date"
                                max={new Date().toISOString().slice(0, 10)}
                                value={date}
                                onChange={(event) => setDate(event.target.value)}
                                className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            />
                        </label>
                    )}

                    <button
                        type="button"
                        onClick={showPreview}
                        disabled={!canPreview}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary-500 px-5 text-sm font-semibold text-white transition hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <IconCalendarSearch size={18} />
                        Tampilkan Preview
                    </button>
                </div>

                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    {mode === "invoice"
                        ? `Hanya transaksi dengan nomor ${invoice.trim() || "-"} yang akan dipilih.`
                        : mode === "before"
                        ? `Tanggal ${date || "-"} tidak ikut dihapus; hanya transaksi dari hari-hari sebelumnya.`
                        : `Hanya transaksi selama tanggal ${date || "-"} yang dipilih.`}
                </p>
            </div>

            {preview !== null && !previewIsCurrent && (
                <div className="mt-5 rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800 dark:border-warning-900 dark:bg-warning-950/30 dark:text-warning-300">
                    Filter berubah. Klik <strong>Tampilkan Preview</strong> lagi
                    sebelum melakukan penghapusan.
                </div>
            )}

            {previewIsCurrent && (
                <div className="mt-5 space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard
                            icon={<IconListCheck size={20} />}
                            label="Transaksi ditemukan"
                            value={`${preview.count} transaksi`}
                            danger={preview.count > 0}
                        />
                        <StatCard
                            icon={<IconCash size={20} />}
                            label="Total nilai"
                            value={rupiah(preview.grand_total)}
                        />
                        <StatCard
                            icon={<IconRefresh size={20} />}
                            label="Retur terkait"
                            value={`${preview.returns_count} retur`}
                        />
                        <StatCard
                            icon={<IconLock size={20} />}
                            label="Shift masih terbuka"
                            value={`${preview.open_shift_count} shift`}
                            danger={preview.open_shift_count > 0}
                        />
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                            <h2 className="font-semibold text-slate-900 dark:text-white">
                                Contoh transaksi yang akan dihapus
                            </h2>
                            <p className="mt-1 text-xs text-slate-500">
                                Rentang data: {dateTime(preview.first_transaction_at)} – {dateTime(preview.last_transaction_at)}
                            </p>
                        </div>

                        {preview.sample.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60">
                                        <tr>
                                            <th className="px-5 py-3">Invoice</th>
                                            <th className="px-5 py-3">Waktu</th>
                                            <th className="px-5 py-3">Kasir</th>
                                            <th className="px-5 py-3 text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {preview.sample.map((transaction) => (
                                            <tr key={transaction.id}>
                                                <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                                                    {transaction.invoice}
                                                    {transaction.is_sandbox && (
                                                        <span className="ml-2 rounded-full bg-warning-100 px-2 py-0.5 text-[10px] text-warning-700">
                                                            SANDBOX
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-3 text-slate-500">{dateTime(transaction.created_at)}</td>
                                                <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{transaction.cashier}</td>
                                                <td className="px-5 py-3 text-right font-semibold text-slate-900 dark:text-white">{rupiah(transaction.grand_total)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="p-8 text-center text-sm text-slate-500">
                                Tidak ada transaksi pada rentang ini.
                            </p>
                        )}
                    </div>

                    {preview.open_shift_count > 0 && (
                        <div className="rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-800 dark:border-danger-900 dark:bg-danger-950/30 dark:text-danger-300">
                            Penghapusan dikunci karena ada transaksi dari shift yang
                            masih terbuka. Tutup shift kasir terlebih dahulu.
                        </div>
                    )}

                    {preview.count > 0 && (
                        <form
                            onSubmit={submitDelete}
                            className="rounded-2xl border-2 border-danger-200 bg-white p-5 dark:border-danger-900 dark:bg-slate-900"
                        >
                            <h2 className="text-lg font-bold text-danger-700 dark:text-danger-400">
                                Konfirmasi penghapusan
                            </h2>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                Ketik <strong>{confirmationText}</strong> untuk
                                menghapus {preview.count} transaksi secara permanen.
                            </p>

                            <div className="mt-4 grid gap-4 md:grid-cols-2">
                                <Input
                                    label="Teks konfirmasi"
                                    type="text"
                                    value={data.confirmation}
                                    onChange={(event) =>
                                        setData("confirmation", event.target.value)
                                    }
                                    placeholder={confirmationText}
                                    errors={errors.confirmation || errors.expected_count}
                                />

                                {requiresPasswordConfirmation && (
                                    <Input
                                        label="Password admin"
                                        type="password"
                                        value={data._step_up_password}
                                        onChange={(event) =>
                                            setData("_step_up_password", event.target.value)
                                        }
                                        placeholder="Konfirmasi password akun"
                                        errors={errors._step_up_password}
                                    />
                                )}
                            </div>

                            {(errors.date || errors.invoice) && (
                                <p className="mt-3 text-sm text-danger-600">{errors.date || errors.invoice}</p>
                            )}

                            <button
                                type="submit"
                                disabled={!canDelete || processing}
                                className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-danger-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-danger-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <IconTrashX size={19} />
                                {processing
                                    ? "Sedang menghapus..."
                                    : `Hapus ${preview.count} Transaksi`}
                            </button>
                        </form>
                    )}
                </div>
            )}
        </>
    );
}

Cleanup.layout = (page) => <DashboardLayout children={page} />;
