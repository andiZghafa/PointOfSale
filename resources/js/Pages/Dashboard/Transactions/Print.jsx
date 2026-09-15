import React, { useEffect, useRef } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import { IconArrowLeft, IconPrinter, IconReceipt } from "@tabler/icons-react";
import ThermalReceipt, {
    KitchenReceipt,
} from "@/Components/Receipt/ThermalReceipt";

function ReceiptBatch({ transaction, store }) {
    return (
        <div className="receipt-print-batch">
            <section className="receipt-print-page">
                <ThermalReceipt
                    transaction={transaction}
                    storeName={store.name}
                    storeAddress={store.address}
                    storePhone={store.phone}
                    storeEmail={store.email}
                    storeWebsite={store.website}
                />
            </section>
            <section className="receipt-print-page receipt-kitchen-page">
                <KitchenReceipt transaction={transaction} />
            </section>
        </div>
    );
}

export default function Print({ transaction, autoPrint = false, canReprint = false }) {
    const { storeProfile } = usePage().props;
    const printStarted = useRef(false);
    const store = {
        name: storeProfile?.name || "Toko Anda",
        address: storeProfile?.address || "",
        phone: storeProfile?.phone || "",
        email: storeProfile?.email || "",
        website: storeProfile?.website || "",
    };

    useEffect(() => {
        if (!autoPrint || printStarted.current) return undefined;

        printStarted.current = true;
        let redirected = false;
        const returnToCashier = () => {
            if (redirected) return;
            redirected = true;
            router.visit(route("transactions.index"), { replace: true });
        };
        const timer = window.setTimeout(() => window.print(), 250);

        window.addEventListener("afterprint", returnToCashier, { once: true });

        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("afterprint", returnToCashier);
            printStarted.current = false;
        };
    }, [autoPrint]);

    return (
        <>
            <Head title="Cetak Struk Transaksi" />

            <style>{`
                .receipt-print-batch { display: none; }

                @media print {
                    @page { size: 80mm auto; margin: 0; }
                    html, body { margin: 0 !important; padding: 0 !important; background: white !important; }
                    .receipt-screen { display: none !important; }
                    .receipt-print-batch { display: block !important; width: 80mm; }
                    .receipt-print-page {
                        width: 80mm;
                        min-height: 1px;
                        page-break-after: always;
                        break-after: page;
                    }
                    .receipt-print-page:last-child {
                        page-break-after: auto;
                        break-after: auto;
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
                            Mencetak dua struk
                        </h1>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            Struk transaksi dan struk dapur sedang dikirim dalam satu pekerjaan cetak.
                        </p>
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
                                    onClick={() => window.print()}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-600"
                                >
                                    <IconPrinter size={18} />
                                    Cetak 2 Struk
                                </button>
                            )}
                        </div>

                        <div className="grid gap-6 lg:grid-cols-2">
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
                                    />
                                </div>
                            </section>
                            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                                <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
                                    <IconReceipt size={18} />
                                    Struk Dapur
                                </h2>
                                <div className="overflow-x-auto">
                                    <KitchenReceipt transaction={transaction} />
                                </div>
                            </section>
                        </div>
                    </div>
                )}
            </div>

            <ReceiptBatch transaction={transaction} store={store} />
        </>
    );
}
