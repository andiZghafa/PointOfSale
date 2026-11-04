import React from "react";

/**
 * ThermalReceipt - Receipt template optimized for thermal printers (58mm/80mm)
 *
 * Features:
 * - Monospace font for alignment
 * - Fixed width for thermal paper
 * - No colors (thermal printers are B&W)
 * - Simple lines using dashes
 * - Compact layout
 */
export default function ThermalReceipt({
    transaction,
    storeName = "TOKO ANDA",
    storeAddress = "",
    storePhone = "",
    storeEmail = "",
    storeWebsite = "",
    paperSize = "80mm",
    fontSize = 5.5,
}) {
    const is58mm = paperSize === "58mm";
    const normalizedFontSize = Math.min(10, Math.max(4.5, Number(fontSize) || 5.5));
    const headingFontSize = Math.min(11, normalizedFontSize + 1);
    const formatPrice = (price = 0) => {
        return "Rp " + Number(price || 0).toLocaleString("id-ID");
    };

    const formatDate = (value) => {
        return new Date(value).toLocaleString("id-ID", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const items = transaction?.details ?? [];
    const promoDiscount = items.reduce(
        (sum, item) => sum + Number(item.discount_total || 0),
        0
    );
    const loyaltyDiscount = Number(transaction?.loyalty_discount_total || 0);
    const voucherDiscount = Number(
        transaction?.customer_voucher_discount || 0
    );

    // Calculate totals
    const subtotal =
        (transaction?.grand_total || 0) +
        (transaction?.discount || 0) -
        (transaction?.shipping_cost || 0) -
        (transaction?.tax_total || 0) +
        promoDiscount +
        loyaltyDiscount +
        voucherDiscount;
    const discount = transaction?.discount || 0;
    const total = transaction?.grand_total || 0;
    const shipping = transaction?.shipping_cost || 0;
    const cash = transaction?.cash || 0;
    const change = transaction?.change || 0;

    const paymentLabels = {
        cash: "TUNAI",
        edc: "EDC",
        qris: "QRIS",
        midtrans: "MIDTRANS",
        xendit: "XENDIT",
    };
    const paymentMethod =
        paymentLabels[transaction?.payment_method?.toLowerCase()] || "TUNAI";
    const paidAmount = paymentMethod === "TUNAI" ? cash : total;

    // Line separator
    const lineChars = is58mm ? 32 : 44;
    const line = "=".repeat(lineChars);
    const dashLine = "-".repeat(lineChars);

    const SimpleBarcode = ({ value }) => {
        const bars = (value || "").split("").map((char, idx) => {
            const weight = (char.charCodeAt(0) + idx * 17) % 5;
            return 2 + weight;
        });

        return (
            <div className="flex items-end justify-center gap-[2px] mt-2">
                {bars.map((w, i) => (
                    <span
                        key={i}
                        style={{ width: `${w}px` }}
                        className="h-10 bg-black block"
                    />
                ))}
            </div>
        );
    };

    return (
        <div
            className="thermal-receipt font-mono text-sm leading-tight font-bold"
            style={{ width: is58mm ? "58mm" : "80mm", padding: "2mm" }}
        >
            {/* Logo */}
            <div className="flex justify-center mb-2">
                <img 
                    src="/images/logo-apk.png" 
                    alt="Logo" 
                    className="h-12 object-contain grayscale"
                />
            </div>
            {/* Store Header */}
            <div className="text-center mb-2">
                <p className="text-sm font-bold">{storeName}</p>
                {storeAddress && <p className="text-xs">{storeAddress}</p>}
                {storePhone && <p className="text-xs">Telp: {storePhone}</p>}
                {storeEmail && <p className="text-xs">Email: {storeEmail}</p>}
                {storeWebsite && <p className="text-xs">{storeWebsite}</p>}
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>

            {/* Invoice Info */}
            <div className="my-1">
                <div className="flex justify-between">
                    <span>No:</span>
                    <span>{transaction?.invoice}</span>
                </div>
                <div className="flex justify-between">
                    <span>Tgl:</span>
                    <span>{formatDate(transaction?.created_at)}</span>
                </div>
                <div className="flex justify-between">
                    <span>Kasir:</span>
                    <span>{transaction?.cashier?.name || "-"}</span>
                </div>
                <div className="flex justify-between">
                    <span>Pelanggan:</span>
                    <span>{transaction?.customer?.name || "Umum"}</span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>

            {/* Items */}
            <div className="my-1">
                {items.map((item, index) => {
                    const qty = Number(item.qty) || 1;
                    const itemTotal = Number(item.price) || 0;
                    const unitPrice =
                        Number(item.unit_price || 0) || itemTotal / qty;
                    const baseUnitPrice =
                        Number(item.base_unit_price || 0) || unitPrice;

                    return (
                        <div key={item.id || index} className="mb-1">
                            <p className="font-medium truncate">
                                {item.product?.title}
                            </p>
                            {Number(item.discount_total || 0) > 0 &&
                                baseUnitPrice > unitPrice && (
                                    <div className="flex justify-between text-[10px] text-slate-500">
                                        <span>
                                            Promo:{" "}
                                            {item.pricing_group_label ||
                                                item.pricing_rule_name ||
                                                "Promo"}
                                        </span>
                                        <span>{formatPrice(baseUnitPrice)}</span>
                                    </div>
                                )}
                            <div className="flex justify-between">
                                <span>
                                    {qty}x @ {formatPrice(unitPrice)}
                                </span>
                                <span>{formatPrice(itemTotal)}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <pre className="whitespace-pre-wrap">{dashLine}</pre>

            {/* Totals */}
            <div className="my-1">
                <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatPrice(subtotal)}</span>
                </div>
                {promoDiscount > 0 && (
                    <div className="flex justify-between">
                        <span>Promo</span>
                        <span>-{formatPrice(promoDiscount)}</span>
                    </div>
                )}
                {discount > 0 && (
                    <div className="flex justify-between">
                        <span>
                            {transaction?.discount_type === "percent"
                                ? `Diskon (${Number(transaction?.discount_value || 0)}%)`
                                : "Diskon Manual"}
                        </span>
                        <span>-{formatPrice(discount)}</span>
                    </div>
                )}
                {voucherDiscount > 0 && (
                    <div className="flex justify-between">
                        <span>Voucher</span>
                        <span>-{formatPrice(voucherDiscount)}</span>
                    </div>
                )}
                {loyaltyDiscount > 0 && (
                    <div className="flex justify-between">
                        <span>Redeem Poin</span>
                        <span>-{formatPrice(loyaltyDiscount)}</span>
                    </div>
                )}
                {shipping > 0 && (
                    <div className="flex justify-between">
                        <span>Ongkir</span>
                        <span>{formatPrice(shipping)}</span>
                    </div>
                )}
                {Number(transaction?.tax_total || 0) > 0 && (
                    <div className="flex justify-between">
                        <span>PPN {Number(transaction?.tax_rate || 11).toFixed(0)}%</span>
                        <span>{formatPrice(transaction?.tax_total)}</span>
                    </div>
                )}
                <div className="flex justify-between font-bold text-sm">
                    <span>TOTAL</span>
                    <span>{formatPrice(total)}</span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{dashLine}</pre>

            {/* Payment Info */}
            <div className="my-1">
                <div className="flex justify-between">
                    <span>Bayar ({paymentMethod})</span>
                    <span>{formatPrice(paidAmount)}</span>
                </div>
                {change > 0 && (
                    <div className="flex justify-between font-bold">
                        <span>Kembali</span>
                        <span>{formatPrice(change)}</span>
                    </div>
                )}
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>

            {transaction?.remarks && (
                <>
                    <p className="my-2 break-words">Transaksi TWC: {transaction.remarks}</p>
                    <pre className="whitespace-pre-wrap">{line}</pre>
                </>
            )}

            {/* Footer */}
            <div className="text-center mt-2">
                <p className="text-xs">Terima kasih</p>
                <p className="text-xs">Barang yang sudah dibeli</p>
                <p className="text-xs">tidak dapat ditukar/dikembalikan</p>
                <p className="text-xs mt-1">#{transaction?.invoice}</p>
                <SimpleBarcode value={transaction?.invoice} />
            </div>

            {/* Print-specific styles */}
            <style>{`
                .thermal-receipt {
                    font-size: ${normalizedFontSize}pt !important;
                    line-height: 1.1 !important;
                }
                .thermal-receipt .text-sm { font-size: ${headingFontSize}pt !important; }
                .thermal-receipt .text-xs { font-size: ${normalizedFontSize}pt !important; }

                @media print {
                    .thermal-receipt {
                        width: 80mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                    .thermal-receipt pre { margin: 0 !important; line-height: 0.9 !important; }
                    .thermal-receipt > div { margin-top: 2px !important; margin-bottom: 2px !important; }
                    .thermal-receipt .mb-1 { margin-bottom: 2px !important; }
                    .thermal-receipt img { height: 32px !important; }
                    .thermal-receipt .h-10 { height: 28px !important; }
                    .thermal-receipt .mt-2 { margin-top: 2px !important; }
                    @page {
                        size: 80mm auto;
                        margin: 0;
                    }
                }
            `}</style>
        </div>
    );
}

/**
 * Kitchen receipt: intentionally excludes customer and payment information.
 */
export function KitchenReceipt({ transaction, fontSize = 5.5 }) {
    const normalizedFontSize = Math.min(10, Math.max(4.5, Number(fontSize) || 5.5));
    const headingFontSize = Math.min(11, normalizedFontSize + 1);
    const formatDateTime = (value) => {
        return new Date(value).toLocaleString("id-ID", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const items = (transaction?.details ?? [])
        .map((item) => ({
            ...item,
            kitchen_print_qty:
                item.kitchen_print_qty === null ||
                item.kitchen_print_qty === undefined
                    ? Number(item.qty) || 0
                    : Number(item.kitchen_print_qty) || 0,
        }))
        .filter((item) => item.kitchen_print_qty > 0);
    const line = "-".repeat(36);

    return (
        <div
            className="kitchen-receipt font-mono text-xs font-bold leading-tight"
            style={{ width: "57mm", padding: "1mm" }}
        >
            <p className="mb-1 text-center text-sm font-black">STRUK DAPUR</p>
            <pre className="whitespace-pre-wrap">{line}</pre>
            <div className="my-1 space-y-1">
                <div className="flex justify-between">
                    <span>ID Transaksi:</span>
                    <span className="text-right">{transaction?.invoice}</span>
                </div>
                <div className="flex justify-between">
                    <span>Tanggal:</span>
                    <span>{formatDateTime(transaction?.created_at)}</span>
                </div>
                <div className="flex justify-between">
                    <span>Kasir:</span>
                    <span className="text-right">
                        {transaction?.cashier?.name || "-"}
                    </span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>
            <div className="my-2 space-y-3">
                {items.map((item, index) => (
                    <div key={item.id || index}>
                        <p className="break-words text-sm font-black">
                            {item.product?.title || "Produk"}
                        </p>
                        <p className="mt-1 text-xs">Jumlah: {item.kitchen_print_qty}</p>
                    </div>
                ))}
            </div>
            {transaction?.remarks && (
                <>
                    <pre className="whitespace-pre-wrap">{line}</pre>
                    <p className="my-2 break-words">Transaksi TWC: {transaction.remarks}</p>
                </>
            )}
            <pre className="whitespace-pre-wrap">{line}</pre>

            <style>{`
                .kitchen-receipt {
                    font-size: ${normalizedFontSize}pt !important;
                    line-height: 1 !important;
                }
                .kitchen-receipt pre { margin: 0 !important; line-height: 0.8 !important; }
                .kitchen-receipt > div { margin-top: 1px !important; margin-bottom: 1px !important; }
                .kitchen-receipt .space-y-3 > :not([hidden]) ~ :not([hidden]) { margin-top: 1px !important; }
                .kitchen-receipt .text-sm { font-size: ${headingFontSize}pt !important; }
                .kitchen-receipt .text-xs { font-size: ${normalizedFontSize}pt !important; }
                .kitchen-receipt .mt-1 { margin-top: 1px !important; }

                @media print {
                    .kitchen-receipt {
                        width: 57mm !important;
                        padding: 0 !important;
                    }
                }
            `}</style>
        </div>
    );
}

export function HoldReceipt({ hold }) {
    const formatDateTime = (value) =>
        new Date(value).toLocaleString("id-ID", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    const line = "-".repeat(28);

    return (
        <div
            className="hold-receipt font-mono text-sm font-bold leading-tight"
            style={{ width: "58mm", padding: "2mm" }}
        >
            <p className="mb-1 text-center text-base font-black">OPEN BILL</p>
            <pre className="whitespace-pre-wrap">{line}</pre>
            <div className="my-1 space-y-1">
                <div className="flex justify-between gap-2">
                    <span>Open Bill:</span>
                    <span className="text-right">{hold?.label || "-"}</span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>Tanggal:</span>
                    <span className="text-right">{formatDateTime(hold?.held_at)}</span>
                </div>
                <div className="flex justify-between gap-2">
                    <span>Kasir:</span>
                    <span className="text-right">{hold?.cashier?.name || "-"}</span>
                </div>
            </div>
            <pre className="whitespace-pre-wrap">{line}</pre>
            <div className="my-2 space-y-3">
                {(hold?.items || []).map((item, index) => (
                    <div key={item.id || index}>
                        <p className="break-words text-base font-black">
                            {item.product?.title || "Produk"}
                        </p>
                        <p className="mt-1 text-sm">Jumlah: {Number(item.qty) || 1}</p>
                    </div>
                ))}
            </div>
            <pre className="whitespace-pre-wrap">{line}</pre>

            <style>{`
                @media print {
                    .hold-receipt {
                        width: 58mm !important;
                        padding: 0 !important;
                        font-size: 9pt !important;
                        line-height: 1.1 !important;
                    }
                    .hold-receipt pre { margin: 0 !important; line-height: 0.9 !important; }
                    .hold-receipt > div { margin-top: 2px !important; margin-bottom: 2px !important; }
                    .hold-receipt .text-base { font-size: 10pt !important; }
                    .hold-receipt .text-sm { font-size: 9pt !important; }
                }
            `}</style>
        </div>
    );
}
