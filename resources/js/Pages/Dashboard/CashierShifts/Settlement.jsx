import React, { useCallback, useState } from "react";
import { Head, Link, usePage } from "@inertiajs/react";
import {
    IconArrowLeft,
    IconPrinter,
} from "@tabler/icons-react";
import toast, { Toaster } from "react-hot-toast";
import {
    buildSettlementReceipt,
    isNativePrinterAvailable,
    printNativeText,
} from "@/lib/nativePrinter";

const currency = (value = 0) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    }).format(Number(value || 0));

const thermalCurrency = (value = 0) =>
    `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

const dateTime = (value) => {
    if (!value) return "-";

    return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    }).format(new Date(value));
};

const paymentLabels = {
    cash: "Tunai",
    edc: "EDC",
    bank_transfer: "Transfer Bank",
    midtrans: "Midtrans",
    xendit: "Xendit",
    pay_later: "Bayar Nanti",
};

const groupedProducts = (settlement) => {
    if (settlement?.product_groups?.length) {
        return settlement.product_groups;
    }

    const products = settlement?.products || [];
    return products.length
        ? [
              {
                  category_id: null,
                  category_name: "Tanpa Kategori",
                  qty: products.reduce((sum, product) => sum + Number(product.qty || 0), 0),
                  total: products.reduce((sum, product) => sum + Number(product.total || 0), 0),
                  products,
              },
          ]
        : [];
};

function SummaryRow({ label, value, strong = false }) {
    return (
        <div
            className={`flex items-center justify-between gap-6 py-2 ${
                strong
                    ? "border-t-2 border-slate-900 pt-3 font-bold"
                    : "border-b border-slate-200"
            }`}
        >
            <span>{label}</span>
            <span className="text-right tabular-nums">{value}</span>
        </div>
    );
}

function A4Settlement({ settlement, storeProfile }) {
    const {
        shift,
        totals,
        payment_breakdown: payments,
        products,
        transactions,
    } = settlement;
    const productGroups = groupedProducts(settlement);
    let productNumber = 0;
    const differenceClass =
        Number(shift.cash_difference) === 0
            ? "text-emerald-700"
            : "text-rose-700";

    return (
        <main className="settlement-a4 mx-auto max-w-5xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10">
            <header className="flex items-start justify-between gap-8 border-b-2 border-slate-900 pb-6">
                <div className="flex min-w-0 items-center gap-5">
                    {storeProfile?.logo ? (
                        <img
                            src={storeProfile.logo}
                            alt={storeProfile.name || "Logo toko"}
                            className="h-20 w-36 shrink-0 object-contain object-left"
                        />
                    ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-primary-500 text-3xl font-black text-white">
                            {(storeProfile?.name || "T").charAt(0)}
                        </div>
                    )}
                    <div className="min-w-0">
                        <h1 className="text-xl font-extrabold uppercase tracking-wide">
                            {storeProfile?.name || "Toko"}
                        </h1>
                        {storeProfile?.address && (
                            <p className="mt-1 text-xs text-slate-600">
                                {storeProfile.address}
                            </p>
                        )}
                        <p className="mt-1 text-xs text-slate-600">
                            {[storeProfile?.phone, storeProfile?.email]
                                .filter(Boolean)
                                .join(" • ")}
                        </p>
                    </div>
                </div>
                <div className="shrink-0 text-right">
                    <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary-600">
                        Daily Settlement
                    </p>
                    <h2 className="mt-1 text-2xl font-black">
                        SHIFT #{shift.id}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                        Dicetak {dateTime(new Date().toISOString())}
                    </p>
                </div>
            </header>

            <section className="print-break-avoid grid gap-4 border-b border-slate-200 py-5 text-sm sm:grid-cols-4">
                <div>
                    <p className="text-xs font-bold uppercase text-slate-500">Kasir</p>
                    <p className="mt-1 font-semibold">{shift.user?.name || "-"}</p>
                </div>
                <div>
                    <p className="text-xs font-bold uppercase text-slate-500">Outlet</p>
                    <p className="mt-1 font-semibold">{shift.warehouse?.name || "-"}</p>
                </div>
                <div>
                    <p className="text-xs font-bold uppercase text-slate-500">Mulai Shift</p>
                    <p className="mt-1 font-semibold">{dateTime(shift.opened_at)}</p>
                </div>
                <div>
                    <p className="text-xs font-bold uppercase text-slate-500">Tutup Shift</p>
                    <p className="mt-1 font-semibold">{dateTime(shift.closed_at)}</p>
                </div>
            </section>

            <section className="print-break-avoid grid gap-8 py-6 sm:grid-cols-2">
                <div>
                    <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide">
                        Ringkasan Penjualan
                    </h3>
                    <SummaryRow
                        label={`Penjualan (${shift.transactions_count} transaksi)`}
                        value={currency(totals.sales_total)}
                    />
                    <SummaryRow
                        label="Produk Terjual"
                        value={`${totals.items_qty} item`}
                        strong
                    />
                </div>
                <div>
                    <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide">
                        Rekonsiliasi Kas
                    </h3>
                    <SummaryRow label="Modal Awal" value={currency(shift.opening_cash)} />
                    <SummaryRow
                        label="Penjualan Tunai"
                        value={currency(shift.cash_sales_total)}
                    />
                    <SummaryRow label="Total Kas" value={currency(shift.expected_cash)} />
                    <SummaryRow label="Kas Aktual" value={currency(shift.actual_cash)} />
                    <div
                        className={`flex items-center justify-between gap-6 border-t-2 border-slate-900 pt-3 font-bold ${differenceClass}`}
                    >
                        <span>Selisih Kas</span>
                        <span className="tabular-nums">
                            {currency(shift.cash_difference)}
                        </span>
                    </div>
                </div>
            </section>

            <section className="print-break-avoid mb-7">
                <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">
                    Metode Pembayaran
                </h3>
                <div className="overflow-hidden border border-slate-300">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 uppercase text-slate-600">
                            <tr>
                                <th className="px-3 py-2">Metode</th>
                                <th className="px-3 py-2 text-center">Transaksi</th>
                                <th className="px-3 py-2 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {payments.map((payment) => (
                                <tr key={payment.method} className="border-t border-slate-200">
                                    <td className="px-3 py-2 font-semibold">
                                        {paymentLabels[payment.method] || payment.method}
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                        {payment.transactions_count}
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold">
                                        {currency(payment.total)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {products.length > 0 && (
                <section className="mb-7">
                    <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">
                        Produk Terjual ({totals.items_qty} item)
                    </h3>
                    <div className="overflow-hidden border border-slate-300">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-slate-100 uppercase text-slate-600">
                                <tr>
                                    <th className="w-10 px-3 py-2">No</th>
                                    <th className="px-3 py-2">Produk</th>
                                    <th className="px-3 py-2">SKU</th>
                                    <th className="px-3 py-2 text-center">Qty</th>
                                    <th className="px-3 py-2 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {productGroups.map((group, groupIndex) => (
                                    <React.Fragment
                                        key={`${group.category_id || "uncategorized"}-${groupIndex}`}
                                    >
                                        <tr className="border-t border-slate-300 bg-slate-100 font-bold text-slate-800">
                                            <td colSpan="3" className="px-3 py-2 uppercase">
                                                {group.category_name || "Tanpa Kategori"}
                                            </td>
                                            <td className="px-3 py-2 text-center">{group.qty}</td>
                                            <td className="px-3 py-2 text-right">{currency(group.total)}</td>
                                        </tr>
                                        {group.products.map((product, productIndex) => {
                                            productNumber += 1;

                                            return (
                                                <tr
                                                    key={`${product.product_id}-${productIndex}`}
                                                    className="border-t border-slate-200"
                                                >
                                                    <td className="px-3 py-2">{productNumber}</td>
                                                    <td className="px-3 py-2 font-semibold">{product.title}</td>
                                                    <td className="px-3 py-2">{product.sku || "-"}</td>
                                                    <td className="px-3 py-2 text-center">{product.qty}</td>
                                                    <td className="px-3 py-2 text-right">{currency(product.total)}</td>
                                                </tr>
                                            );
                                        })}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <section className="mb-7">
                <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">
                    Semua Transaksi
                </h3>
                <div className="overflow-hidden border border-slate-300">
                    <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-100 uppercase text-slate-600">
                            <tr>
                                <th className="px-3 py-2">Waktu / Invoice</th>
                                <th className="px-3 py-2">Item</th>
                                <th className="px-3 py-2">Pembayaran</th>
                                <th className="px-3 py-2 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {transactions.length > 0 ? (
                                transactions.map((transaction) => (
                                    <tr key={transaction.id} className="border-t border-slate-200 align-top">
                                        <td className="whitespace-nowrap px-3 py-2">
                                            <p>{dateTime(transaction.created_at)}</p>
                                            <p className="font-bold">{transaction.invoice}</p>
                                        </td>
                                        <td className="px-3 py-2">
                                            {transaction.items.length > 0
                                                ? transaction.items.map((item, index) => (
                                                      <p key={index}>{item.qty}× {item.title}</p>
                                                  ))
                                                : `${transaction.items_qty} item`}
                                        </td>
                                        <td className="px-3 py-2 font-semibold">
                                            {paymentLabels[transaction.payment_method] || transaction.payment_method}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-2 text-right font-bold">
                                            {currency(transaction.grand_total)}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="4" className="px-3 py-6 text-center text-slate-500">
                                        Tidak ada transaksi pada shift ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {(shift.notes || shift.close_notes) && (
                <section className="print-break-avoid grid gap-4 border-t border-slate-200 pt-5 text-xs sm:grid-cols-2">
                    <div>
                        <p className="font-bold uppercase text-slate-500">Catatan Pembukaan</p>
                        <p className="mt-1">{shift.notes || "-"}</p>
                    </div>
                    <div>
                        <p className="font-bold uppercase text-slate-500">Catatan Penutupan</p>
                        <p className="mt-1">{shift.close_notes || "-"}</p>
                    </div>
                </section>
            )}

            <footer className="print-break-avoid mt-12 grid grid-cols-4 gap-6 text-center text-xs">
                <div>
                    <p>Kasir</p>
                    <div className="h-16" />
                    <p className="border-t border-slate-500 pt-2 font-semibold">
                        {shift.user?.name || "(........................)"}
                    </p>
                </div>
                <div>
                    <p>Approval 1</p>
                    <div className="h-16" />
                    <p className="border-t border-slate-500 pt-2 font-semibold">
                        (........................)
                    </p>
                </div>
                <div>
                    <p>Approval 2</p>
                    <div className="h-16" />
                    <p className="border-t border-slate-500 pt-2 font-semibold">
                        (........................)
                    </p>
                </div>
                <div>
                    <p>Approval 3</p>
                    <div className="h-16" />
                    <p className="border-t border-slate-500 pt-2 font-semibold">
                        (........................)
                    </p>
                </div>
            </footer>
        </main>
    );
}

function Thermal80Settlement({ settlement, storeProfile }) {
    const { shift, totals, payment_breakdown: payments, products } = settlement;
    const productGroups = groupedProducts(settlement);
    const line = "=".repeat(32);
    const dashLine = "-".repeat(32);

    return (
        <main
            className="settlement-thermal font-mono text-sm font-bold leading-tight"
            style={{ width: "80mm", padding: "2mm" }}
        >
            {storeProfile?.logo && (
                <div className="mb-2 flex justify-center">
                    <img
                        src="/images/idm-putih.jpeg"
                        alt={storeProfile.name || "Logo toko"}
                        className="h-14 max-w-[58mm] object-contain grayscale"
                    />
                </div>
            )}
            <div className="mb-2 text-center">
                <p className="text-sm font-black uppercase">
                    {storeProfile?.name || "TOKO"}
                </p>
                {storeProfile?.address && <p className="text-xs">{storeProfile.address}</p>}
                {storeProfile?.phone && <p className="text-xs">Telp: {storeProfile.phone}</p>}
                <p className="mt-1 text-xs font-black">SETTLEMENT KASIR</p>
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>
            <div className="my-1">
                <div className="flex justify-between gap-3">
                    <span>No:</span>
                    <span>SHIFT #{shift.id}</span>
                </div>
                <div className="flex justify-between gap-3">
                    <span>Tgl:</span>
                    <span>{dateTime(shift.closed_at || shift.opened_at)}</span>
                </div>
                <div className="flex justify-between gap-3">
                    <span>Kasir:</span>
                    <span className="text-right">{shift.user?.name || "-"}</span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>
            <div className="my-1">
                {productGroups.length > 0 ? (
                    productGroups.map((group, groupIndex) => (
                        <div key={`${group.category_id || "uncategorized"}-${groupIndex}`} className="mb-2">
                            <p className="border-b border-black pb-0.5 text-center font-black uppercase">
                                {group.category_name || "Tanpa Kategori"}
                            </p>
                            {group.products.map((product, productIndex) => (
                                <div key={`${product.product_id}-${productIndex}`} className="mt-1">
                                    <p className="break-words font-bold">{product.title}</p>
                                    <div className="flex justify-between gap-3">
                                        <span>{product.qty}x</span>
                                        <span>{thermalCurrency(product.total)}</span>
                                    </div>
                                </div>
                            ))}
                            <div className="mt-1 flex justify-between gap-3 border-t border-dashed border-black pt-0.5">
                                <span>Subtotal ({group.qty}x)</span>
                                <span>{thermalCurrency(group.total)}</span>
                            </div>
                        </div>
                    ))
                ) : (
                    <p className="py-1 text-center">Tidak ada produk terjual</p>
                )}
            </div>

            <pre className="whitespace-pre-wrap">{dashLine}</pre>
            <div className="my-1">
                {payments.map((payment) => (
                    <div key={payment.method} className="flex justify-between gap-3">
                        <span>
                            {paymentLabels[payment.method] || payment.method} ({payment.transactions_count})
                        </span>
                        <span>{thermalCurrency(payment.total)}</span>
                    </div>
                ))}
                <div className="mt-1 flex justify-between border-t border-black pt-1 text-sm font-black">
                    <span>TOTAL</span>
                    <span>{thermalCurrency(totals.sales_total)}</span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{dashLine}</pre>
            <div className="my-1">
                <div className="flex justify-between gap-3">
                    <span>Total Kas</span>
                    <span>{thermalCurrency(shift.expected_cash)}</span>
                </div>
                <div className="flex justify-between gap-3 text-sm font-black">
                    <span>Kas Aktual</span>
                    <span>{thermalCurrency(shift.actual_cash)}</span>
                </div>
            </div>
            <pre className="whitespace-pre-wrap">{line}</pre>
            <p className="mt-2 text-center text-xs">Settlement selesai</p>
        </main>
    );
}

export default function Settlement({ settlement, format = "thermal80" }) {
    const { storeProfile } = usePage().props;
    const isA4 = format === "a4";
    const shift = settlement.shift;
    const nativePrinter = isNativePrinterAvailable();
    const [printing, setPrinting] = useState(false);

    const handlePrint = useCallback(async () => {
        if (isA4 || !nativePrinter) {
            window.print();
            return;
        }

        if (printing) return;

        setPrinting(true);
        try {
            await printNativeText(
                buildSettlementReceipt(settlement, storeProfile, 48)
            );
            toast.success("Settlement berhasil dicetak");
        } catch (error) {
            toast.error(
                error?.message ||
                    "Cetak Bluetooth gagal. Periksa printer default."
            );
        } finally {
            setPrinting(false);
        }
    }, [isA4, nativePrinter, printing, settlement, storeProfile]);

    return (
        <>
            <Head title={`Settlement Shift #${shift.id}`} />
            <Toaster position="top-right" />
            <style>{`
                @media print {
                    @page {
                        size: ${isA4 ? "A4 portrait" : "80mm auto"};
                        margin: ${isA4 ? "10mm" : "0"};
                    }
                    html, body { background: white !important; }
                    .settlement-a4,
                    .settlement-thermal {
                        box-shadow: none !important;
                        border: 0 !important;
                        margin: 0 !important;
                    }
                    .settlement-thermal {
                        width: 80mm !important;
                        padding: 0 !important;
                        font-size: 9pt !important;
                        line-height: 1.1 !important;
                    }
                    .settlement-thermal pre { margin: 0 !important; line-height: 0.9 !important; }
                    .settlement-thermal > div { margin-top: 2px !important; margin-bottom: 2px !important; }
                    .settlement-thermal .mb-1 { margin-bottom: 2px !important; }
                    .settlement-thermal img { height: 36px !important; }
                    .settlement-thermal .text-sm { font-size: 9pt !important; }
                    .settlement-thermal .text-xs { font-size: 8pt !important; }
                    .settlement-thermal .mt-2 { margin-top: 2px !important; }
                    .settlement-thermal .pt-1 { padding-top: 2px !important; }
                    .print-break-avoid { break-inside: avoid; }
                    thead { display: table-header-group; }
                    tr { break-inside: avoid; }
                }
            `}</style>

            <div className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900 print:bg-white print:p-0 sm:px-6">
                <div className="mx-auto mb-4 flex max-w-5xl flex-wrap items-center justify-between gap-3 print:hidden">
                    <Link
                        href={route("cashier-shifts.show", shift.id)}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium shadow-sm transition hover:border-primary-300 hover:text-primary-600"
                    >
                        <IconArrowLeft size={18} />
                        Kembali ke detail shift
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handlePrint}
                            disabled={printing}
                            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary-500/25 transition hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <IconPrinter size={19} />
                            {printing
                                ? "Mencetak..."
                                : `Cetak Settlement ${isA4 ? "A4" : "80mm"}`}
                        </button>
                    </div>
                </div>

                {!isA4 ? (
                    <div className="flex justify-center print:block">
                        <div className="bg-white p-4 shadow-xl print:p-0 print:shadow-none">
                            <Thermal80Settlement
                                settlement={settlement}
                                storeProfile={storeProfile}
                            />
                        </div>
                    </div>
                ) : (
                    <A4Settlement
                        settlement={settlement}
                        storeProfile={storeProfile}
                    />
                )}
            </div>
        </>
    );
}
