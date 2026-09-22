import React, { useEffect, useRef } from "react";
import { Head, router } from "@inertiajs/react";
import { IconPrinter } from "@tabler/icons-react";
import { HoldReceipt } from "@/Components/Receipt/ThermalReceipt";

export default function HoldPrint({ hold, autoPrint = true }) {
    const printStarted = useRef(false);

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
        };
    }, [autoPrint]);

    return (
        <>
            <Head title="Cetak Open Bill" />
            <style>{`
                .hold-print-receipt { display: none; }
                @media print {
                    @page { size: 58mm auto; margin: 0; }
                    html, body { margin: 0 !important; padding: 0 !important; background: white !important; }
                    .hold-print-screen { display: none !important; }
                    .hold-print-receipt { display: block !important; width: 58mm; }
                }
            `}</style>

            <div className="hold-print-screen flex min-h-screen items-center justify-center bg-slate-100 px-4 text-center dark:bg-slate-950">
                <div>
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
                        <IconPrinter size={32} className="animate-pulse" />
                    </div>
                    <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
                        Mencetak Open Bill
                    </h1>
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        {hold?.label} sedang dikirim ke printer.
                    </p>
                </div>
            </div>

            <div className="hold-print-receipt">
                <HoldReceipt hold={hold} />
            </div>
        </>
    );
}
