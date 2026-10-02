import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import { Head, Link, useForm } from "@inertiajs/react";
import toast from "react-hot-toast";
import { IconArrowLeft, IconBluetooth, IconPrinter, IconRefresh } from "@tabler/icons-react";
import {
    isNativePrinterAvailable,
    listPairedPrinters,
    selectNativePrinter,
    testNativePrinter,
} from "@/lib/nativePrinter";

export default function Printer({ settings }) {
    const nativeAvailable = isNativePrinterAvailable();
    const [nativePrinters, setNativePrinters] = useState([]);
    const [selectedAddress, setSelectedAddress] = useState("");
    const [nativeLoading, setNativeLoading] = useState(false);
    const { data, setData, post, processing, errors } = useForm({
        printer_auto_print: settings.printer_auto_print || false,
        printer_paper_size: settings.printer_paper_size || "80mm",
    });

    const submit = (e) => {
        e.preventDefault();
        post(route("settings.printer.update"), {
            preserveScroll: true,
            onSuccess: () => toast.success("Pengaturan printer disimpan"),
            onError: () => toast.error("Gagal menyimpan"),
        });
    };

    const refreshNativePrinters = useCallback(async () => {
        if (!nativeAvailable) return;
        setNativeLoading(true);
        try {
            const result = await listPairedPrinters();
            setNativePrinters(result.printers || []);
            setSelectedAddress(result.selectedAddress || "");
        } catch (error) {
            toast.error(error?.message || "Tidak dapat membaca printer Bluetooth");
        } finally {
            setNativeLoading(false);
        }
    }, [nativeAvailable]);

    useEffect(() => {
        refreshNativePrinters();
    }, [refreshNativePrinters]);

    const chooseNativePrinter = async (address) => {
        setSelectedAddress(address);
        if (!address) return;
        setNativeLoading(true);
        try {
            await selectNativePrinter(address);
            toast.success("Printer default tablet disimpan");
        } catch (error) {
            toast.error(error?.message || "Printer gagal dipilih");
            await refreshNativePrinters();
        } finally {
            setNativeLoading(false);
        }
    };

    const handleTestPrint = async () => {
        setNativeLoading(true);
        try {
            await testNativePrinter();
            toast.success("Tes cetak berhasil dikirim");
        } catch (error) {
            toast.error(error?.message || "Tes cetak gagal");
        } finally {
            setNativeLoading(false);
        }
    };

    return (
        <>
            <Head title="Pengaturan Printer" />
            <div className="space-y-6">
                <div>
                    {nativeAvailable && (
                        <Link
                            href={route("transactions.index")}
                            className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-primary-600"
                        >
                            <IconArrowLeft size={18} />
                            Kembali ke POS
                        </Link>
                    )}
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <IconPrinter size={28} className="text-primary-500" />
                        Pengaturan Printer
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Atur printer thermal untuk cetak struk otomatis</p>
                </div>

                {nativeAvailable && (
                    <section className="max-w-lg space-y-4 rounded-2xl border border-primary-200 bg-white p-6 dark:border-primary-900 dark:bg-slate-900">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                                    <IconBluetooth size={20} className="text-primary-500" />
                                    Printer Bluetooth Tablet
                                </h2>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    Pasangkan printer dari pengaturan Bluetooth Android, lalu pilih sebagai printer default.
                                </p>
                            </div>
                            <button type="button" onClick={refreshNativePrinters} disabled={nativeLoading}
                                className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300">
                                <IconRefresh size={18} className={nativeLoading ? "animate-spin" : ""} />
                            </button>
                        </div>

                        <select value={selectedAddress} onChange={(event) => chooseNativePrinter(event.target.value)}
                            disabled={nativeLoading}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm dark:border-slate-700 dark:bg-slate-800">
                            <option value="">Pilih printer yang sudah dipasangkan</option>
                            {nativePrinters.map((printer) => (
                                <option key={printer.address} value={printer.address}>
                                    {printer.name} ({printer.address})
                                </option>
                            ))}
                        </select>

                        {nativePrinters.length === 0 && !nativeLoading && (
                            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                                Belum ada perangkat terpasang. Pair BP-LITE80D melalui Settings &gt; Bluetooth Android, kemudian tekan refresh.
                            </p>
                        )}

                        <button type="button" onClick={handleTestPrint}
                            disabled={nativeLoading || !selectedAddress}
                            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">
                            <IconPrinter size={18} />
                            Tes Cetak dan Cutter
                        </button>
                    </section>
                )}

                <form onSubmit={submit} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6 max-w-lg">
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Ukuran Kertas</label>
                        <select value={data.printer_paper_size} onChange={(e) => setData("printer_paper_size", e.target.value)}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm">
                            <option value="80mm">80 mm</option>
                            <option value="58mm">58 mm</option>
                        </select>
                    </div>

                    <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input type="checkbox" checked={data.printer_auto_print} onChange={(e) => setData("printer_auto_print", e.target.checked)}
                            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500" />
                        Cetak otomatis setelah transaksi
                    </label>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-sm text-slate-500 mb-3">
                            {nativeAvailable
                                ? "APK memakai printer Bluetooth default tablet. Pengaturan ini dipakai untuk format struk."
                                : "Browser memakai dialog cetak bawaan. Gunakan APK IDM POS untuk Bluetooth langsung tanpa aplikasi tambahan."}
                        </p>
                        <button type="submit" disabled={processing}
                            className="px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-medium transition-colors disabled:opacity-50">
                            {processing ? "Menyimpan..." : "Simpan Pengaturan"}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}

Printer.layout = (page) => <DashboardLayout children={page} />;
