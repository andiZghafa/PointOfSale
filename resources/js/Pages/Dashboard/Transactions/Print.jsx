import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import { IconArrowLeft, IconPrinter, IconReceipt } from "@tabler/icons-react";
import toast from "react-hot-toast";
import ThermalReceipt, {
    KitchenReceipt,
} from "@/Components/Receipt/ThermalReceipt";
import {
    buildKitchenReceipt,
    buildTransactionReceipt,
    isNativePrinterAvailable,
    printNativeText,
} from "@/lib/nativePrinter";

const hasKitchenItems = (transaction) =>
    (transaction?.details || []).some((item) => {
        if (
            item.kitchen_print_qty === null ||
            item.kitchen_print_qty === undefined
        ) {
            return Number(item.qty) > 0;
        }

        return Number(item.kitchen_print_qty) > 0;
    });

function ReceiptBatch({ transaction, store, printPhase, paperSize, receiptFontSize }) {
    return (
        <div className="receipt-print-batch">
            {printPhase === "transaction" ? (
                <section className="receipt-print-page">
                    <ThermalReceipt
                        transaction={transaction}
                        storeName={store.name}
                        storeAddress={store.address}
                        storePhone={store.phone}
                        storeEmail={store.email}
                        storeWebsite={store.website}
                        paperSize={paperSize}
                        fontSize={receiptFontSize}
                    />
                </section>
            ) : (
                <section className="receipt-print-page receipt-kitchen-page">
                    <KitchenReceipt transaction={transaction} fontSize={receiptFontSize} />
                </section>
            )}
        </div>
    );
}

export default function Print({
    transaction,
    autoPrint = false,
    canReprint = false,
    tenantSettings = {},
}) {
    const { storeProfile } = usePage().props;
    const paperSize =
        tenantSettings?.receipt_paper_size ||
        transaction?.warehouse?.receipt_paper_size ||
        "80mm";
    const kitchenEnabled =
        tenantSettings?.kitchen_receipt_enabled ??
        transaction?.warehouse?.kitchen_receipt_enabled ??
        true;
    const receiptFontSize = Math.min(
        10,
        Math.max(4.5, Number(tenantSettings?.receipt_font_size) || 5.5)
    );
    const kitchenColumns = receiptFontSize <= 6 ? 42 : receiptFontSize <= 7.5 ? 36 : 32;
    const printStarted = useRef(false);
    const printKitchen = kitchenEnabled && hasKitchenItems(transaction);
    const nativePrinter = isNativePrinterAvailable();
    const [printPhase, setPrintPhase] = useState("transaction");
    const [printError, setPrintError] = useState("");
    const [showPrintRecovery, setShowPrintRecovery] = useState(false);
    const printPhaseRef = useRef("transaction");
    const sequenceActiveRef = useRef(false);
    const returnToCashierRef = useRef(false);
    const printTimerRef = useRef(null);
    const recoveryTimerRef = useRef(null);
    const store = useMemo(
        () => ({
            name: storeProfile?.name || "Toko Anda",
            address: storeProfile?.address || "",
            phone: storeProfile?.phone || "",
            email: storeProfile?.email || "",
            website: storeProfile?.website || "",
        }),
        [
            storeProfile?.name,
            storeProfile?.address,
            storeProfile?.phone,
            storeProfile?.email,
            storeProfile?.website,
        ]
    );

    const printCurrentPhase = useCallback((phase) => {
        printPhaseRef.current = phase;
        setPrintPhase(phase);
        window.clearTimeout(printTimerRef.current);
        window.clearTimeout(recoveryTimerRef.current);
        recoveryTimerRef.current = window.setTimeout(
            () => setShowPrintRecovery(true),
            10000
        );
        printTimerRef.current = window.setTimeout(() => window.print(), 300);
    }, []);

    const startPrintSequence = useCallback(
        (returnToCashier = false) => {
            if (sequenceActiveRef.current) return;

            sequenceActiveRef.current = true;
            returnToCashierRef.current = returnToCashier;
            setPrintError("");
            setShowPrintRecovery(false);
            window.clearTimeout(recoveryTimerRef.current);
            recoveryTimerRef.current = window.setTimeout(
                () => setShowPrintRecovery(true),
                10000
            );

            if (nativePrinter) {
                const runNativePrint = async () => {
                    try {
                        const cols = paperSize === "58mm" ? 32 : 48;
                        printPhaseRef.current = "transaction";
                        setPrintPhase("transaction");
                        await printNativeText(
                            buildTransactionReceipt(transaction, store, cols),
                            {
                                compact: receiptFontSize < 8,
                                fontSize: receiptFontSize,
                            }
                        );

                        if (kitchenEnabled) {
                            const kitchen = buildKitchenReceipt(transaction, kitchenColumns);
                            if (kitchen.hasItems) {
                                printPhaseRef.current = "kitchen";
                                setPrintPhase("kitchen");
                                await printNativeText(kitchen.text, {
                                    compact: receiptFontSize < 8,
                                    fontSize: receiptFontSize,
                                });
                            }
                        }

                        if (returnToCashierRef.current) {
                            window.clearTimeout(recoveryTimerRef.current);
                            router.visit(route("transactions.index"), { replace: true });
                        } else {
                            toast.success("Struk berhasil dicetak");
                        }
                    } catch (error) {
                        const message =
                            error?.message ||
                            "Cetak Bluetooth gagal. Periksa printer default.";
                        setPrintError(message);
                        setShowPrintRecovery(true);
                        toast.error(message);
                    } finally {
                        sequenceActiveRef.current = false;
                    }
                };

                runNativePrint();
                return;
            }

            printCurrentPhase("transaction");
        },
        [kitchenColumns, kitchenEnabled, nativePrinter, paperSize, printCurrentPhase, receiptFontSize, store, transaction]
    );

    useEffect(() => {
        const handleAfterPrint = () => {
            if (!sequenceActiveRef.current) return;

            window.clearTimeout(recoveryTimerRef.current);

            if (printPhaseRef.current === "transaction" && printKitchen) {
                printCurrentPhase("kitchen");
                return;
            }

            sequenceActiveRef.current = false;
            if (returnToCashierRef.current) {
                router.visit(route("transactions.index"), { replace: true });
            }
        };

        window.addEventListener("afterprint", handleAfterPrint);

        return () => {
            window.removeEventListener("afterprint", handleAfterPrint);
            window.clearTimeout(printTimerRef.current);
            window.clearTimeout(recoveryTimerRef.current);
        };
    }, [printCurrentPhase, printKitchen]);

    useEffect(() => {
        if (!autoPrint || printStarted.current) return;

        printStarted.current = true;
        startPrintSequence(true);

        return () => {
            printStarted.current = false;
            sequenceActiveRef.current = false;
            window.clearTimeout(printTimerRef.current);
            window.clearTimeout(recoveryTimerRef.current);
        };
    }, [autoPrint, startPrintSequence]);

    const retryPrint = () => {
        sequenceActiveRef.current = false;
        window.clearTimeout(printTimerRef.current);
        window.clearTimeout(recoveryTimerRef.current);
        startPrintSequence(true);
    };

    return (
        <>
            <Head title="Cetak Struk Transaksi" />

            <style>{`
                .receipt-print-batch { display: none; }

                @media print {
                    @page { size: ${printPhase === "kitchen" ? "57mm" : paperSize} auto; margin: 0; }
                    html, body { margin: 0 !important; padding: 0 !important; background: white !important; }
                    .receipt-screen { display: none !important; }
                    .receipt-print-batch { display: block !important; width: ${printPhase === "kitchen" ? "57mm" : paperSize}; }
                    .receipt-print-page {
                        width: ${printPhase === "kitchen" ? "57mm" : paperSize};
                        min-height: 1px;
                    }
                    .receipt-kitchen-page { display: flex; justify-content: flex-start; }
                }
            `}</style>

            <div className="receipt-screen min-h-screen bg-slate-100 px-4 py-8 dark:bg-slate-950">
                {autoPrint ? (
                    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center text-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-100 text-primary-600 dark:bg-primary-950/50 dark:text-primary-300">
                            <IconPrinter size={32} className="animate-pulse" />
                        </div>
                        <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
                            {printPhase === "kitchen"
                                ? "Mencetak struk dapur"
                                : "Mencetak struk transaksi"}
                        </h1>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            {nativePrinter
                                ? "Struk dikirim langsung ke printer Bluetooth tanpa preview."
                                : printPhase === "kitchen"
                                ? "Dialog cetak kedua berisi tambahan item untuk dapur."
                                : printKitchen
                                ? "Setelah dialog ini selesai, dialog struk dapur akan muncul otomatis."
                                : "Tidak ada item baru untuk dapur, jadi hanya struk transaksi yang dicetak."}
                        </p>
                        {(printError || showPrintRecovery) && (
                            <div className="mt-5 space-y-3">
                                <p className={`rounded-xl px-4 py-3 text-sm ${
                                    printError
                                        ? "bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
                                        : "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300"
                                }`}>
                                    {printError || "Struk belum keluar? Pastikan printer aktif lalu coba cetak kembali."}
                                </p>
                                <button
                                    type="button"
                                    onClick={retryPrint}
                                    className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-600"
                                >
                                    <IconPrinter size={18} />
                                    Coba Cetak Lagi
                                </button>
                                {nativePrinter && (
                                    <Link
                                        href={route("settings.printer")}
                                        className="ml-2 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                    >
                                        Atur Printer
                                    </Link>
                                )}
                                <div>
                                    <Link
                                        href={route("transactions.index")}
                                        className="text-xs font-semibold text-slate-500 hover:text-primary-600"
                                    >
                                        Kembali ke kasir tanpa mencetak
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="mx-auto max-w-4xl space-y-6">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <Link
                                href={route("transactions.history")}
                                className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-primary-600"
                            >
                                <IconArrowLeft size={18} />
                                Kembali ke riwayat transaksi
                            </Link>
                            {canReprint && (
                                <button
                                    type="button"
                                    onClick={() => startPrintSequence(false)}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-600"
                                >
                                    <IconPrinter size={18} />
                                    {printKitchen ? "Cetak 2 Tahap" : "Cetak Struk Transaksi"}
                                </button>
                            )}
                        </div>

                        <div className={`grid gap-6 ${printKitchen ? "lg:grid-cols-2" : ""}`}>
                            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                                <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
                                    <IconReceipt size={18} />
                                    Struk Transaksi
                                </h2>
                                <div className="overflow-x-auto">
                                    <ThermalReceipt
                                        transaction={transaction}
                                        storeName={store.name}
                                        storeAddress={store.address}
                                        storePhone={store.phone}
                                        storeEmail={store.email}
                                        storeWebsite={store.website}
                                        paperSize={paperSize}
                                        fontSize={receiptFontSize}
                                    />
                                </div>
                            </section>
                            {printKitchen && (
                                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                                    <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
                                        <IconReceipt size={18} />
                                        Struk Dapur
                                    </h2>
                                    <div className="overflow-x-auto">
                                        <KitchenReceipt
                                            transaction={transaction}
                                            fontSize={receiptFontSize}
                                        />
                                    </div>
                                </section>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <ReceiptBatch
                transaction={transaction}
                store={store}
                printPhase={printPhase}
                paperSize={paperSize}
                receiptFontSize={receiptFontSize}
            />
        </>
    );
}
