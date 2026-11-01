import { Capacitor, registerPlugin } from "@capacitor/core";

const EscPosPrinter = registerPlugin("EscPosPrinter");

const withNativeTimeout = async (operation, timeoutMs = 18000) => {
    let timer;
    try {
        return await Promise.race([
            operation,
            new Promise((_, reject) => {
                timer = window.setTimeout(
                    () => reject(new Error("Printer tidak merespons. Periksa Bluetooth dan nyalakan ulang printer.")),
                    timeoutMs
                );
            }),
        ]);
    } finally {
        window.clearTimeout(timer);
    }
};

export const isNativePrinterAvailable = () =>
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export const listPairedPrinters = () =>
    withNativeTimeout(EscPosPrinter.listPaired(), 8000);
export const selectNativePrinter = (address) =>
    withNativeTimeout(EscPosPrinter.selectPrinter({ address }), 8000);
export const testNativePrinter = () =>
    withNativeTimeout(EscPosPrinter.testPrint());
export const printNativeText = (text, options = {}) =>
    withNativeTimeout(
        EscPosPrinter.printText({ text, cut: true, copies: 1, ...options })
    );

const clean = (value) =>
    String(value ?? "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\x20-\x7E\n]/g, "");

const money = (value) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
const line = (width, character = "-") => character.repeat(width);
const center = (value, width) => {
    const text = clean(value).slice(0, width);
    return `${" ".repeat(Math.max(0, Math.floor((width - text.length) / 2)))}${text}`;
};
const columns = (left, right, width) => {
    const a = clean(left);
    const b = clean(right).slice(0, Math.max(1, width - 2));
    const leftWidth = Math.max(1, width - b.length - 1);
    return `${a.slice(0, leftWidth).padEnd(leftWidth)} ${b.slice(0, width)}`;
};
const wrap = (value, width) => {
    const words = clean(value).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const rows = [];
    let current = "";
    words.forEach((word) => {
        while (word.length > width) {
            if (current) {
                rows.push(current);
                current = "";
            }
            rows.push(word.slice(0, width));
            word = word.slice(width);
        }
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length > width) {
            rows.push(current);
            current = word;
        } else {
            current = candidate;
        }
    });
    if (current) rows.push(current);
    return rows;
};
const dateTime = (value) =>
    new Date(value).toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });

export function buildTransactionReceipt(transaction, store = {}, width = 48) {
    const items = transaction?.details || [];
    const promoDiscount = items.reduce(
        (sum, item) => sum + Number(item.discount_total || 0),
        0
    );
    const loyaltyDiscount = Number(transaction?.loyalty_discount_total || 0);
    const voucherDiscount = Number(transaction?.customer_voucher_discount || 0);
    const shipping = Number(transaction?.shipping_cost || 0);
    const tax = Number(transaction?.tax_total || 0);
    const manualDiscount = Number(transaction?.discount || 0);
    const total = Number(transaction?.grand_total || 0);
    const subtotal =
        total + manualDiscount - shipping - tax + promoDiscount + loyaltyDiscount + voucherDiscount;
    const paymentMethod = String(transaction?.payment_method || "cash").toUpperCase();
    const paid = paymentMethod === "CASH" ? Number(transaction?.cash || 0) : total;
    const rows = [
        center(store.name || "IDM POINT OF SALE", width),
        ...wrap(store.address || "", width).map((row) => center(row, width)),
    ];
    if (store.phone) rows.push(center(`Telp: ${store.phone}`, width));
    rows.push(
        line(width, "="),
        columns("No", transaction?.invoice || "-", width),
        columns("Tgl", dateTime(transaction?.created_at), width),
        columns("Kasir", transaction?.cashier?.name || "-", width),
        columns("Pelanggan", transaction?.customer?.name || "Umum", width),
        line(width, "=")
    );

    items.forEach((item) => {
        const qty = Number(item.qty || 1);
        const itemTotal = Number(item.price || 0);
        const unitPrice = Number(item.unit_price || 0) || itemTotal / qty;
        rows.push(...wrap(item.product?.title || item.product_name || "Produk", width));
        rows.push(columns(`${qty}x @ ${money(unitPrice)}`, money(itemTotal), width));
    });

    rows.push(line(width));
    rows.push(columns("Subtotal", money(subtotal), width));
    if (promoDiscount > 0) rows.push(columns("Promo", `-${money(promoDiscount)}`, width));
    if (manualDiscount > 0) {
        const discountLabel =
            transaction?.discount_type === "percent"
                ? `Diskon (${Number(transaction?.discount_value || 0)}%)`
                : "Diskon";
        rows.push(columns(discountLabel, `-${money(manualDiscount)}`, width));
    }
    if (voucherDiscount > 0) rows.push(columns("Voucher", `-${money(voucherDiscount)}`, width));
    if (loyaltyDiscount > 0) rows.push(columns("Redeem Poin", `-${money(loyaltyDiscount)}`, width));
    if (tax > 0) rows.push(columns(`PPN ${Number(transaction?.tax_rate || 0)}%`, money(tax), width));
    rows.push(columns("TOTAL", money(total), width));
    rows.push(line(width));
    rows.push(columns(`Bayar (${paymentMethod === "CASH" ? "TUNAI" : paymentMethod})`, money(paid), width));
    if (Number(transaction?.change || 0) > 0) {
        rows.push(columns("Kembali", money(transaction.change), width));
    }
    if (transaction?.remarks) {
        rows.push(line(width), ...wrap(`Transaksi TWC: ${transaction.remarks}`, width));
    }
    rows.push(
        line(width, "="),
        center("Terima kasih", width),
        center("Barang yang sudah dibeli", width),
        center("tidak dapat ditukar/dikembalikan", width),
        center(`#${transaction?.invoice || ""}`, width)
    );
    return `${rows.filter((row) => row !== "").join("\n")}\n`;
}

export function buildKitchenReceipt(transaction, width = 32) {
    const items = (transaction?.details || [])
        .map((item) => ({
            ...item,
            printQty:
                item.kitchen_print_qty === null || item.kitchen_print_qty === undefined
                    ? Number(item.qty || 0)
                    : Number(item.kitchen_print_qty || 0),
        }))
        .filter((item) => item.printQty > 0);
    const rows = [
        center("STRUK DAPUR", width),
        line(width),
        columns("ID", transaction?.invoice || "-", width),
        columns("Tanggal", dateTime(transaction?.created_at), width),
        columns("Kasir", transaction?.cashier?.name || "-", width),
        line(width),
    ];
    items.forEach((item) => {
        rows.push(...wrap(item.product?.title || item.product_name || "Produk", width));
        rows.push(`Jumlah: ${item.printQty}`);
    });
    if (transaction?.remarks) {
        rows.push(line(width), ...wrap(`Transaksi TWC: ${transaction.remarks}`, width));
    }
    rows.push(line(width));
    return { text: `${rows.join("\n")}\n`, hasItems: items.length > 0 };
}

export function buildHoldReceipt(hold, width = 32) {
    const rows = [
        center("OPEN BILL", width),
        line(width),
        columns("Open Bill", hold?.label || "-", width),
        columns("Tanggal", dateTime(hold?.held_at), width),
        columns("Kasir", hold?.cashier?.name || "-", width),
        line(width),
    ];
    (hold?.items || []).forEach((item) => {
        rows.push(...wrap(item.product?.title || "Produk", width));
        rows.push(`Jumlah: ${Number(item.qty || 1)}`);
    });
    rows.push(line(width));
    return `${rows.join("\n")}\n`;
}

export function buildSettlementReceipt(settlement, store = {}, width = 48) {
    const shift = settlement?.shift || {};
    const totals = settlement?.totals || {};
    const products = settlement?.products || [];
    const productGroups = settlement?.product_groups?.length
        ? settlement.product_groups
        : products.length
          ? [
                {
                    category_name: "Tanpa Kategori",
                    qty: products.reduce((sum, product) => sum + Number(product.qty || 0), 0),
                    total: products.reduce((sum, product) => sum + Number(product.total || 0), 0),
                    products,
                },
            ]
          : [];
    const payments = settlement?.payment_breakdown || [];
    const paymentLabels = {
        cash: "Tunai",
        edc: "EDC",
        qris: "QRIS",
        bank_transfer: "Transfer Bank",
        midtrans: "Midtrans",
        xendit: "Xendit",
        pay_later: "Bayar Nanti",
    };
    const rows = [
        center(store.name || "IDM POINT OF SALE", width),
        ...wrap(store.address || "", width).map((row) => center(row, width)),
    ];

    if (store.phone) rows.push(center(`Telp: ${store.phone}`, width));

    rows.push(
        center("SETTLEMENT KASIR", width),
        line(width, "="),
        columns("No", `SHIFT #${shift.id || "-"}`, width),
        columns("Tgl", dateTime(shift.closed_at || shift.opened_at), width),
        columns("Kasir", shift.user?.name || "-", width),
        line(width, "=")
    );

    if (productGroups.length > 0) {
        productGroups.forEach((group, groupIndex) => {
            if (groupIndex > 0) rows.push(line(width, "-"));
            rows.push(
                ...wrap(`[${clean(group.category_name || "Tanpa Kategori").toUpperCase()}]`, width)
                    .map((category) => center(category, width))
            );
            (group.products || []).forEach((product) => {
                rows.push(...wrap(product.title || "Produk", width));
                rows.push(
                    columns(
                        `${Number(product.qty || 0)}x`,
                        money(product.total),
                        width
                    )
                );
            });
            rows.push(
                columns(
                    `Subtotal (${Number(group.qty || 0)}x)`,
                    money(group.total),
                    width
                )
            );
        });
    } else {
        rows.push(center("Tidak ada produk terjual", width));
    }

    rows.push(line(width));
    payments.forEach((payment) => {
        const label = paymentLabels[payment.method] || clean(payment.method).toUpperCase();
        rows.push(
            columns(
                `${label} (${Number(payment.transactions_count || 0)})`,
                money(payment.total),
                width
            )
        );
    });
    rows.push(columns("TOTAL", money(totals.sales_total), width));
    rows.push(
        line(width),
        columns("Total Kas", money(shift.expected_cash), width),
        columns("Kas Aktual", money(shift.actual_cash), width),
        line(width, "="),
        center("Settlement selesai", width)
    );

    return `${rows.filter((row) => row !== "").join("\n")}\n`;
}
