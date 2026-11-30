import React, {
    useEffect,
    useMemo,
    useState,
    useCallback,
    useRef,
} from "react";
import { Head, router, usePage } from "@inertiajs/react";
import axios from "axios";
import toast from "react-hot-toast";
import POSLayout from "@/Layouts/POSLayout";
import ProductGrid from "@/Components/POS/ProductGrid";
import CartPanel from "@/Components/POS/CartPanel";
import NumpadModal from "@/Components/POS/NumpadModal";
import HeldTransactions, {
    HoldButton,
} from "@/Components/POS/HeldTransactions";
import useBarcodeScanner from "@/Hooks/useBarcodeScanner";
import InitialVisual from "@/Components/InitialVisual";
import { useAuthorization } from "@/Utils/authorization";
import { useOnlineStatus } from "@/Context/OnlineStatusContext";
import {
    IconShoppingCart,
    IconReceipt,
    IconKeyboard,
    IconBarcode,
    IconTrash,
    IconCash,
    IconCreditCard,
    IconQrcode,
    IconAlertTriangle,
    IconWallet,
    IconMinus,
    IconPlus,
} from "@tabler/icons-react";

const formatPrice = (value = 0) =>
    Number(value || 0).toLocaleString("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    });

const formatThousandsInput = (value = "") => {
    const digits = String(value).replace(/\D/g, "");

    return digits ? Number(digits).toLocaleString("id-ID") : "";
};

export default function Index({
    carts: initialCarts = [],
    carts_total = 0,
    heldCarts = [],
    activeHoldSession = null,
    products = [],
    categories = [],
    initialPricingPreview = { items: [], summary: {} },
    tenantSettings = {},
}) {
    const {
        auth,
        errors,
        flash,
        lowStockNotifications = [],
        activeCashierShift,
    } = usePage().props;
    const { can } = useAuthorization();
    const isOnline = useOnlineStatus();
    const canOpenShift = can("cashier-shifts-open");

    // State
    const allowedDiscountTypes = tenantSettings?.allowed_discount_types || "both";
    const [discountType, setDiscountType] = useState(() => {
        if (allowedDiscountTypes === "percent") return "percent";
        return "rupiah";
    });
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedCategory, setSelectedCategory] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    const [carts, setCarts] = useState(initialCarts);
    const [addingProductIds, setAddingProductIds] = useState([]);
    const [removingItemId, setRemovingItemId] = useState(null);
    const [pricingPreview, setPricingPreview] = useState(initialPricingPreview);
    const [isLoadingPricing, setIsLoadingPricing] = useState(false);
    const [discountInput, setDiscountInput] = useState("");
    const [cashInput, setCashInput] = useState("");
    const [remarksInput, setRemarksInput] = useState("");
    const [remarksEnabled, setRemarksEnabled] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState("cash");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [mobileView, setMobileView] = useState("products"); // 'products' | 'cart'
    const [numpadOpen, setNumpadOpen] = useState(false);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [openingCashInput, setOpeningCashInput] = useState("");
    const [shiftNotesInput, setShiftNotesInput] = useState("");
    const normalizedSelectedCategory =
        selectedCategory === null ? null : Number(selectedCategory);
    const pricingItemsByCartId = useMemo(() => {
        const items = pricingPreview?.items || [];

        return items.reduce((accumulator, item) => {
            accumulator[item.cart_id] = item;

            return accumulator;
        }, {});
    }, [pricingPreview]);

    // Ref for search input to enable keyboard focus
    const searchInputRef = useRef(null);
    const wasOfflineRef = useRef(!isOnline);
    const addingProductIdsRef = useRef(new Set());
    const cartsRef = useRef(initialCarts);
    const checkoutSubmittingRef = useRef(false);
    const discountTabsRef = useRef(null);
    const discountPillRef = useRef(null);
    const rupiahTabRef = useRef(null);
    const percentTabRef = useRef(null);
    const mountedDiscountBarRef = useRef(null);

    const syncDiscountPill = useCallback(
        (animate) => {
            const pill = discountPillRef.current;
            const activeTab =
                discountType === "percent"
                    ? percentTabRef.current
                    : rupiahTabRef.current;
            if (!pill || !activeTab) return;

            if (!animate) {
                const prev = pill.style.transition;
                pill.style.transition = "none";
                pill.style.transform = `translateX(${activeTab.offsetLeft}px)`;
                pill.style.width = `${activeTab.offsetWidth}px`;
                void pill.offsetWidth;
                pill.style.transition = prev;
            } else {
                pill.style.transform = `translateX(${activeTab.offsetLeft}px)`;
                pill.style.width = `${activeTab.offsetWidth}px`;
            }
        },
        [discountType]
    );

    useEffect(() => {
        const bar = discountTabsRef.current;
        if (!bar) {
            mountedDiscountBarRef.current = null;
            return undefined;
        }

        const isInitialPaint = mountedDiscountBarRef.current !== bar;
        mountedDiscountBarRef.current = bar;

        if (isInitialPaint) {
            const raf = requestAnimationFrame(() => syncDiscountPill(false));
            return () => cancelAnimationFrame(raf);
        }

        syncDiscountPill(true);
        return undefined;
    }, [syncDiscountPill, allowedDiscountTypes, carts.length, mobileView]);

    useEffect(() => {
        const handleResize = () => syncDiscountPill(false);
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [syncDiscountPill]);

    useEffect(() => {
        if (!isOnline) {
            wasOfflineRef.current = true;
            return;
        }

        if (wasOfflineRef.current) {
            wasOfflineRef.current = false;
            router.visit(route("transactions.index"), {
                replace: true,
                preserveState: true,
                preserveScroll: true,
            });
        }
    }, [isOnline]);

    useEffect(() => {
        setPricingPreview(initialPricingPreview);
    }, [initialPricingPreview]);

    useEffect(() => {
        setCarts(initialCarts);
    }, [initialCarts]);

    useEffect(() => {
        cartsRef.current = carts;
    }, [carts]);

    // Show flash messages
    useEffect(() => {
        if (flash?.error) toast.error(flash.error);
        if (flash?.success) toast.success(flash.success);
    }, [flash]);

    // Barcode scanner integration
    const handleBarcodeScan = useCallback(
        (barcode) => {
            if (!isOnline) {
                toast.error("Tidak ada koneksi. Produk belum ditambahkan.");
                return;
            }

            const product = products.find(
                (p) => p.barcode?.toLowerCase() === barcode.toLowerCase()
            );

            if (product) {
                if (product.unlimited_stock || product.stock > 0) {
                    handleAddToCart(product);
                } else {
                    toast.error(`${product.title} stok habis`);
                }
            } else {
                toast.error(`Produk tidak ditemukan: ${barcode}`);
            }
        },
        [isOnline, products]
    );

    const { isScanning } = useBarcodeScanner(handleBarcodeScan, {
        enabled: true,
        minLength: 3,
    });

    const LowStockAlerts = () => null;

    // Calculations
    const manualDiscountValue = useMemo(() => {
        const val = Number(discountInput) || 0;
        if (discountType === "percent") {
            return Math.min(100, Math.max(0, val));
        }
        return Math.max(0, val);
    }, [discountInput, discountType]);

    const baseSubtotal = useMemo(
        () => Number(pricingPreview?.summary?.base_subtotal ?? carts_total ?? 0),
        [pricingPreview, carts_total]
    );

    const calculatedDiscount = useMemo(() => {
        if (manualDiscountValue <= 0) return 0;
        if (discountType === "percent") {
            return Math.round((baseSubtotal * manualDiscountValue) / 100);
        }
        return Math.min(baseSubtotal, manualDiscountValue);
    }, [discountType, manualDiscountValue, baseSubtotal]);

    const discount = useMemo(
        () => Number(pricingPreview?.summary?.manual_discount_total ?? calculatedDiscount),
        [pricingPreview, calculatedDiscount]
    );
    const promoDiscount = useMemo(
        () => Number(pricingPreview?.summary?.promo_discount_total ?? 0),
        [pricingPreview]
    );
    const voucherDiscount = useMemo(
        () => Number(pricingPreview?.summary?.voucher_discount_total ?? 0),
        [pricingPreview]
    );
    const loyaltyDiscount = useMemo(
        () => Number(pricingPreview?.summary?.loyalty_discount_total ?? 0),
        [pricingPreview]
    );
    const taxTotal = useMemo(
        () => Number(pricingPreview?.summary?.tax_total ?? 0),
        [pricingPreview]
    );
    const subtotal = useMemo(
        () => Number(pricingPreview?.summary?.subtotal_after_promo ?? 0),
        [pricingPreview]
    );
    const payable = useMemo(
        () => Number(pricingPreview?.summary?.grand_total ?? 0),
        [pricingPreview]
    );
    const isCashPayment = paymentMethod === "cash";
    const cash = useMemo(
        () => (isCashPayment ? Math.max(0, Number(cashInput) || 0) : payable),
        [cashInput, isCashPayment, payable]
    );
    const cartCount = useMemo(
        () => carts.reduce((total, item) => total + Number(item.qty), 0),
        [carts]
    );
    const pricingDependency = useMemo(
        () => carts.map((item) => `${item.id}:${item.qty}`).join("|"),
        [carts]
    );

    useEffect(() => {
        if (!isOnline) {
            setIsLoadingPricing(false);
            return;
        }

        if (addingProductIds.length > 0) {
            setIsLoadingPricing(true);
            return;
        }

        if (carts.length === 0) {
            setPricingPreview({
                items: [],
                summary: {
                    base_subtotal: 0,
                    promo_discount_total: 0,
                    subtotal_after_promo: 0,
                    voucher_discount_total: 0,
                    loyalty_discount_total: 0,
                    manual_discount_total: 0,
                    shipping_cost: 0,
                    tax_total: 0,
                    grand_total: 0,
                },
            });

            return;
        }

        let cancelled = false;
        setIsLoadingPricing(true);

        axios
            .post(route("transactions.pricing-preview"), {
                discount: calculatedDiscount,
                discount_type: discountType,
                discount_value: manualDiscountValue,
            })
            .then((response) => {
                if (!cancelled) {
                    setPricingPreview(response.data?.data ?? initialPricingPreview);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    toast.error("Gagal memuat promo aktif");
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setIsLoadingPricing(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [
        pricingDependency,
        calculatedDiscount,
        discountType,
        manualDiscountValue,
        isOnline,
        addingProductIds.length,
    ]);

    // Payment options
    const paymentOptions = useMemo(
        () => [
            {
                value: "cash",
                label: "Tunai",
                description: "Pembayaran tunai langsung di kasir.",
            },
            {
                value: "edc",
                label: "EDC",
                description: "Pembayaran kartu melalui mesin EDC.",
            },
            {
                value: "qris",
                label: "QRIS",
                description: "Pembayaran QRIS yang dikonfirmasi langsung oleh kasir.",
            },
        ],
        []
    );

    // Auto-set cash input for non-cash payment
    useEffect(() => {
        if (!isCashPayment && payable >= 0) {
            setCashInput(String(payable));
        }
    }, [isCashPayment, payable]);

    const handleOpenShift = () => {
        if (!isOnline) {
            toast.error("Tidak ada koneksi. Sambungkan internet untuk membuka shift.");
            return;
        }

        router.post(route("cashier-shifts.store"), {
            opening_cash: Number(openingCashInput || 0),
            notes: shiftNotesInput,
            redirect_to: "transactions",
        });
    };

    // Handle add product to cart
    const handleAddToCart = async (product) => {
        if (!product?.id) return;
        if (!isOnline) {
            toast.error("Tidak ada koneksi. Keranjang tidak diubah.");
            return;
        }

        if (addingProductIdsRef.current.has(product.id)) return;
        addingProductIdsRef.current.add(product.id);

        const optimisticId = `optimistic-${product.id}`;
        const unitPrice = Number(product.sell_price || 0);
        const existingCart = cartsRef.current.find(
            (item) => Number(item.product_id) === Number(product.id)
        );

        setAddingProductIds((current) => [...current, product.id]);
        setCarts((current) => {
            const existing = current.find(
                (item) => Number(item.product_id) === Number(product.id)
            );

            if (existing) {
                return current.map((item) =>
                    item === existing
                        ? {
                              ...item,
                              qty: Number(item.qty) + 1,
                              price: Number(item.price || 0) + unitPrice,
                              _pending: true,
                          }
                        : item
                );
            }

            return [
                {
                    id: optimisticId,
                    product_id: product.id,
                    product,
                    qty: 1,
                    price: unitPrice,
                    _pending: true,
                },
                ...current,
            ];
        });

        axios
            .post(route("transactions.addToCart"), {
                product_id: product.id,
                sell_price: product.sell_price,
                qty: 1,
            })
            .then((response) => {
                const serverCart = response.data?.cart;
                if (!serverCart) throw new Error("Respons keranjang tidak valid");

                setCarts((current) =>
                    current.map((item) =>
                        Number(item.product_id) === Number(product.id)
                            ? serverCart
                            : item
                    )
                );
                toast.success(`${product.title} ditambahkan`);
            })
            .catch((error) => {
                setCarts((current) => {
                    if (!existingCart) {
                        return current.filter((item) => item.id !== optimisticId);
                    }

                    return current.map((item) =>
                        Number(item.product_id) === Number(product.id)
                            ? existingCart
                            : item
                    );
                });
                toast.error(
                    error.response?.data?.message || "Gagal menambahkan produk"
                );
            })
            .finally(() => {
                addingProductIdsRef.current.delete(product.id);
                setAddingProductIds((current) =>
                    current.filter((id) => Number(id) !== Number(product.id))
                );
            });
    };

    // Handle update cart quantity
    const [updatingCartId, setUpdatingCartId] = useState(null);

    const handleUpdateQty = (cartId, newQty) => {
        newQty = Number.parseInt(newQty, 10);
        if (!Number.isInteger(newQty) || newQty < 1) return;
        if (!isOnline) {
            toast.error("Tidak ada koneksi. Quantity tidak diubah.");
            return;
        }
        setUpdatingCartId(cartId);

        router.patch(
            route("transactions.updateCart", cartId),
            { qty: newQty },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setUpdatingCartId(null);
                },
                onError: (errors) => {
                    toast.error(errors?.message || "Gagal update quantity");
                    setUpdatingCartId(null);
                },
            }
        );
    };

    // Handle numpad confirm for cash input
    const handleNumpadConfirm = useCallback((value) => {
        setCashInput(String(value));
    }, []);

    // Handle hold transaction
    const [isHolding, setIsHolding] = useState(false);

    const handleHoldCart = async (label = null) => {
        if (carts.length === 0) {
            toast.error("Keranjang kosong");
            return;
        }
        if (!isOnline) {
            toast.error("Tidak ada koneksi. Open bill belum disimpan.");
            return;
        }

        setIsHolding(true);

        try {
            const response = await axios.post(route("transactions.hold"), {
                label,
            });
            const printUrl = response.data?.print_url;

            if (printUrl) {
                window.location.assign(printUrl);
                return;
            }

            toast.success(response.data?.message || "Transaksi ditahan");
            router.visit(route("transactions.index"), { replace: true });
        } catch (error) {
            toast.error(
                error.response?.data?.message || "Gagal menahan transaksi"
            );
            setIsHolding(false);
        }
    };

    // Keyboard shortcuts
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Don't trigger if user is typing in an input
            if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
                return;

            switch (e.key) {
                case "/":
                case "F5":
                    e.preventDefault();
                    // Focus search input
                    if (searchInputRef.current) {
                        searchInputRef.current.focus();
                    }
                    break;
                case "F1":
                    e.preventDefault();
                    setNumpadOpen(true);
                    break;
                case "F2":
                    e.preventDefault();
                    if (carts.length > 0) handleSubmitTransaction();
                    break;
                case "F3":
                    e.preventDefault();
                    setMobileView(
                        mobileView === "products" ? "cart" : "products"
                    );
                    break;
                case "F4":
                    e.preventDefault();
                    setShowShortcuts(!showShortcuts);
                    break;
                case "Escape":
                    setNumpadOpen(false);
                    setShowShortcuts(false);
                    setSearchQuery("");
                    break;
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [carts, mobileView, showShortcuts]);

    // Handle remove from cart
    const handleRemoveFromCart = (cartId) => {
        if (!isOnline) {
            toast.error("Tidak ada koneksi. Item tidak dihapus.");
            return;
        }

        setRemovingItemId(cartId);

        router.delete(route("transactions.destroyCart", cartId), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success("Item dihapus dari keranjang");
                setRemovingItemId(null);
            },
            onError: () => {
                toast.error("Gagal menghapus item");
                setRemovingItemId(null);
            },
        });
    };

    // Handle submit transaction
    const handleSubmitTransaction = () => {
        if (checkoutSubmittingRef.current || isSubmitting) return;

        if (carts.length === 0) {
            toast.error("Keranjang masih kosong");
            return;
        }

        if (isCashPayment && cash < payable) {
            toast.error("Jumlah pembayaran kurang dari total");
            return;
        }

        if (!isOnline) {
            toast.error(
                "Koneksi terputus. Keranjang tetap aman; sambungkan internet lalu coba lagi."
            );
            return;
        }

        checkoutSubmittingRef.current = true;
        setIsSubmitting(true);

        router.post(
            route("transactions.store"),
            {
                discount,
                discount_type: discountType,
                discount_value: manualDiscountValue,
                grand_total: payable,
                cash: isCashPayment ? cash : payable,
                change: isCashPayment ? Math.max(cash - payable, 0) : 0,
                payment_method: paymentMethod,
                remarks: remarksInput || null,
            },
            {
                onSuccess: () => {
                    setDiscountInput("");
                    setCashInput("");
                    setPaymentMethod("cash");
                    setRemarksInput("");
                    setRemarksEnabled(false);
                    toast.success("Transaksi berhasil!");
                },
                onError: (errors) => {
                    const message =
                        errors?.checkout ||
                        errors?.shift ||
                        Object.values(errors || {})[0] ||
                        "Gagal menyimpan transaksi";

                    toast.error(message);
                },
                onFinish: () => {
                    checkoutSubmittingRef.current = false;
                    setIsSubmitting(false);
                },
            }
        );
    };

    // Filter products including out of stock
    const allProducts = useMemo(() => {
        return products.filter((product) => {
            const matchesCategory =
                normalizedSelectedCategory === null ||
                Number(product.category_id) === normalizedSelectedCategory;
            const matchesSearch =
                !searchQuery ||
                product.title
                    .toLowerCase()
                    .includes(searchQuery.toLowerCase()) ||
                product.barcode
                    ?.toLowerCase()
                    .includes(searchQuery.toLowerCase());
            return matchesCategory && matchesSearch;
        });
    }, [products, normalizedSelectedCategory, searchQuery]);

    if (!activeCashierShift) {
        return (
            <>
                <Head title="Buka Shift Kasir" />

                <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-3xl items-center justify-center px-4 py-10">
                    <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
                        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <IconWallet size={28} />
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                            Shift kasir belum dibuka
                        </h1>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            Buka shift terlebih dulu untuk mengaktifkan transaksi, keranjang, dan cash closing.
                        </p>

                        <div className="mt-6 grid gap-4 md:grid-cols-2">
                            <div>
                                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Modal Awal
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={formatThousandsInput(openingCashInput)}
                                    onChange={(event) =>
                                        setOpeningCashInput(event.target.value.replace(/\D/g, ""))
                                    }
                                    className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    placeholder="0"
                                />
                                {errors?.opening_cash && (
                                    <p className="mt-2 text-xs text-rose-500">{errors.opening_cash}</p>
                                )}
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Catatan
                                </label>
                                <input
                                    type="text"
                                    value={shiftNotesInput}
                                    onChange={(event) => setShiftNotesInput(event.target.value)}
                                    className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    placeholder="Opsional"
                                />
                            </div>
                        </div>

                        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                            {canOpenShift && (
                                <button
                                    type="button"
                                    onClick={handleOpenShift}
                                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-500 px-5 py-3 text-sm font-medium text-slate-950 transition-colors hover:bg-primary-400"
                                >
                                    <IconWallet size={18} />
                                    <span>Buka Shift Sekarang</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => router.visit(route("cashier-shifts.index"))}
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <span>Lihat Histori Shift</span>
                            </button>
                        </div>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
            <Head title="Transaksi" />

            <div className="h-[calc(100vh-4rem)] flex flex-col md:flex-row">
                {/* Phone-only switcher. Tablet and desktop always show products + cart together. */}
                <div className="md:hidden flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <button
                        type="button"
                        onClick={() => setMobileView("products")}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
                            mobileView === "products"
                                ? "text-primary-700 dark:text-primary-400 border-b-2 border-primary-500"
                                : "text-slate-500"
                        }`}
                    >
                        <IconShoppingCart size={18} />
                        <span>Produk</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileView("cart")}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors relative ${
                            mobileView === "cart"
                                ? "text-primary-700 dark:text-primary-400 border-b-2 border-primary-500"
                                : "text-slate-500"
                        }`}
                    >
                        <IconReceipt size={18} />
                        <span className="relative inline-flex items-center gap-1">
                            Keranjang
                            {cartCount > 0 && (
                                <span className="inline-flex items-center justify-center px-1.5 min-w-[20px] h-5 text-[11px] font-bold bg-primary-500 text-slate-950 rounded-full">
                                    {cartCount}
                                </span>
                            )}
                        </span>
                    </button>
                </div>

                {/* Left Panel - Products */}
                <div
                    className={`flex-1 bg-slate-100 dark:bg-slate-950 overflow-hidden ${
                        mobileView !== "products"
                            ? "hidden md:flex md:flex-col"
                            : "flex flex-col"
                    }`}
                >
                    <ProductGrid
                        products={allProducts}
                        categories={categories}
                        selectedCategory={selectedCategory}
                        onCategoryChange={(categoryId) =>
                            setSelectedCategory(
                                categoryId === null ? null : Number(categoryId)
                            )
                        }
                        searchQuery={searchQuery}
                        onSearchChange={setSearchQuery}
                        isSearching={isSearching}
                        onAddToCart={handleAddToCart}
                        addingProductIds={addingProductIds}
                        searchInputRef={searchInputRef}
                    />
                </div>

                {/* Right Panel - Cart & Payment */}
                <div
                    className={`w-full md:w-[42%] md:min-w-[340px] lg:w-[420px] xl:w-[480px] flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 min-h-0 overflow-hidden ${
                        mobileView !== "cart" ? "hidden md:flex" : "flex"
                    }`}
                    style={{ height: "calc(100vh - 4rem)" }}
                >
                    {/* Held Transactions & Alerts */}
                    {heldCarts.length > 0 && (
                        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
                            <HeldTransactions
                                heldCarts={heldCarts}
                                hasActiveCart={carts.length > 0}
                            />
                        </div>
                    )}

                    {/* Cart Items - Scrollable */}
                    <div className="flex-1 overflow-y-auto min-h-0">
                        {/* Hold Button - at top of cart section */}
                        {carts.length > 0 && (
                            <div className="p-3 border-b border-slate-200 dark:border-slate-800">
                                <HoldButton
                                    hasItems={carts.length > 0}
                                    onHold={handleHoldCart}
                                    isHolding={isHolding}
                                    session={activeHoldSession}
                                />
                            </div>
                        )}

                        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                    <IconShoppingCart size={16} />
                                    Keranjang
                                </h3>
                                {carts.length > 0 && (
                                    <span className="px-2.5 py-0.5 text-xs font-bold bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-300 rounded-full whitespace-nowrap">
                                        {cartCount} item
                                    </span>
                                )}
                            </div>

                            {carts.length > 0 ? (
                                <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                                    {carts.map((item) => (
                                        (() => {
                                            const pricingItem =
                                                pricingItemsByCartId[item.id];
                                            const baseLineTotal = Number(
                                                pricingItem?.line_base_total ??
                                                    item.price ??
                                                    0
                                            );
                                            const effectiveLineTotal = Number(
                                                pricingItem?.line_total ??
                                                    item.price ??
                                                    0
                                            );
                                            const effectiveUnitPrice = Number(
                                                pricingItem?.effective_unit_price ??
                                                    item.product?.sell_price ??
                                                    0
                                            );
                                            const baseUnitPrice = Number(
                                                pricingItem?.base_unit_price ??
                                                    item.product?.sell_price ??
                                                    0
                                            );
                                            const pricingRule =
                                                pricingItem?.pricing_rule;

                                            return (
                                        <div
                                            key={item.id}
                                            className={`flex gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 ${
                                                item._pending ? "opacity-70" : ""
                                            }`}
                                        >
                                            <InitialVisual
                                                name={item.product?.title || "Produk"}
                                                className="h-10 w-10 flex-shrink-0 rounded-lg text-base"
                                            />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-start justify-between gap-2">
                                                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                                        {item.product?.title ||
                                                            "Produk"}
                                                    </p>
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                                        {formatPrice(
                                                            effectiveLineTotal
                                                        )}
                                                    </p>
                                                </div>
                                                {item._pending && (
                                                    <p className="text-[10px] font-medium text-primary-700 dark:text-primary-400">
                                                        Menambahkan...
                                                    </p>
                                                )}
                                                <div className="mt-1 flex items-center justify-between gap-2">
                                                    <div className="text-xs text-slate-500 min-w-0">
                                                        {pricingRule &&
                                                            effectiveUnitPrice <
                                                                baseUnitPrice && (
                                                                <p className="line-through text-slate-400">
                                                                    {formatPrice(
                                                                        baseUnitPrice
                                                                    )}{" "}
                                                                    × {item.qty}
                                                                </p>
                                                            )}
                                                        <p>
                                                            {formatPrice(
                                                                effectiveUnitPrice
                                                            )}{" "}
                                                            × {item.qty}
                                                        </p>
                                                        {pricingRule && (
                                                            <p className="mt-0.5 text-[11px] font-medium text-rose-500">
                                                                {pricingRule.name}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleUpdateQty(
                                                                    item.id,
                                                                    Math.max(
                                                                        1,
                                                                        item.qty - 1
                                                                    )
                                                                )
                                                            }
                                                            disabled={item.qty <= 1 || item._pending || updatingCartId === item.id}
                                                            aria-label={`Kurangi jumlah ${item.product?.title || "produk"}`}
                                                            className="h-9 w-9 rounded-lg flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 disabled:opacity-50"
                                                        >
                                                            <IconMinus size={14} />
                                                        </button>
                                                        <input
                                                            key={`${item.id}-${item.qty}`}
                                                            type="text"
                                                            inputMode="numeric"
                                                            defaultValue={item.qty}
                                                            aria-label={`Quantity ${item.product?.title || "produk"}`}
                                                            disabled={item._pending || updatingCartId === item.id}
                                                            onFocus={(event) => event.currentTarget.select()}
                                                            onBlur={(event) => {
                                                                const nextQty = Number.parseInt(event.currentTarget.value, 10);
                                                                if (!Number.isInteger(nextQty) || nextQty < 1) {
                                                                    event.currentTarget.value = item.qty;
                                                                    return;
                                                                }
                                                                if (nextQty !== Number(item.qty)) {
                                                                    handleUpdateQty(item.id, nextQty);
                                                                }
                                                            }}
                                                            onKeyDown={(event) => {
                                                                if (event.key === "Enter") event.currentTarget.blur();
                                                                if (event.key === "Escape") {
                                                                    event.currentTarget.value = item.qty;
                                                                    event.currentTarget.blur();
                                                                }
                                                            }}
                                                            className="h-9 w-11 rounded-lg border border-slate-200 bg-white px-1 text-center text-xs font-semibold tabular-nums outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-900"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleUpdateQty(
                                                                    item.id,
                                                                    item.qty + 1
                                                                )
                                                            }
                                                            disabled={item._pending || updatingCartId === item.id}
                                                            aria-label={`Tambah jumlah ${item.product?.title || "produk"}`}
                                                            className="h-9 w-9 rounded-lg flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 disabled:opacity-50"
                                                        >
                                                            <IconPlus size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleRemoveFromCart(
                                                                    item.id
                                                                )
                                                            }
                                                            disabled={item._pending || updatingCartId === item.id}
                                                            aria-label={`Hapus ${item.product?.title || "produk"} dari keranjang`}
                                                            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-950/50 disabled:opacity-50 ml-1"
                                                        >
                                                            <IconTrash size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                            );
                                        })()
                                    ))}
                                </div>
                            ) : (
                                <div className="py-6 text-center">
                                    <IconShoppingCart
                                        size={32}
                                        className="mx-auto text-slate-300 dark:text-slate-600 mb-2"
                                    />
                                    <p className="text-sm text-slate-400">
                                        Keranjang kosong
                                    </p>
                                    <p className="mt-1 text-xs text-slate-400">
                                        Pilih produk atau scan barcode
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Payment Details - Scrollable */}
                        <div className="p-3 space-y-4">
                            {/* Payment Method Selection */}
                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                                    Metode Pembayaran
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {paymentOptions.map((method) => (
                                        <button
                                            key={method.value}
                                            type="button"
                                            aria-pressed={paymentMethod === method.value}
                                            onClick={() => setPaymentMethod(method.value)}
                                            className={`p-2.5 rounded-xl border-2 transition-all flex flex-col items-center justify-center gap-1.5 text-center ${
                                                paymentMethod === method.value
                                                    ? "border-primary-500 bg-primary-50 dark:bg-primary-950/30"
                                                    : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                                            }`}
                                        >
                                            <div
                                                className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                                    paymentMethod ===
                                                        method.value
                                                        ? "bg-primary-500 text-slate-950"
                                                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                                }`}
                                            >
                                                {method.value === "cash" ? (
                                                    <IconCash size={16} />
                                                ) : method.value === "qris" ? (
                                                    <IconQrcode size={16} />
                                                ) : (
                                                    <IconCreditCard size={16} />
                                                )}
                                            </div>
                                            <div>
                                                <p
                                                    className={`text-xs font-semibold ${
                                                        paymentMethod ===
                                                        method.value
                                                            ? "text-primary-700 dark:text-primary-300"
                                                            : "text-slate-700 dark:text-slate-300"
                                                    }`}
                                                >
                                                    {method.label}
                                                </p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Quick Amounts - Only for cash */}
                            {paymentMethod === "cash" && (
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                                        Nominal Cepat
                                    </label>
                                    <div className="grid grid-cols-5 gap-2">
                                        <button
                                            type="button"
                                            aria-label="Uang pas"
                                            disabled={payable <= 0}
                                            onClick={() =>
                                                setCashInput(
                                                    String(Math.ceil(payable))
                                                )
                                            }
                                            className={`py-2.5 px-1 rounded-lg text-xs font-semibold tabular-nums transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                                                payable > 0 &&
                                                Number(cashInput) ===
                                                    Math.ceil(payable)
                                                    ? "bg-primary-500 text-slate-950"
                                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                                            }`}
                                        >
                                            Pas
                                        </button>
                                        {[10000, 20000, 50000, 100000].map(
                                            (amt) => (
                                                <button
                                                    key={amt}
                                                    type="button"
                                                    aria-label={formatPrice(amt)}
                                                    onClick={() =>
                                                        setCashInput(
                                                            String(amt)
                                                        )
                                                    }
                                                    className={`py-2.5 px-1 rounded-lg text-xs font-semibold tabular-nums transition-all ${
                                                        Number(cashInput) ===
                                                        amt
                                                            ? "bg-primary-500 text-slate-950"
                                                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                                                    }`}
                                                >
                                                    {`${amt / 1000}rb`}
                                                </button>
                                            )
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Discount Input */}
                            {promoDiscount > 0 && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                                                Promo otomatis aktif
                                            </p>
                                            <p className="text-xs text-emerald-600/80 dark:text-emerald-400/80">
                                                Harga item sudah disesuaikan berdasarkan rule promo yang berlaku.
                                            </p>
                                        </div>
                                        <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                                            -{formatPrice(promoDiscount)}
                                        </span>
                                    </div>
                                </div>
                            )}

                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                                        Diskon Manual
                                    </label>
                                    {allowedDiscountTypes === "both" && (
                                        <div
                                            ref={discountTabsRef}
                                            role="tablist"
                                            aria-label="Tipe diskon manual"
                                            className="t-tabs"
                                        >
                                            <span
                                                ref={discountPillRef}
                                                className="t-tabs-pill shadow-sm"
                                                aria-hidden="true"
                                            />
                                            <button
                                                ref={rupiahTabRef}
                                                type="button"
                                                role="tab"
                                                aria-selected={discountType === "rupiah"}
                                                onClick={() => {
                                                    setDiscountType("rupiah");
                                                    setDiscountInput("");
                                                }}
                                                className="t-tab text-xs font-semibold"
                                            >
                                                Rp
                                            </button>
                                            <button
                                                ref={percentTabRef}
                                                type="button"
                                                role="tab"
                                                aria-selected={discountType === "percent"}
                                                onClick={() => {
                                                    setDiscountType("percent");
                                                    setDiscountInput("");
                                                }}
                                                className="t-tab text-xs font-semibold"
                                            >
                                                %
                                            </button>
                                        </div>
                                    )}
                                </div>
                                <div className="relative">
                                    {discountType === "rupiah" ? (
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                                            Rp
                                        </span>
                                    ) : (
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-semibold">
                                            %
                                        </span>
                                    )}
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={discountInput}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/[^\d]/g, "");
                                            if (discountType === "percent") {
                                                const num = Number(raw);
                                                setDiscountInput(raw === "" ? "" : String(Math.min(100, num)));
                                            } else {
                                                setDiscountInput(raw);
                                            }
                                        }}
                                        placeholder={discountType === "percent" ? "0 - 100" : "0"}
                                        className={`w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 ${
                                            discountType === "rupiah" ? "pl-10 pr-4" : "pl-4 pr-10"
                                        }`}
                                    />
                                </div>
                                {discountType === "percent" && manualDiscountValue > 0 && (
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        Potongan: {formatPrice(discount)}
                                    </p>
                                )}
                            </div>

                            {/* Cash Input - Only for cash */}
                            {paymentMethod === "cash" && (
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                                        Jumlah Bayar (Rp)
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                                            Rp
                                        </span>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            value={formatThousandsInput(cashInput)}
                                            onChange={(e) =>
                                                setCashInput(
                                                    e.target.value.replace(
                                                        /[^\d]/g,
                                                        ""
                                                    )
                                                )
                                            }
                                            placeholder="0"
                                            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-base font-semibold focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                            Catatan Struk
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Tampilkan catatan pada struk
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={remarksEnabled}
                                        aria-label="Tampilkan catatan pada struk"
                                        onClick={() => {
                                            const nextValue = !remarksEnabled;
                                            setRemarksEnabled(nextValue);
                                            if (!nextValue) setRemarksInput("");
                                        }}
                                        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                                            remarksEnabled
                                                ? "bg-primary-500"
                                                : "bg-slate-300 dark:bg-slate-700"
                                        }`}
                                    >
                                        <span
                                            className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                                                remarksEnabled
                                                    ? "translate-x-5"
                                                    : "translate-x-0"
                                            }`}
                                        />
                                    </button>
                                </div>
                                {remarksEnabled && (
                                    <div>
                                        <input
                                            type="text"
                                            value={remarksInput}
                                            onChange={(e) => setRemarksInput(e.target.value)}
                                            placeholder="Maksimal 20 karakter"
                                            maxLength={20}
                                            autoFocus
                                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-900"
                                        />
                                        <p className="mt-1 text-right text-[10px] text-slate-400">
                                            {remarksInput.length}/20
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Summary & Submit - Fixed at bottom */}
                    <div className="flex-shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 p-3">
                        {/* Summary Row */}
                        <div className="flex justify-between items-center mb-2 text-sm">
                            <span className="text-slate-500">Subtotal Dasar</span>
                            <span className="font-medium">
                                {formatPrice(baseSubtotal)}
                            </span>
                        </div>
                        {promoDiscount > 0 && (
                            <div className="flex justify-between items-center mb-2 text-sm">
                                <span className="text-slate-500">
                                    Promo Otomatis
                                </span>
                                <span className="text-emerald-600">
                                    -{formatPrice(promoDiscount)}
                                </span>
                            </div>
                        )}
                        {(pricingPreview?.applied_groups || []).length > 0 && (
                            <div className="mb-3 rounded-xl border border-slate-200 bg-white/70 p-2 dark:border-slate-700 dark:bg-slate-900/60">
                                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Grup Promo Aktif
                                </div>
                                <div className="space-y-1.5">
                                    {(pricingPreview?.applied_groups || []).map(
                                        (group) => (
                                            <div
                                                key={group.key}
                                                className="flex items-center justify-between text-xs"
                                            >
                                                <span className="truncate pr-3 text-slate-600 dark:text-slate-300">
                                                    {group.label}
                                                </span>
                                                <span className="font-medium text-emerald-600">
                                                    -{formatPrice(group.discount_total)}
                                                </span>
                                            </div>
                                        )
                                    )}
                                </div>
                            </div>
                        )}
                        {voucherDiscount > 0 && (
                            <div className="flex justify-between items-center mb-2 text-sm">
                                <span className="text-slate-500">Voucher</span>
                                <span className="text-primary-700 dark:text-primary-400">
                                    -{formatPrice(voucherDiscount)}
                                </span>
                            </div>
                        )}
                        {loyaltyDiscount > 0 && (
                            <div className="flex justify-between items-center mb-2 text-sm">
                                <span className="text-slate-500">
                                    Redeem Poin
                                </span>
                                <span className="text-primary-700 dark:text-primary-400">
                                    -{formatPrice(loyaltyDiscount)}
                                </span>
                            </div>
                        )}
                        {discount > 0 && (
                            <div className="flex justify-between items-center mb-2 text-sm">
                                <span className="text-slate-500">
                                    Diskon Manual {discountType === "percent" ? `(${manualDiscountValue}%)` : ""}
                                </span>
                                <span className="text-danger-500">
                                    -{formatPrice(discount)}
                                </span>
                            </div>
                        )}
                        {taxTotal > 0 && (
                            <div className="flex justify-between items-center mb-2 text-sm">
                                <span className="text-slate-500">PPN</span>
                                <span className="font-medium tabular-nums">
                                    +{formatPrice(taxTotal)}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between items-center mb-3">
                            <span className="font-semibold text-slate-800 dark:text-white">
                                Total
                            </span>
                            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                {formatPrice(payable)}
                            </span>
                        </div>

                        {paymentMethod === "cash" &&
                            cash >= payable &&
                            payable > 0 && (
                                <div className="flex justify-between items-center mb-3 p-2 rounded-lg bg-success-50 dark:bg-success-950/30">
                                    <span className="text-sm text-success-700 dark:text-success-400">
                                        Kembalian
                                    </span>
                                    <span className="font-bold text-success-600 tabular-nums">
                                        {formatPrice(cash - payable)}
                                    </span>
                                </div>
                            )}

                        {/* Submit Button - Always visible */}
                        <button
                            type="button"
                            onClick={handleSubmitTransaction}
                            disabled={
                                !carts.length ||
                                (paymentMethod === "cash" && cash < payable) ||
                                isLoadingPricing ||
                                isSubmitting ||
                                addingProductIds.length > 0 ||
                                !isOnline
                            }
                            className={`w-full h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                                carts.length &&
                                (paymentMethod !== "cash" || cash >= payable)
                                    && !isLoadingPricing
                                    && addingProductIds.length === 0
                                    && isOnline
                                    ? "bg-primary-500 hover:bg-primary-400 text-slate-950 shadow-sm"
                                    : "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                            }`}
                        >
                            {!isOnline ? (
                                <>
                                    <IconAlertTriangle size={18} />
                                    Menunggu Koneksi
                                </>
                            ) : isSubmitting || isLoadingPricing ? (
                                <div className="w-5 h-5 border-2 border-slate-950/20 border-t-slate-950 rounded-full animate-spin" />
                            ) : (
                                <>
                                    <IconReceipt size={18} />
                                    <span>
                                        {!carts.length
                                            ? "Keranjang Kosong"
                                            : paymentMethod === "cash" &&
                                              cash < payable
                                            ? `Kurang ${formatPrice(
                                                  payable - cash
                                              )}`
                                            : isLoadingPricing
                                            ? "Menghitung Promo..."
                                            : "Selesaikan Transaksi"}
                                    </span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Numpad Modal */}
            <NumpadModal
                isOpen={numpadOpen}
                onClose={() => setNumpadOpen(false)}
                onConfirm={handleNumpadConfirm}
                title="Jumlah Bayar"
                initialValue={Number(cashInput) || 0}
                isCurrency={true}
            />

            {/* Keyboard Shortcuts Help */}
            {showShortcuts && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/60"
                        onClick={() => setShowShortcuts(false)}
                    />
                    <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-xl p-6 max-w-sm w-full">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                            <IconKeyboard size={24} />
                            Keyboard Shortcuts
                        </h3>
                        <div className="space-y-3">
                            {[
                                ["F1", "Buka Numpad"],
                                ["F2", "Selesaikan Transaksi"],
                                ["F3", "Toggle Produk/Keranjang"],
                                ["F4", "Tampilkan Bantuan"],
                                ["Esc", "Tutup Modal"],
                            ].map(([key, desc]) => (
                                <div
                                    key={key}
                                    className="flex items-center justify-between"
                                >
                                    <span className="text-slate-600 dark:text-slate-400">
                                        {desc}
                                    </span>
                                    <kbd className="px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded text-sm font-mono font-bold text-slate-700 dark:text-slate-300">
                                        {key}
                                    </kbd>
                                </div>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowShortcuts(false)}
                            className="mt-6 w-full py-2.5 bg-primary-500 hover:bg-primary-400 text-slate-950 rounded-xl font-medium"
                        >
                            Tutup
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}

Index.layout = (page) => <POSLayout children={page} />;
