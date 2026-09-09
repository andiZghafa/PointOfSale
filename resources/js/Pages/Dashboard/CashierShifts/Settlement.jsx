import React from "react";
import { Head, Link, usePage } from "@inertiajs/react";
import { IconArrowLeft, IconPrinter } from "@tabler/icons-react";

const currency = (value = 0) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    }).format(Number(value || 0));

const dateTime = (value, dateStyle = "medium") => {
    if (!value) return "-";

    return new Intl.DateTimeFormat("id-ID", {
        dateStyle,
        timeStyle: "short",
    }).format(new Date(value));
};

const paymentLabels = {
    cash: "Tunai",
    bank_transfer: "Transfer Bank",
    midtrans: "Midtrans",
    xendit: "Xendit",
    pay_later: "Bayar Nanti",
};

const statusLabels = {
    paid: "Lunas",
    pending: "Menunggu",
    failed: "Gagal",
    expired: "Kedaluwarsa",
};

function SummaryRow({ label, value, strong = false }) {
    return (
        <div className={`flex items-center justify-between gap-6 py-2 ${strong ? "border-t-2 border-slate-900 pt-3 font-bold" : "border-b border-slate-200"}`}>
            <span>{label}</span>
            <span className="text-right tabular-nums">{value}</span>
        </div>
    );
}

export default function Settlement({ settlement }) {
    const { storeProfile } = usePage().props;
    const { shift, totals, payment_breakdown: payments, products, transactions, returns } = settlement;
    const differenceClass = Number(shift.cash_difference) === 0
        ? "text-emerald-700"
        : "text-rose-700";

    return (
        <>
            <Head title={`Settlement Shift #${shift.id}`} />
            <style>{`
                @media print {
                    @page { size: A4 portrait; margin: 10mm; }
                    html, body { background: white !important; }
                    .settlement-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; max-width: none !important; }
                    .print-break-avoid { break-inside: avoid; }
                    thead { display: table-header-group; }
                    tr { break-inside: avoid; }
                }
            `}</style>

            <div className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900 print:bg-white print:p-0 sm:px-6">
                <div className="mx-auto mb-4 flex max-w-5xl items-center justify-between print:hidden">
                    <Link
                        href={route("cashier-shifts.show", shift.id)}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium shadow-sm transition hover:border-primary-300 hover:text-primary-600"
                    >
                        <IconArrowLeft size={18} />
                        Kembali ke detail shift
                    </Link>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary-500/25 transition hover:bg-primary-600"
                    >
                        <IconPrinter size={19} />
                        Cetak Settlement
                    </button>
                </div>

                <main className="settlement-sheet mx-auto max-w-5xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10">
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
                                <h1 className="text-xl font-extrabold uppercase tracking-wide">{storeProfile?.name || "Toko"}</h1>
                                {storeProfile?.address && <p className="mt-1 text-xs text-slate-600">{storeProfile.address}</p>}
                                <p className="mt-1 text-xs text-slate-600">
                                    {[storeProfile?.phone, storeProfile?.email].filter(Boolean).join(" • ")}
                                </p>
                            </div>
                        </div>
                        <div className="shrink-0 text-right">
                            <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary-600">Daily Settlement</p>
                            <h2 className="mt-1 text-2xl font-black">SHIFT #{shift.id}</h2>
                            <p className="mt-1 text-xs text-slate-500">Dicetak {dateTime(new Date().toISOString())}</p>
                        </div>
                    </header>

                    <section className="print-break-avoid grid gap-4 border-b border-slate-200 py-5 text-sm sm:grid-cols-4">
                        <div><p className="text-xs font-bold uppercase text-slate-500">Kasir</p><p className="mt-1 font-semibold">{shift.user?.name || "-"}</p></div>
                        <div><p className="text-xs font-bold uppercase text-slate-500">Outlet</p><p className="mt-1 font-semibold">{shift.warehouse?.name || "-"}</p></div>
                        <div><p className="text-xs font-bold uppercase text-slate-500">Mulai Shift</p><p className="mt-1 font-semibold">{dateTime(shift.opened_at)}</p></div>
                        <div><p className="text-xs font-bold uppercase text-slate-500">Tutup Shift</p><p className="mt-1 font-semibold">{dateTime(shift.closed_at)}</p></div>
                    </section>

                    <section className="print-break-avoid grid gap-8 py-6 sm:grid-cols-2">
                        <div>
                            <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide">Ringkasan Penjualan</h3>
                            <SummaryRow label={`Penjualan (${shift.transactions_count} transaksi)`} value={currency(totals.sales_total)} />
                            <SummaryRow label="Diskon" value={currency(totals.discount_total)} />
                            <SummaryRow label="Pajak" value={currency(totals.tax_total)} />
                            <SummaryRow label="Ongkir" value={currency(totals.shipping_total)} />
                            <SummaryRow label={`Retur (${shift.sales_returns_count} transaksi)`} value={`(${currency(totals.refund_total)})`} />
                            <SummaryRow label="Penjualan Bersih" value={currency(totals.net_sales_total)} strong />
                        </div>
                        <div>
                            <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide">Rekonsiliasi Kas</h3>
                            <SummaryRow label="Modal Awal" value={currency(shift.opening_cash)} />
                            <SummaryRow label="Penjualan Tunai" value={currency(shift.cash_sales_total)} />
                            <SummaryRow label="Refund Tunai" value={`(${currency(shift.cash_refund_total)})`} />
                            <SummaryRow label="Kas Seharusnya" value={currency(shift.expected_cash)} />
                            <SummaryRow label="Kas Aktual" value={currency(shift.actual_cash)} />
                            <div className={`flex items-center justify-between gap-6 border-t-2 border-slate-900 pt-3 font-bold ${differenceClass}`}>
                                <span>Selisih Kas</span><span className="tabular-nums">{currency(shift.cash_difference)}</span>
                            </div>
                        </div>
                    </section>

                    <section className="print-break-avoid mb-7">
                        <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">Pembayaran</h3>
                        <div className="overflow-hidden border border-slate-300">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-100 uppercase text-slate-600"><tr><th className="px-3 py-2">Metode</th><th className="px-3 py-2 text-center">Transaksi</th><th className="px-3 py-2 text-right">Lunas</th><th className="px-3 py-2 text-right">Belum Lunas</th><th className="px-3 py-2 text-right">Total</th></tr></thead>
                                <tbody>{payments.map((payment) => <tr key={payment.method} className="border-t border-slate-200"><td className="px-3 py-2 font-semibold">{paymentLabels[payment.method] || payment.method}</td><td className="px-3 py-2 text-center">{payment.transactions_count}</td><td className="px-3 py-2 text-right">{currency(payment.paid_total)}</td><td className="px-3 py-2 text-right">{currency(payment.pending_total)}</td><td className="px-3 py-2 text-right font-semibold">{currency(payment.total)}</td></tr>)}</tbody>
                            </table>
                        </div>
                    </section>

                    {products.length > 0 && (
                        <section className="mb-7">
                            <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">Produk Terjual ({totals.items_qty} item)</h3>
                            <div className="overflow-hidden border border-slate-300">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-100 uppercase text-slate-600"><tr><th className="w-10 px-3 py-2">No</th><th className="px-3 py-2">Produk</th><th className="px-3 py-2">SKU</th><th className="px-3 py-2 text-center">Qty</th><th className="px-3 py-2 text-right">Nilai</th></tr></thead>
                                    <tbody>{products.map((product, index) => <tr key={`${product.product_id}-${index}`} className="border-t border-slate-200"><td className="px-3 py-2">{index + 1}</td><td className="px-3 py-2 font-semibold">{product.title}</td><td className="px-3 py-2">{product.sku || "-"}</td><td className="px-3 py-2 text-center">{product.qty}</td><td className="px-3 py-2 text-right">{currency(product.total)}</td></tr>)}</tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    <section className="mb-7">
                        <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">Semua Transaksi</h3>
                        <div className="overflow-hidden border border-slate-300">
                            <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-100 uppercase text-slate-600"><tr><th className="px-3 py-2">Waktu / Invoice</th><th className="px-3 py-2">Pelanggan</th><th className="px-3 py-2">Item</th><th className="px-3 py-2">Pembayaran</th><th className="px-3 py-2 text-right">Total</th></tr></thead>
                                <tbody>
                                    {transactions.length > 0 ? transactions.map((transaction) => (
                                        <tr key={transaction.id} className="border-t border-slate-200 align-top">
                                            <td className="whitespace-nowrap px-3 py-2"><p>{dateTime(transaction.created_at)}</p><p className="font-bold">{transaction.invoice}</p></td>
                                            <td className="px-3 py-2">{transaction.customer}</td>
                                            <td className="px-3 py-2">{transaction.items.length > 0 ? transaction.items.map((item, index) => <p key={index}>{item.qty}× {item.title}</p>) : `${transaction.items_qty} item`}</td>
                                            <td className="px-3 py-2"><p className="font-semibold">{paymentLabels[transaction.payment_method] || transaction.payment_method}</p><p>{statusLabels[transaction.payment_status] || transaction.payment_status || "-"}</p></td>
                                            <td className="whitespace-nowrap px-3 py-2 text-right font-bold">{currency(transaction.grand_total)}</td>
                                        </tr>
                                    )) : <tr><td colSpan="5" className="px-3 py-6 text-center text-slate-500">Tidak ada transaksi pada shift ini.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {returns.length > 0 && (
                        <section className="print-break-avoid mb-7">
                            <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide">Rincian Retur</h3>
                            <div className="overflow-hidden border border-slate-300">
                                <table className="w-full text-left text-xs"><thead className="bg-slate-100 uppercase text-slate-600"><tr><th className="px-3 py-2">Kode</th><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Waktu</th><th className="px-3 py-2">Tipe</th><th className="px-3 py-2 text-right">Total</th></tr></thead><tbody>{returns.map((item) => <tr key={item.id} className="border-t border-slate-200"><td className="px-3 py-2 font-semibold">{item.code}</td><td className="px-3 py-2">{item.invoice || "-"}</td><td className="px-3 py-2">{dateTime(item.completed_at)}</td><td className="px-3 py-2">{item.return_type?.replaceAll("_", " ")}</td><td className="px-3 py-2 text-right">{currency(item.total)}</td></tr>)}</tbody></table>
                            </div>
                        </section>
                    )}

                    {(shift.notes || shift.close_notes) && <section className="print-break-avoid grid gap-4 border-t border-slate-200 pt-5 text-xs sm:grid-cols-2"><div><p className="font-bold uppercase text-slate-500">Catatan Pembukaan</p><p className="mt-1">{shift.notes || "-"}</p></div><div><p className="font-bold uppercase text-slate-500">Catatan Penutupan</p><p className="mt-1">{shift.close_notes || "-"}</p></div></section>}

                    <footer className="print-break-avoid mt-12 grid grid-cols-2 gap-16 text-center text-xs">
                        <div><p>Kasir</p><div className="h-16" /><p className="border-t border-slate-500 pt-2 font-semibold">{shift.user?.name || "(........................)"}</p></div>
                        <div><p>Supervisor / Penanggung Jawab</p><div className="h-16" /><p className="border-t border-slate-500 pt-2 font-semibold">{shift.closed_by?.name || "(........................)"}</p></div>
                    </footer>
                </main>
            </div>
        </>
    );
}
