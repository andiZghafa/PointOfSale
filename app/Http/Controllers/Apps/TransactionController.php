<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTransactionRequest;
use App\Models\Cart;
use App\Models\Category;
use App\Models\Customer;
use App\Models\CustomerVoucher;
use App\Models\DiscountApprovalLog;
use App\Models\Product;
use App\Models\ProductWarehouse;
use App\Models\Setting;
use App\Models\Transaction;
use App\Models\Warehouse;
use App\Services\AuditLogService;
use App\Services\CashierShiftService;
use App\Services\LoyaltyService;
use App\Services\PricingService;
use App\Services\TenantAccessService;
use App\Services\UnitConversionService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class TransactionController extends Controller
{
    public function __construct(
        private readonly CashierShiftService $cashierShiftService,
        private readonly AuditLogService $auditLogService,
        private readonly PricingService $pricingService,
        private readonly LoyaltyService $loyaltyService,
        private readonly TenantAccessService $tenantAccessService
    ) {}

    /**
     * index
     *
     * @return void
     */
    public function index()
    {
        $user = auth()->user();
        $userId = $user->id;
        $pendingAutoPrintInvoice = session('transaction_auto_print_invoice');

        if (is_string($pendingAutoPrintInvoice) && $pendingAutoPrintInvoice !== '') {
            $pendingTransactionExists = Transaction::withSandbox()
                ->where('invoice', $pendingAutoPrintInvoice)
                ->where('cashier_id', $userId)
                ->exists();

            if ($pendingTransactionExists) {
                return to_route('transactions.print', $pendingAutoPrintInvoice);
            }

            session()->forget('transaction_auto_print_invoice');
        }

        $activeShift = $this->cashierShiftService->getActiveShiftForUser($userId);
        $warehouseId = $activeShift?->warehouse_id ?? $user->warehouse_id;

        // Get active cart items (not held)
        $carts = Cart::with('product')
            ->where('cashier_id', $userId)
            ->when($warehouseId, fn ($query) => $query->where('warehouse_id', $warehouseId))
            ->active()
            ->latest()
            ->get();

        $initialPricingPreview = $this->loyaltyService->previewCheckout(
            $this->pricingService->previewCart($carts, null)
        );

        $sessionCart = $carts->first(fn (Cart $cart) => filled($cart->hold_label));
        $activeHoldSession = $sessionCart ? [
            'label' => $sessionCart->hold_label,
            'held_at' => $sessionCart->held_at?->toISOString(),
        ] : null;

        // Get held carts grouped by hold_id
        $heldCarts = Cart::with('product:id,title,sell_price,image')
            ->where('cashier_id', $userId)
            ->when($warehouseId, fn ($query) => $query->where('warehouse_id', $warehouseId))
            ->held()
            ->get()
            ->groupBy('hold_id')
            ->map(function ($items, $holdId) {
                $first = $items->first();

                return [
                    'hold_id' => $holdId,
                    'label' => $first->hold_label,
                    'held_at' => $first->held_at?->toISOString(),
                    'items_count' => $items->sum('qty'),
                    'total' => $items->sum('price'),
                ];
            })
            ->values();

        // get products with stock > 0 in active warehouse
        $products = Product::with('category:id,name')
            ->select('id', 'barcode', 'title', 'description', 'image', 'buy_price', 'sell_price', 'stock', 'unlimited_stock', 'category_id')
            ->when($warehouseId, function ($q) use ($warehouseId) {
                $q->availableAtWarehouse($warehouseId);
            }, function ($q) use ($activeShift, $user) {
                if (! $activeShift && ! $user->isSuperAdmin()) {
                    return $q->whereRaw('1 = 0');
                }

                $q->where(fn ($stockQuery) => $stockQuery
                    ->where('unlimited_stock', true)
                    ->orWhere('stock', '>', 0));
            })
            ->orderBy('title')
            ->get();
        $pricingBadges = $this->pricingService->previewProducts($products, null);
        $products = $products->map(function (Product $product) use ($pricingBadges) {
            $pricing = $pricingBadges->get($product->id);

            return [
                ...$product->toArray(),
                'pricing_badge' => $pricing && ! empty($pricing['pricing_rule']) ? [
                    'label' => $pricing['pricing_rule']['label'],
                    'promo_price' => $pricing['pricing_rule']['price_context']
                        ? $pricing['effective_unit_price']
                        : null,
                    'base_price' => $pricing['base_unit_price'],
                    'kind' => $pricing['pricing_rule']['kind'],
                ] : null,
            ];
        });

        // get all categories
        $categories = Category::select('id', 'name', 'image')
            ->whereIn('id', $products->pluck('category_id')->filter()->unique())
            ->orderBy('name')
            ->get();

        $carts_total = 0;
        foreach ($carts as $cart) {
            $carts_total += $cart->price;
        }

        $warehouse = $activeShift?->warehouse ?? $user->warehouse ?? ($warehouseId ? Warehouse::find($warehouseId) : null);
        $tenantSettings = [
            'allowed_discount_types' => $warehouse?->allowed_discount_types ?? 'both',
            'receipt_paper_size' => $warehouse?->receipt_paper_size ?? '80mm',
            'kitchen_receipt_enabled' => (bool) ($warehouse?->kitchen_receipt_enabled ?? true),
            'receipt_font_size' => (float) ($warehouse?->receipt_font_size ?? 5.5),
        ];

        return Inertia::render('Dashboard/Transactions/Index', [
            'carts' => $carts,
            'carts_total' => $carts_total,
            'heldCarts' => $heldCarts,
            'activeHoldSession' => $activeHoldSession,
            'products' => $products,
            'categories' => $categories,
            'initialPricingPreview' => $initialPricingPreview,
            'shiftSummary' => $this->cashierShiftService->summarizeForDisplay($activeShift),
            'tenantSettings' => $tenantSettings,
        ]);
    }

    /**
     * searchProduct
     *
     * @param  mixed  $request
     * @return void
     */
    public function searchProduct(Request $request)
    {
        $user = auth()->user();
        $activeShift = $this->cashierShiftService->getActiveShiftForUser($user->id);
        $warehouseId = $activeShift?->warehouse_id ?? $user->warehouse_id;

        $product = Product::where('barcode', $request->barcode)
            ->when($warehouseId, fn ($query) => $query->availableAtWarehouse($warehouseId))
            ->when(! $warehouseId && ! $activeShift && ! $user->isSuperAdmin(), fn ($query) => $query->whereRaw('1 = 0'))
            ->first();

        if ($product) {
            $pivotStock = $product->warehouses()->where('warehouse_id', $warehouseId)->first()?->pivot->stock ?? 0;

            return response()->json([
                'success' => true,
                'data' => [
                    ...$product->toArray(),
                    'stock' => $pivotStock,
                ],
            ]);
        }

        return response()->json([
            'success' => false,
            'data' => null,
        ]);
    }

    public function previewPricing(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => ['nullable', 'exists:customers,id'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'string', 'in:rupiah,percent'],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'shipping_cost' => ['nullable', 'integer', 'min:0'],
            'redeem_points' => ['nullable', 'integer', 'min:0'],
            'customer_voucher_id' => ['nullable', 'integer', 'exists:customer_vouchers,id'],
        ]);

        $discountType = $validated['discount_type'] ?? 'rupiah';
        $discountValue = isset($validated['discount_value'])
            ? (float) $validated['discount_value']
            : (float) ($validated['discount'] ?? 0);

        $customer = isset($validated['customer_id'])
            ? Customer::find($validated['customer_id'])
            : null;
        $voucher = isset($validated['customer_voucher_id'])
            ? CustomerVoucher::find($validated['customer_voucher_id'])
            : null;

        $carts = Cart::with('product.category')
            ->where('cashier_id', $request->user()->id)
            ->when($this->cashierShiftService->getActiveShiftForUser($request->user()->id)?->warehouse_id, fn ($query, $warehouseId) => $query->where('warehouse_id', $warehouseId))
            ->active()
            ->latest()
            ->get();

        $pricingPreview = $this->pricingService->previewCart($carts, $customer);

        return response()->json([
            'success' => true,
            'data' => $this->loyaltyService->previewCheckout($pricingPreview, $customer, [
                'manual_discount_type' => $discountType,
                'manual_discount_value' => $discountValue,
                'shipping_cost' => (int) ($validated['shipping_cost'] ?? 0),
                'redeem_points' => (int) ($validated['redeem_points'] ?? 0),
                'voucher' => $voucher,
            ]),
        ]);
    }

    /**
     * addToCart
     *
     * @param  mixed  $request
     * @return void
     */
    public function addToCart(Request $request)
    {
        $validated = $request->validate([
            'product_id' => ['required', 'integer'],
            'qty' => ['required', 'integer', 'min:1'],
            'unit_id' => ['nullable', 'integer'],
        ]);
        $activeShift = $this->cashierShiftService->getActiveShiftForUser(auth()->user()->id);
        $warehouseId = $activeShift?->warehouse_id;

        $product = Product::whereId($validated['product_id'])
            ->when($warehouseId, fn ($query) => $query->sellableAtWarehouse($warehouseId))
            ->first();

        if (! $product) {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'Produk tidak tersedia pada outlet ini.'], 422);
            }

            return redirect()->back()->with('error', 'Produk tidak tersedia pada outlet ini.');
        }

        // Composite: check component stock
        if ($product->is_composite) {
            $product->load('components');
            if (! $product->unlimited_stock) {
                foreach ($product->components as $component) {
                    if ($component->unlimited_stock) {
                        continue;
                    }

                    $needed = (float) $component->pivot->qty * $request->qty;
                    $whProduct = $component->warehouses()->where('warehouse_id', $warehouseId)->first();
                    $avail = $whProduct?->pivot->stock ?? 0;
                    if ($avail < $needed) {
                        if ($request->expectsJson()) {
                            return response()->json(['message' => "Stok {$component->title} tidak mencukupi."], 422);
                        }

                        return redirect()->back()->with('error', "Stok {$component->title} tidak mencukupi.");
                    }
                }
            }
            // Composite price = sum component prices
            $sellPrice = (int) $product->components->sum(fn ($c) => $c->sell_price * (float) $c->pivot->qty);
            $unitId = null;
            $conversionFactor = 1;
        } else {
            $unitId = (int) ($request->unit_id ?: $product->baseUnit()?->id ?: 1);
            $unitConversion = app(UnitConversionService::class);
            $baseQty = $unitConversion->toBaseUnit($product, $unitId, $request->qty);

            $availableStock = $warehouseId
                ? (int) ($product->warehouses()->where('warehouse_id', $warehouseId)->first()?->pivot->stock ?? 0)
                : (int) $product->stock;

            if (! $product->unlimited_stock && $availableStock < $baseQty) {
                if ($request->expectsJson()) {
                    return response()->json(['message' => 'Stok tidak mencukupi.'], 422);
                }

                return redirect()->back()->with('error', 'Stok tidak mencukupi.');
            }

            $sellPrice = $unitConversion->getSellPrice($product, $unitId);
            $pu = $product->units()->where('unit_id', $unitId)->first();
            $conversionFactor = $pu?->pivot->conversion_factor ?? 1;
        }
        $cart = Cart::with('product')
            ->where('product_id', $request->product_id)
            ->where('cashier_id', auth()->user()->id)
            ->when($warehouseId, fn ($query) => $query->where('warehouse_id', $warehouseId))
            ->active()
            ->first();

        if ($cart) {
            $cart->increment('qty', $request->qty);
            $cart->price = $sellPrice * $cart->qty;
            $cart->save();
        } else {
            $cart = Cart::create([
                'cashier_id' => auth()->user()->id,
                'warehouse_id' => $warehouseId,
                'product_id' => $request->product_id,
                'unit_id' => $unitId,
                'conversion_factor' => $conversionFactor,
                'qty' => $request->qty,
                'price' => $sellPrice * $request->qty,
            ]);
        }

        if ($request->expectsJson()) {
            return response()->json([
                'message' => 'Produk berhasil ditambahkan.',
                'cart' => $cart->fresh()->load('product'),
            ]);
        }

        return redirect()->route('transactions.index')->with('success', 'Product Added Successfully!.');
    }

    /**
     * destroyCart
     *
     * @param  mixed  $request
     * @return void
     */
    public function destroyCart($cart_id)
    {
        $cart = Cart::with('product')
            ->whereId($cart_id)
            ->where('cashier_id', auth()->user()->id)
            ->first();

        if ($cart) {
            $cart->delete();

            return back();
        } else {
            // Handle case where no cart is found (e.g., redirect with error message)
            return back()->withErrors(['message' => 'Cart not found']);
        }

    }

    /**
     * updateCart - Update cart item quantity
     *
     * @param  mixed  $request
     * @param  int  $cart_id
     * @return void
     */
    public function updateCart(Request $request, $cart_id)
    {
        $request->validate([
            'qty' => 'required|integer|min:1',
        ]);

        $activeShift = $this->cashierShiftService->getActiveShiftForUser(auth()->user()->id);
        $warehouseId = $activeShift?->warehouse_id;

        $cart = Cart::with('product')->whereId($cart_id)
            ->where('cashier_id', auth()->user()->id)
            ->when($warehouseId, fn ($query) => $query->where('warehouse_id', $warehouseId))
            ->first();

        if (! $cart) {
            return response()->json([
                'success' => false,
                'message' => 'Cart item not found',
            ], 404);
        }

        if ($warehouseId && ! $this->isProductSellableAtWarehouse($cart->product_id, $warehouseId)) {
            return response()->json([
                'success' => false,
                'message' => 'Produk tidak tersedia pada outlet ini.',
            ], 422);
        }

        if (! $cart->product->unlimited_stock) {
            $availableStock = $warehouseId
                ? (int) ($cart->product->warehouses()->where('warehouse_id', $warehouseId)->first()?->pivot->stock ?? 0)
                : (int) $cart->product->stock;

            if ($availableStock < $request->qty) {
                return response()->json([
                    'success' => false,
                    'message' => 'Stok tidak mencukupi. Tersedia: '.$availableStock,
                ], 422);
            }
        }

        // Update quantity and price
        $cart->qty = $request->qty;
        $cart->price = $cart->product->sell_price * $request->qty;
        $cart->save();

        return back()->with('success', 'Quantity updated successfully');
    }

    /**
     * holdCart - Hold current cart items for later
     *
     * @return JsonResponse
     */
    public function holdCart(Request $request)
    {
        $request->validate([
            'label' => 'nullable|string|max:50',
        ]);

        $userId = auth()->user()->id;

        // Get active cart items
        $activeCarts = Cart::where('cashier_id', $userId)
            ->where('warehouse_id', $this->cashierShiftService->getActiveShiftForUser($userId)?->warehouse_id)
            ->active()
            ->get();

        if ($activeCarts->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Keranjang kosong, tidak ada yang bisa ditahan',
            ], 422);
        }

        // Generate unique hold ID
        $holdId = 'HOLD-'.strtoupper(uniqid());
        $sessionCart = $activeCarts->first(fn (Cart $cart) => filled($cart->hold_label));
        $label = $request->filled('label')
            ? trim($request->string('label')->toString())
            : ($sessionCart?->hold_label ?: 'Transaksi '.now()->format('H:i'));
        // Mark all active cart items as held
        Cart::where('cashier_id', $userId)
            ->where('warehouse_id', $this->cashierShiftService->getActiveShiftForUser($userId)?->warehouse_id)
            ->active()
            ->update([
                'hold_id' => $holdId,
                'hold_label' => $label,
                'held_at' => now(),
            ]);

        $hasNewItems = $activeCarts->contains(
            fn (Cart $cart) => (int) $cart->qty > (int) $cart->hold_printed_qty
        );

        if (! $hasNewItems) {
            if ($request->expectsJson()) {
                return response()->json([
                    'message' => 'Open Bill ditahan tanpa item tambahan untuk dicetak.',
                    'print_url' => null,
                ]);
            }

            return to_route('transactions.index')
                ->with('success', 'Open Bill ditahan tanpa item tambahan untuk dicetak.');
        }

        if ($request->expectsJson()) {
            session()->put('hold_auto_print_id', $holdId);

            return response()->json([
                'message' => 'Open Bill ditahan. Menyiapkan cetak tambahan.',
                'print_url' => route('transactions.hold.print', $holdId),
            ]);
        }

        return to_route('transactions.hold.print', $holdId)
            ->with('hold_auto_print_id', $holdId);
    }

    public function printHold(string $holdId)
    {
        $user = auth()->user();
        $warehouseId = $this->cashierShiftService->getActiveShiftForUser($user->id)?->warehouse_id;
        $carts = Cart::with('product:id,title')
            ->where('cashier_id', $user->id)
            ->when($warehouseId, fn ($query) => $query->where('warehouse_id', $warehouseId))
            ->forHold($holdId)
            ->get();

        if ($carts->isEmpty()) {
            return to_route('transactions.index')->with('error', 'Open Bill tidak ditemukan.');
        }

        $autoPrintId = session()->pull('hold_auto_print_id');
        if (! is_string($autoPrintId) || ! hash_equals($holdId, $autoPrintId)) {
            return to_route('transactions.index')->with('error', 'Struk Open Bill hanya dicetak saat transaksi ditahan.');
        }

        $first = $carts->first();
        $newItems = $carts
            ->map(fn (Cart $cart) => [
                'id' => $cart->id,
                'qty' => max(0, (int) $cart->qty - (int) $cart->hold_printed_qty),
                'product' => ['title' => $cart->product?->title],
            ])
            ->filter(fn (array $item) => $item['qty'] > 0)
            ->values();

        if ($newItems->isEmpty()) {
            return to_route('transactions.index')
                ->with('success', 'Open Bill tidak memiliki item tambahan untuk dicetak.');
        }

        foreach ($carts as $cart) {
            if ((int) $cart->qty > (int) $cart->hold_printed_qty) {
                $cart->update(['hold_printed_qty' => (int) $cart->qty]);
            }
        }

        return Inertia::render('Dashboard/Transactions/HoldPrint', [
            'hold' => [
                'hold_id' => $holdId,
                'label' => $first->hold_label,
                'held_at' => $first->held_at?->toISOString(),
                'cashier' => ['name' => $user->name],
                'items' => $newItems,
            ],
            'autoPrint' => true,
        ]);
    }

    /**
     * resumeCart - Resume a held cart
     *
     * @param  string  $holdId
     * @return JsonResponse
     */
    public function resumeCart($holdId)
    {
        $userId = auth()->user()->id;

        // Check if there are any active carts (not held)
        $activeCarts = Cart::where('cashier_id', $userId)
            ->active()
            ->count();

        if ($activeCarts > 0) {
            return response()->json([
                'success' => false,
                'message' => 'Selesaikan atau tahan transaksi aktif terlebih dahulu',
            ], 422);
        }

        // Get held carts
        $heldCarts = Cart::where('cashier_id', $userId)
            ->forHold($holdId)
            ->get();

        if ($heldCarts->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Transaksi ditahan tidak ditemukan',
            ], 404);
        }

        $warehouseId = $this->cashierShiftService->getActiveShiftForUser($userId)?->warehouse_id;
        $invalidHeldCart = $heldCarts->first(fn (Cart $cart) => (int) $cart->warehouse_id !== (int) $warehouseId
            || ($warehouseId && ! $this->isProductSellableAtWarehouse($cart->product_id, $warehouseId))
        );

        if ($invalidHeldCart) {
            return response()->json([
                'success' => false,
                'message' => 'Transaksi tertahan berasal dari outlet lain atau memuat produk yang sudah dinonaktifkan.',
            ], 422);
        }

        // Resume the bill while retaining its session label.
        Cart::where('cashier_id', $userId)
            ->forHold($holdId)
            ->update([
                'hold_id' => null,
            ]);

        return back()->with('success', 'Transaksi dilanjutkan');
    }

    /**
     * clearHold - Delete a held cart
     *
     * @param  string  $holdId
     * @return JsonResponse
     */
    public function clearHold($holdId)
    {
        $userId = auth()->user()->id;

        $deleted = Cart::where('cashier_id', $userId)
            ->forHold($holdId)
            ->delete();

        if ($deleted === 0) {
            return request()->wantsJson()
                ? response()->json([
                    'success' => false,
                    'message' => 'Transaksi ditahan tidak ditemukan',
                ], 404)
                : back()->with('error', 'Transaksi ditahan tidak ditemukan');
        }

        if (request()->wantsJson()) {
            return response()->json([
                'success' => true,
                'message' => 'Transaksi ditahan berhasil dihapus',
            ]);
        }

        return back()->with('success', 'Transaksi ditahan berhasil dihapus');
    }

    /**
     * getHeldCarts - Get all held carts for current user
     *
     * @return JsonResponse
     */
    public function getHeldCarts()
    {
        $userId = auth()->user()->id;

        $heldCarts = Cart::with('product:id,title,sell_price,image')
            ->where('cashier_id', $userId)
            ->where('warehouse_id', $this->cashierShiftService->getActiveShiftForUser($userId)?->warehouse_id)
            ->held()
            ->get()
            ->groupBy('hold_id')
            ->map(function ($items, $holdId) {
                $first = $items->first();

                return [
                    'hold_id' => $holdId,
                    'label' => $first->hold_label,
                    'held_at' => $first->held_at,
                    'items_count' => $items->sum('qty'),
                    'total' => $items->sum('price'),
                    'items' => $items->map(fn ($item) => [
                        'id' => $item->id,
                        'product' => $item->product,
                        'qty' => $item->qty,
                        'price' => $item->price,
                    ]),
                ];
            })
            ->values();

        return response()->json([
            'success' => true,
            'held_carts' => $heldCarts,
        ]);
    }

    /**
     * store
     *
     * @param  mixed  $request
     * @return void
     */
    public function store(StoreTransactionRequest $request)
    {
        $paymentMethod = strtolower((string) $request->input(
            'payment_method',
            $request->input('payment_gateway', 'cash')
        ));

        if (! in_array($paymentMethod, ['cash', 'edc', 'qris'], true)) {
            return redirect()
                ->route('transactions.index')
                ->with('error', 'Metode pembayaran hanya Tunai, EDC, atau QRIS.');
        }

        $length = 10;
        $random = '';
        for ($i = 0; $i < $length; $i++) {
            $random .= rand(0, 1) ? rand(0, 9) : chr(rand(ord('a'), ord('z')));
        }

        $invoice = 'TRX-'.Str::upper($random);
        $isCashPayment = $paymentMethod === 'cash';
        $discountType = $request->input('discount_type', 'rupiah');
        $discountValue = (float) ($request->input('discount_value') ?? $request->input('discount', 0));
        // Ongkir tidak digunakan pada transaksi kasir.
        $shippingCost = 0;
        $requestedRedeemPoints = max(0, (int) $request->input('redeem_points', 0));
        $cashAmount = $isCashPayment ? max(0, (int) $request->cash) : 0;
        $customer = $request->filled('customer_id')
            ? Customer::find($request->integer('customer_id'))
            : null;
        $voucher = $request->filled('customer_voucher_id')
            ? CustomerVoucher::find($request->integer('customer_voucher_id'))
            : null;

        $transaction = DB::transaction(function () use (
            $request,
            $invoice,
            $cashAmount,
            $paymentMethod,
            $isCashPayment,
            $discountType,
            $discountValue,
            $shippingCost,
            $requestedRedeemPoints,
            $customer,
            $voucher
        ) {
            $activeShift = $this->cashierShiftService->requireActiveShiftForUser(
                auth()->user()->id,
                lockForUpdate: true
            );
            $isSandbox = (bool) $activeShift->is_sandbox;

            $carts = Cart::with('product')
                ->where('cashier_id', auth()->user()->id)
                ->where('warehouse_id', $activeShift->warehouse_id)
                ->active()
                ->lockForUpdate()
                ->get();

            if ($carts->isEmpty()) {
                throw ValidationException::withMessages([
                    'checkout' => 'Transaksi sudah diproses atau keranjang sudah kosong. Silakan cek riwayat transaksi.',
                ]);
            }

            $invalidCart = $carts->first(fn (Cart $cart) => $activeShift->warehouse_id
                && ! $this->isProductSellableAtWarehouse($cart->product_id, $activeShift->warehouse_id)
            );

            if ($invalidCart) {
                throw ValidationException::withMessages([
                    'checkout' => 'Keranjang memuat produk yang tidak tersedia pada outlet ini.',
                ]);
            }

            $pricingPreview = $this->pricingService->previewCart($carts, $customer);
            $checkoutPreview = $this->loyaltyService->previewCheckout($pricingPreview, $customer, [
                'manual_discount_type' => $discountType,
                'manual_discount_value' => $discountValue,
                'shipping_cost' => $shippingCost,
                'redeem_points' => $requestedRedeemPoints,
                'voucher' => $voucher,
            ]);
            $pricingItems = collect($pricingPreview['items']);
            $subtotalAfterPromo = (int) data_get($pricingPreview, 'summary.subtotal_after_promo', 0);
            $voucherDiscount = (int) data_get($checkoutPreview, 'summary.voucher_discount_total', 0);
            $loyaltyDiscount = (int) data_get($checkoutPreview, 'summary.loyalty_discount_total', 0);
            $appliedManualDiscount = (int) data_get($checkoutPreview, 'summary.manual_discount_total', 0);
            $grandTotal = (int) data_get($checkoutPreview, 'summary.grand_total', 0);
            $changeAmount = $isCashPayment ? max(0, $cashAmount - $grandTotal) : 0;

            $transaction = Transaction::create([
                'cashier_id' => auth()->user()->id,
                'cashier_shift_id' => $activeShift->id,
                'is_sandbox' => $isSandbox,
                'warehouse_id' => $activeShift->warehouse_id,
                'customer_id' => $request->customer_id,
                'invoice' => $invoice,
                'cash' => $cashAmount,
                'change' => $changeAmount,
                'discount' => $appliedManualDiscount,
                'discount_type' => $discountType,
                'discount_value' => $discountValue,
                'discount_amount' => $appliedManualDiscount,
                'loyalty_points_redeemed' => (int) data_get($checkoutPreview, 'summary.applied_redeem_points', 0),
                'loyalty_discount_total' => $loyaltyDiscount,
                'customer_voucher_discount' => $voucherDiscount,
                'customer_voucher_code' => data_get($checkoutPreview, 'voucher.code'),
                'customer_voucher_name' => data_get($checkoutPreview, 'voucher.name'),
                'shipping_cost' => $shippingCost,
                'grand_total' => $grandTotal,
                'remarks' => $request->filled('remarks')
                    ? trim($request->string('remarks')->toString())
                    : null,
                'payment_method' => $paymentMethod,
                'payment_status' => 'paid',
                'bank_account_id' => null,
                'tax_rate' => data_get($checkoutPreview, 'summary.tax_rate'),
                'tax_total' => data_get($checkoutPreview, 'summary.tax_total', 0),
                'customer_npwp' => $request->customer_npwp,
            ]);

            foreach ($carts as $cart) {
                $pricingItem = $pricingItems->firstWhere('cart_id', $cart->id);
                $lineTotal = (int) data_get($pricingItem, 'line_total', $cart->price);
                $linePromoDiscount = (int) data_get($pricingItem, 'line_discount_total', 0);
                $baseUnitPrice = (int) data_get($pricingItem, 'base_unit_price', $cart->product->sell_price);
                $unitPrice = (int) data_get($pricingItem, 'effective_unit_price', $cart->product->sell_price);

                $detail = $transaction->details()->create([
                    'transaction_id' => $transaction->id,
                    'product_id' => $cart->product_id,
                    'unit_id' => $cart->unit_id,
                    'conversion_factor' => $cart->conversion_factor,
                    'qty' => $cart->qty,
                    'kitchen_print_qty' => max(
                        0,
                        (int) $cart->qty - (int) $cart->hold_printed_qty
                    ),
                    'base_unit_price' => $baseUnitPrice,
                    'unit_price' => $unitPrice,
                    'price' => $lineTotal,
                    'discount_total' => $linePromoDiscount,
                    'pricing_rule_id' => data_get($pricingItem, 'pricing_rule.id'),
                    'pricing_rule_name' => data_get($pricingItem, 'pricing_rule.name'),
                    'pricing_rule_kind' => data_get($pricingItem, 'pricing_rule.kind'),
                    'pricing_group_key' => data_get($pricingItem, 'pricing_group_key'),
                    'pricing_group_label' => data_get($pricingItem, 'pricing_group_label'),
                ]);

                $total_buy_price = $cart->product->buy_price * $cart->qty;
                $lineShare = $subtotalAfterPromo > 0 ? $lineTotal / $subtotalAfterPromo : 0;
                $allocatedManualDiscount = (int) round($appliedManualDiscount * $lineShare);
                $netSellPrice = max(0, $lineTotal - $allocatedManualDiscount);
                $profits = $netSellPrice - $total_buy_price;

                if (! $isSandbox) {
                    $transaction->profits()->create([
                        'transaction_id' => $transaction->id,
                        'total' => $profits,
                    ]);
                }

                $product = Product::find($cart->product_id);

                if ($isSandbox || $product->unlimited_stock) {
                    continue;
                }

                if ($product->is_composite) {
                    $product->load('components');
                    foreach ($product->components as $component) {
                        if ($component->unlimited_stock) {
                            continue;
                        }

                        $componentQty = (int) round((float) $component->pivot->qty * $cart->qty);
                        ProductWarehouse::where([
                            'product_id' => $component->id,
                            'warehouse_id' => $activeShift->warehouse_id,
                        ])->decrement('stock', $componentQty);
                        $component->decrement('stock', $componentQty);
                    }
                } else {
                    $baseQty = (int) round($cart->qty * (float) ($cart->conversion_factor ?? 1));
                    ProductWarehouse::where([
                        'product_id' => $product->id,
                        'warehouse_id' => $activeShift->warehouse_id,
                    ])->decrement('stock', $baseQty);
                    $product->decrement('stock', $baseQty);
                }
            }

            Cart::where('cashier_id', auth()->user()->id)->active()->delete();

            if (! $isSandbox) {
                $this->loyaltyService->finalizeTransaction($transaction, $customer, $checkoutPreview);
            }

            return Transaction::withSandbox()->with('customer')->findOrFail($transaction->id);
        });

        // Check if discount needs approval
        if (! $transaction->is_sandbox && $transaction->discount > 0 && $transaction->needsDiscountApproval()) {
            $transaction->update([
                'discount_approval_status' => 'pending',
                'payment_status' => 'pending_approval',
            ]);

            DiscountApprovalLog::create([
                'transaction_id' => $transaction->id,
                'cashier_id' => auth()->id(),
                'requested_discount' => (int) $transaction->discount,
                'status' => 'pending',
            ]);

            return redirect()
                ->route('transactions.print', $transaction->invoice)
                ->with('info', 'Transaksi menunggu approval supervisor.');
        }

        return to_route('transactions.print', $transaction->invoice)
            ->with('transaction_auto_print_invoice', $transaction->invoice);
    }

    public function print($invoice)
    {
        $autoPrintInvoice = session()->pull('transaction_auto_print_invoice');
        $autoPrint = is_string($autoPrintInvoice) && hash_equals($invoice, $autoPrintInvoice);
        $canReprint = auth()->user()?->isSuperAdmin() === true;

        if (! $autoPrint && ! $canReprint) {
            return to_route('transactions.index')
                ->with('error', 'Cetak ulang struk hanya dapat dilakukan oleh admin.');
        }

        // get transaction
        $transaction = Transaction::withSandbox()
            ->with('details.product', 'details.pricingRule', 'cashier', 'customer', 'receivable', 'bankAccount', 'warehouse')
            ->where('invoice', $invoice)
            ->firstOrFail();

        abort_unless(
            ! $transaction->is_sandbox
            || $transaction->cashier_id === auth()->id()
            || auth()->user()?->isSuperAdmin(),
            404
        );

        $paperSize = $transaction->warehouse?->receipt_paper_size ?? Setting::get('printer_paper_size', '80mm');
        $kitchenEnabled = (bool) ($transaction->warehouse?->kitchen_receipt_enabled ?? true);

        return Inertia::render('Dashboard/Transactions/Print', [
            'transaction' => $transaction,
            'autoPrint' => $autoPrint,
            'canReprint' => $canReprint,
            'tenantSettings' => [
                'receipt_paper_size' => $paperSize,
                'kitchen_receipt_enabled' => $kitchenEnabled,
                'receipt_font_size' => (float) ($transaction->warehouse?->receipt_font_size ?? 5.5),
            ],
        ]);
    }

    /**
     * Display transaction history.
     */
    public function history(Request $request)
    {
        $salesReturnTablesReady = Schema::hasTable('sales_returns') && Schema::hasTable('sales_return_items');

        $filters = [
            'invoice' => $request->input('invoice'),
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'warehouse_id' => $request->input('warehouse_id'),
        ];

        $query = ($request->user()->is_sandbox
            ? Transaction::withSandbox()->where('is_sandbox', true)
            : Transaction::query())
            ->with([
                'cashier:id,name',
                'warehouse:id,code,name',
                'cashierShift:id,opened_at,status',
                'customer:id,name',
                'receivable',
            ])
            ->withSum('details as total_items', 'qty')
            ->withSum('profits as total_profit', 'total')
            ->orderByDesc('created_at');

        if ($salesReturnTablesReady) {
            $query->with([
                'details.salesReturnItems.salesReturn:id,status',
                'salesReturns:id,transaction_id,code,status,created_at',
            ]);
        }

        $isCashierOperator = $this->tenantAccessService->isCashierOperator($request->user());

        if ($isCashierOperator) {
            $filters['warehouse_id'] = null;
        }

        if ($isCashierOperator || (! $request->user()->isSuperAdmin() && ! $request->user()->can('dashboard-access'))) {
            $query->where('cashier_id', $request->user()->id);
        } else {
            $this->tenantAccessService->apply($query, $request->user(), 'warehouse_id');
        }

        $query
            ->when($filters['invoice'], function (Builder $builder, $invoice) {
                $builder->where('invoice', 'like', '%'.$invoice.'%');
            })
            ->when($filters['start_date'], function (Builder $builder, $date) {
                $builder->whereDate('created_at', '>=', $date);
            })
            ->when($filters['end_date'], function (Builder $builder, $date) {
                $builder->whereDate('created_at', '<=', $date);
            })
            ->when($filters['warehouse_id'], function (Builder $builder, $warehouseId) {
                $builder->where('warehouse_id', $warehouseId);
            });

        $transactions = $query->paginate($this->perPage())->withQueryString();
        $warehouses = ! $isCashierOperator && ($request->user()->isSuperAdmin() || $request->user()->can('dashboard-access'))
            ? $this->tenantAccessService->visibleWarehouses($request->user())
            : Warehouse::active()
                ->when(
                    $request->user()->warehouse_id,
                    fn (Builder $builder, $warehouseId) => $builder->whereKey($warehouseId),
                    fn (Builder $builder) => $builder->whereRaw('1 = 0')
                )
                ->orderBy('code')
                ->get(['id', 'code', 'name']);
        $transactions->through(function (Transaction $transaction) use ($salesReturnTablesReady) {
            $canCreateSalesReturn = false;
            $returnApproval = null;

            if ($salesReturnTablesReady) {
                $pendingReturn = $transaction->salesReturns
                    ->first(fn ($salesReturn) => in_array($salesReturn->status, ['draft', 'waiting_approval'], true));
                $latestReturn = $pendingReturn
                    ?: $transaction->salesReturns->sortByDesc('created_at')->first();

                if ($latestReturn) {
                    $returnApproval = [
                        'id' => $latestReturn->id,
                        'code' => $latestReturn->code,
                        'status' => in_array($latestReturn->status, ['draft', 'waiting_approval'], true)
                            ? 'waiting_approval'
                            : $latestReturn->status,
                    ];
                }

                $allReturned = true;

                foreach ($transaction->details as $detail) {
                    $returnedQty = (int) $detail->salesReturnItems
                        ->filter(fn ($item) => $item->salesReturn?->status === 'completed')
                        ->sum('qty_return');

                    if ($returnedQty < (int) $detail->qty) {
                        $allReturned = false;
                        break;
                    }
                }

                $canCreateSalesReturn = ! $pendingReturn
                    && $transaction->details->isNotEmpty()
                    && ! $allReturned;
            }

            return [
                ...$transaction->toArray(),
                'can_create_sales_return' => $canCreateSalesReturn,
                'return_approval' => $returnApproval,
            ];
        });

        return Inertia::render('Dashboard/Transactions/History', [
            'transactions' => $transactions,
            'filters' => $filters,
            'salesReturnFeatureReady' => $salesReturnTablesReady,
            'warehouses' => $warehouses,
        ]);
    }

    /**
     * Confirm payment for bank transfer transactions
     */
    public function confirmPayment(Transaction $transaction)
    {
        if ($transaction->payment_status === 'paid') {
            return redirect()
                ->back()
                ->with('error', 'Transaksi sudah dibayar.');
        }

        $beforeStatus = $transaction->payment_status;
        $transaction->update([
            'payment_status' => 'paid',
        ]);

        $this->auditLogService->log(
            event: 'transaction.payment_confirmed',
            module: 'transactions',
            auditable: $transaction,
            description: "Pembayaran untuk invoice {$transaction->invoice} dikonfirmasi.",
            before: [
                'invoice' => $transaction->invoice,
                'payment_method' => $transaction->payment_method,
                'payment_status' => $beforeStatus,
                'bank_account_id' => $transaction->bank_account_id,
            ],
            after: [
                'invoice' => $transaction->invoice,
                'payment_method' => $transaction->payment_method,
                'payment_status' => 'paid',
                'bank_account_id' => $transaction->bank_account_id,
            ],
            meta: [
                'invoice' => $transaction->invoice,
                'bank_account_id' => $transaction->bank_account_id,
            ],
        );

        return redirect()
            ->back()
            ->with('success', "Pembayaran untuk invoice {$transaction->invoice} berhasil dikonfirmasi.");
    }

    private function isProductSellableAtWarehouse(int $productId, int $warehouseId): bool
    {
        return ProductWarehouse::query()
            ->where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->where('is_sellable', true)
            ->exists();
    }
}
