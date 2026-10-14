<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Http\Requests\CloseCashierShiftRequest;
use App\Http\Requests\ConfirmPasswordForForceCloseRequest;
use App\Http\Requests\StoreCashierShiftRequest;
use App\Models\CashierShift;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\AuditLogService;
use App\Services\CashierShiftService;
use App\Services\TenantAccessService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CashierShiftController extends Controller
{
    public function __construct(
        private readonly CashierShiftService $cashierShiftService,
        private readonly AuditLogService $auditLogService,
        private readonly TenantAccessService $tenantAccessService
    ) {}

    public function index(Request $request): Response
    {
        $filters = [
            'cashier_id' => $this->tenantAccessService->isCashierOperator($request->user())
                ? null
                : $request->input('cashier_id'),
            'status' => $request->input('status'),
            'opened_from' => $request->input('opened_from'),
            'opened_to' => $request->input('opened_to'),
        ];

        $query = CashierShift::query()
            ->with(['user:id,name', 'openedBy:id,name', 'closedBy:id,name', 'warehouse:id,code,name'])
            ->where('is_sandbox', (bool) $request->user()->is_sandbox)
            ->when($filters['cashier_id'], fn (Builder $builder, $cashierId) => $builder->where('user_id', $cashierId))
            ->when($filters['status'], fn (Builder $builder, $status) => $builder->where('status', $status))
            ->when($filters['opened_from'], fn (Builder $builder, $date) => $builder->whereDate('opened_at', '>=', $date))
            ->when($filters['opened_to'], fn (Builder $builder, $date) => $builder->whereDate('opened_at', '<=', $date))
            ->latest('opened_at');

        $query = $this->cashierShiftService->visibleToUser($query, $request->user());

        $shifts = $query->paginate($this->perPage())->withQueryString();
        $shifts->through(fn (CashierShift $shift) => $this->transformShift($shift));

        $activeShift = $this->cashierShiftService->getActiveShiftForUser($request->user()->id);
        $isCashierOperator = $this->tenantAccessService->isCashierOperator($request->user());
        $canViewTeam = ! $isCashierOperator && (
            $request->user()->isSuperAdmin()
            || $request->user()->can('cashier-shifts-force-close')
            || $request->user()->can('dashboard-access')
        );
        $accessibleWarehouseIds = $this->tenantAccessService->warehouseIds($request->user());
        $cashiers = $canViewTeam
            ? User::query()
                ->where('is_sandbox', (bool) $request->user()->is_sandbox)
                ->when($accessibleWarehouseIds !== null, fn (Builder $builder) => $builder->whereIn('warehouse_id', $accessibleWarehouseIds))
                ->orderBy('name')
                ->get(['id', 'name'])
            : collect([$request->user()->only(['id', 'name'])]);

        $assignedWarehouseId = ! $canViewTeam
            ? $request->user()->warehouse_id
            : null;
        $warehouses = $canViewTeam
            ? $this->tenantAccessService->visibleWarehouses($request->user())
            : Warehouse::active()
                ->when($assignedWarehouseId, fn (Builder $builder) => $builder->whereKey($assignedWarehouseId))
                ->orderBy('sort_order')
                ->orderBy('code')
                ->get(['id', 'code', 'name']);

        return Inertia::render('Dashboard/CashierShifts/Index', [
            'shifts' => $shifts,
            'filters' => $filters,
            'cashiers' => $cashiers,
            'activeShift' => $activeShift ? $this->transformShift($activeShift) : null,
            'warehouses' => $warehouses,
            'assignedWarehouseId' => $assignedWarehouseId,
            'canForceClose' => $this->tenantAccessService->canManageOtherCashiers($request->user()),
        ]);
    }

    public function show(Request $request, CashierShift $cashierShift): Response
    {
        $cashierShift = $this->resolveVisibleShift($request, $cashierShift);

        return Inertia::render('Dashboard/CashierShifts/Show', [
            'cashierShift' => $this->transformShift($cashierShift),
            'canForceClose' => $this->tenantAccessService->canManageOtherCashiers($request->user()),
        ]);
    }

    public function settlement(Request $request, CashierShift $cashierShift): Response
    {
        $cashierShift = $this->resolveVisibleShift($request, $cashierShift);
        $format = $request->string('format')->lower()->value() === 'a4' ? 'a4' : 'thermal80';

        if ($format === 'a4') {
            abort_unless(
                $this->tenantAccessService->canManageOtherCashiers($request->user()),
                403
            );
        }

        abort_if($cashierShift->isOpen(), 422, 'Settlement tersedia setelah shift kasir ditutup.');

        $transactions = $cashierShift->transactions()
            ->withoutGlobalScope(Transaction::SANDBOX_SCOPE)
            ->where('is_sandbox', (bool) $cashierShift->is_sandbox)
            ->with([
                'customer:id,name',
                'details.product:id,title,sku,category_id',
                'details.product.category:id,name',
            ])
            ->oldest('created_at')
            ->get();
        $returns = $cashierShift->salesReturns()
            ->where('is_sandbox', (bool) $cashierShift->is_sandbox)
            ->where('status', 'completed')
            ->with([
                'transaction:id,invoice',
                'items:id,sales_return_id,transaction_detail_id,product_id,qty_return,subtotal',
            ])
            ->oldest('completed_at')
            ->get();

        $returnedAmountsByTransaction = $returns
            ->groupBy('transaction_id')
            ->map(fn ($items) => (int) $items->sum('total_return_amount'));
        $returnedItemsByDetail = $returns
            ->flatMap(fn ($return) => $return->items)
            ->groupBy('transaction_detail_id')
            ->map(fn ($items) => [
                'qty' => (int) $items->sum('qty_return'),
                'total' => (int) $items->sum('subtotal'),
            ]);

        $settlementTransactions = $transactions
            ->map(function ($transaction) use ($returnedAmountsByTransaction, $returnedItemsByDetail) {
                $items = $transaction->details
                    ->map(function ($detail) use ($returnedItemsByDetail) {
                        $returned = $returnedItemsByDetail->get($detail->id, ['qty' => 0, 'total' => 0]);
                        $remainingQty = max(0, (int) $detail->qty - $returned['qty']);
                        $remainingTotal = max(0, (int) $detail->price - $returned['total']);

                        if ($remainingQty === 0) {
                            return null;
                        }

                        return [
                            'product_id' => $detail->product_id,
                            'title' => $detail->product?->title ?: 'Produk dihapus',
                            'sku' => $detail->product?->sku,
                            'category_id' => $detail->product?->category_id,
                            'category_name' => $detail->product?->category?->name ?: 'Tanpa Kategori',
                            'qty' => $remainingQty,
                            'unit_price' => (int) ($detail->unit_price ?: ($detail->qty > 0 ? round($detail->price / $detail->qty) : 0)),
                            'discount_total' => (int) $detail->discount_total,
                            'total' => $remainingTotal,
                        ];
                    })
                    ->filter()
                    ->values();
                $returnedTotal = (int) $returnedAmountsByTransaction->get($transaction->id, 0);

                return [
                    'transaction' => $transaction,
                    'items' => $items,
                    'net_total' => max(0, (int) $transaction->grand_total - $returnedTotal),
                ];
            })
            ->filter(fn ($row) => $row['net_total'] > 0)
            ->values();

        $paymentBreakdown = $settlementTransactions
            ->groupBy(fn ($row) => $row['transaction']->payment_method ?: 'cash')
            ->map(fn ($items, $method) => [
                'method' => $method,
                'transactions_count' => $items->count(),
                'total' => (int) $items->sum('net_total'),
                'paid_total' => (int) $items
                    ->filter(fn ($row) => $row['transaction']->payment_status === 'paid')
                    ->sum('net_total'),
                'pending_total' => (int) $items
                    ->filter(fn ($row) => $row['transaction']->payment_status !== 'paid')
                    ->sum('net_total'),
            ])
            ->sortBy('method')
            ->values()
            ->all();

        $productSummary = $settlementTransactions
            ->flatMap(fn ($row) => $row['items'])
            ->groupBy(fn ($item) => (string) ($item['product_id'] ?: 'deleted'))
            ->map(function ($items) {
                $first = $items->first();

                return [
                    'product_id' => $first['product_id'],
                    'title' => $first['title'],
                    'sku' => $first['sku'],
                    'category_id' => $first['category_id'],
                    'category_name' => $first['category_name'],
                    'qty' => (int) $items->sum('qty'),
                    'total' => (int) $items->sum('total'),
                ];
            })
            ->sortBy('title')
            ->values()
            ->all();

        $productGroups = collect($productSummary)
            ->groupBy(fn ($product) => (string) ($product['category_id'] ?: 'uncategorized'))
            ->map(function ($products) {
                $first = $products->first();

                return [
                    'category_id' => $first['category_id'],
                    'category_name' => $first['category_name'],
                    'qty' => (int) $products->sum('qty'),
                    'total' => (int) $products->sum('total'),
                    'products' => $products->values()->all(),
                ];
            })
            ->sortBy('category_name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all();

        $refundTotal = (int) $returns->sum('total_return_amount');
        $grossSalesTotal = (int) $transactions->sum('grand_total');
        $salesTotal = (int) $settlementTransactions->sum('net_total');
        $paidSalesTotal = (int) $settlementTransactions
            ->filter(fn ($row) => $row['transaction']->payment_status === 'paid')
            ->sum('net_total');
        $pendingSalesTotal = (int) $settlementTransactions
            ->filter(fn ($row) => $row['transaction']->payment_status !== 'paid')
            ->sum('net_total');
        $settlementShift = $this->transformShift($cashierShift);
        $settlementShift['transactions_count'] = $settlementTransactions->count();
        $settlementShift['cash_sales_total'] = (int) $settlementTransactions
            ->filter(fn ($row) => ($row['transaction']->payment_method ?: 'cash') === 'cash')
            ->sum('net_total');
        $settlementShift['non_cash_sales_total'] = $salesTotal - $settlementShift['cash_sales_total'];

        return Inertia::render('Dashboard/CashierShifts/Settlement', [
            'format' => $format,
            'settlement' => [
                'shift' => $settlementShift,
                'totals' => [
                    'sales_total' => $salesTotal,
                    'gross_sales_total' => $grossSalesTotal,
                    'paid_sales_total' => $paidSalesTotal,
                    'pending_sales_total' => $pendingSalesTotal,
                    'discount_total' => (int) $transactions->sum('discount'),
                    'tax_total' => (int) $transactions->sum('tax_total'),
                    'shipping_total' => (int) $transactions->sum('shipping_cost'),
                    'refund_total' => $refundTotal,
                    'net_sales_total' => $salesTotal,
                    'items_qty' => (int) $settlementTransactions->sum(fn ($row) => $row['items']->sum('qty')),
                ],
                'payment_breakdown' => $paymentBreakdown,
                'products' => $productSummary,
                'product_groups' => $productGroups,
                'transactions' => $settlementTransactions->map(fn ($row) => [
                    'id' => $row['transaction']->id,
                    'invoice' => $row['transaction']->invoice,
                    'created_at' => optional($row['transaction']->created_at)?->toISOString(),
                    'customer' => $row['transaction']->customer?->name ?: 'Umum',
                    'payment_method' => $row['transaction']->payment_method ?: 'cash',
                    'payment_status' => $row['transaction']->payment_status,
                    'items_qty' => (int) $row['items']->sum('qty'),
                    'items' => $row['items']->all(),
                    'discount' => (int) $row['transaction']->discount,
                    'tax_total' => (int) $row['transaction']->tax_total,
                    'shipping_cost' => (int) $row['transaction']->shipping_cost,
                    'grand_total' => (int) $row['net_total'],
                ])->values()->all(),
                'returns' => $returns->map(fn ($return) => [
                    'id' => $return->id,
                    'code' => $return->code,
                    'invoice' => $return->transaction?->invoice,
                    'completed_at' => optional($return->completed_at)?->toISOString(),
                    'return_type' => $return->return_type,
                    'total' => (int) $return->total_return_amount,
                ])->values()->all(),
            ],
        ]);
    }

    public function store(StoreCashierShiftRequest $request): RedirectResponse
    {
        $assignedWarehouseId = ! $request->user()->isSuperAdmin()
            ? $request->user()->warehouse_id
            : null;
        $requestedWarehouseId = $request->validated('warehouse_id');

        if ($assignedWarehouseId && $requestedWarehouseId && (int) $requestedWarehouseId !== (int) $assignedWarehouseId) {
            throw ValidationException::withMessages([
                'warehouse_id' => 'Kasir hanya dapat membuka shift pada outlet yang ditentukan.',
            ]);
        }

        $shift = $this->cashierShiftService->openShift(
            cashier: $request->user(),
            actor: $request->user(),
            openingCash: (int) $request->validated('opening_cash'),
            notes: $request->validated('notes'),
            warehouseId: $assignedWarehouseId ?: $requestedWarehouseId,
        );

        $this->auditLogService->log(
            event: 'cashier_shift.opened',
            module: 'cashier_shifts',
            auditable: $shift,
            description: 'Shift kasir dibuka.',
            after: $this->shiftAuditPayload($shift),
            meta: [
                'cashier_id' => $shift->user_id,
                'opened_by' => $shift->opened_by,
            ],
        );

        $target = $request->input('redirect_to') === 'transactions'
            ? route('transactions.index')
            : route('cashier-shifts.show', $shift);

        return redirect($target)->with('success', 'Shift kasir berhasil dibuka.');
    }

    public function close(CloseCashierShiftRequest $request, CashierShift $cashierShift, ConfirmPasswordForForceCloseRequest $confirmPasswordRequest): RedirectResponse
    {
        $cashierShift = $this->resolveVisibleShift($request, $cashierShift);
        $before = $this->shiftAuditPayload($cashierShift);
        $forceClose = $cashierShift->user_id !== $request->user()->id;

        if ($forceClose && ! $this->tenantAccessService->canManageOtherCashiers($request->user())) {
            abort(403);
        }

        if ($forceClose && ! $confirmPasswordRequest->recentlyConfirmed()) {
            $request->session()->put('url.intended', $request->headers->get('referer') ?: route('cashier-shifts.show', $cashierShift));
            $request->session()->put('security.step_up_context', [
                'route' => $request->route()?->getName(),
                'method' => $request->method(),
                'intended' => $request->headers->get('referer') ?: route('cashier-shifts.show', $cashierShift),
                'target' => $cashierShift->id,
            ]);

            $this->auditLogService->log(
                event: 'security.privileged_action_challenged',
                module: 'security',
                auditable: $cashierShift,
                description: 'Force close shift memerlukan konfirmasi password ulang.',
                meta: [
                    'severity' => 'high',
                    'route' => $request->route()?->getName(),
                ],
            );

            return redirect()->route('password.confirm');
        }

        $closedShift = $this->cashierShiftService->closeShift(
            shift: $cashierShift,
            actor: $request->user(),
            actualCash: (int) $request->validated('actual_cash'),
            closeNotes: $request->validated('close_notes'),
            forceClose: $forceClose,
        );

        $this->auditLogService->log(
            event: $forceClose ? 'cashier_shift.force_closed' : 'cashier_shift.closed',
            module: 'cashier_shifts',
            auditable: $closedShift,
            description: $forceClose ? 'Shift kasir ditutup paksa.' : 'Shift kasir ditutup.',
            before: $before,
            after: $this->shiftAuditPayload($closedShift),
            meta: [
                'cashier_id' => $closedShift->user_id,
                'closed_by' => $closedShift->closed_by,
            ],
        );

        return to_route('cashier-shifts.settlement', $closedShift)->with('success', 'Shift kasir berhasil ditutup. Settlement siap dicetak.');
    }

    private function resolveVisibleShift(Request $request, CashierShift $cashierShift): CashierShift
    {
        $query = CashierShift::query()
            ->with(['user:id,name', 'openedBy:id,name', 'closedBy:id,name', 'warehouse:id,code,name'])
            ->whereKey($cashierShift->id);

        $query = $this->cashierShiftService->visibleToUser($query, $request->user());

        return $query->firstOrFail();
    }

    private function transformShift(CashierShift $shift): array
    {
        $summary = $this->cashierShiftService->calculateSummary($shift);

        return [
            'id' => $shift->id,
            'status' => $shift->status,
            'is_sandbox' => (bool) $shift->is_sandbox,
            'opened_at' => optional($shift->opened_at)?->toISOString(),
            'closed_at' => optional($shift->closed_at)?->toISOString(),
            'opening_cash' => (int) $shift->opening_cash,
            'expected_cash' => $shift->isOpen() ? $summary['expected_cash'] : (int) $shift->expected_cash,
            'actual_cash' => $shift->actual_cash !== null ? (int) $shift->actual_cash : null,
            'cash_difference' => $shift->isOpen()
                ? null
                : ($shift->cash_difference !== null ? (int) $shift->cash_difference : null),
            'cash_sales_total' => $shift->isOpen() ? $summary['cash_sales_total'] : (int) $shift->cash_sales_total,
            'non_cash_sales_total' => $shift->isOpen() ? $summary['non_cash_sales_total'] : (int) $shift->non_cash_sales_total,
            'cash_refund_total' => $shift->isOpen() ? $summary['cash_refund_total'] : (int) $shift->cash_refund_total,
            'non_cash_refund_total' => $shift->isOpen() ? $summary['non_cash_refund_total'] : (int) $shift->non_cash_refund_total,
            'transactions_count' => $shift->isOpen() ? $summary['transactions_count'] : (int) $shift->transactions_count,
            'sales_returns_count' => $shift->isOpen() ? $summary['sales_returns_count'] : (int) $shift->sales_returns_count,
            'notes' => $shift->notes,
            'close_notes' => $shift->close_notes,
            'warehouse' => $shift->warehouse ? [
                'id' => $shift->warehouse->id,
                'code' => $shift->warehouse->code,
                'name' => $shift->warehouse->name,
            ] : null,
            'user' => $shift->user ? [
                'id' => $shift->user->id,
                'name' => $shift->user->name,
            ] : null,
            'opened_by' => $shift->openedBy ? [
                'id' => $shift->openedBy->id,
                'name' => $shift->openedBy->name,
            ] : null,
            'closed_by' => $shift->closedBy ? [
                'id' => $shift->closedBy->id,
                'name' => $shift->closedBy->name,
            ] : null,
        ];
    }

    private function shiftAuditPayload(CashierShift $shift): array
    {
        return [
            'status' => $shift->status,
            'opening_cash' => (int) $shift->opening_cash,
            'expected_cash' => (int) ($shift->expected_cash ?? $shift->opening_cash),
            'actual_cash' => $shift->actual_cash !== null ? (int) $shift->actual_cash : null,
            'cash_difference' => $shift->cash_difference !== null ? (int) $shift->cash_difference : null,
            'transactions_count' => (int) ($shift->transactions_count ?? 0),
            'sales_returns_count' => (int) ($shift->sales_returns_count ?? 0),
        ];
    }
}
