<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Http\Requests\CloseCashierShiftRequest;
use App\Http\Requests\ConfirmPasswordForForceCloseRequest;
use App\Http\Requests\StoreCashierShiftRequest;
use App\Models\CashierShift;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\AuditLogService;
use App\Services\CashierShiftService;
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
        private readonly AuditLogService $auditLogService
    ) {}

    public function index(Request $request): Response
    {
        $filters = [
            'cashier_id' => $request->input('cashier_id'),
            'status' => $request->input('status'),
            'opened_from' => $request->input('opened_from'),
            'opened_to' => $request->input('opened_to'),
        ];

        $query = CashierShift::query()
            ->with(['user:id,name', 'openedBy:id,name', 'closedBy:id,name', 'warehouse:id,code,name'])
            ->when($filters['cashier_id'], fn (Builder $builder, $cashierId) => $builder->where('user_id', $cashierId))
            ->when($filters['status'], fn (Builder $builder, $status) => $builder->where('status', $status))
            ->when($filters['opened_from'], fn (Builder $builder, $date) => $builder->whereDate('opened_at', '>=', $date))
            ->when($filters['opened_to'], fn (Builder $builder, $date) => $builder->whereDate('opened_at', '<=', $date))
            ->latest('opened_at');

        $query = $this->cashierShiftService->visibleToUser($query, $request->user());

        $shifts = $query->paginate($this->perPage())->withQueryString();
        $shifts->through(fn (CashierShift $shift) => $this->transformShift($shift));

        $activeShift = $this->cashierShiftService->getActiveShiftForUser($request->user()->id);
        $cashiers = $request->user()->isSuperAdmin() || $request->user()->can('cashier-shifts-force-close')
            ? User::query()->orderBy('name')->get(['id', 'name'])
            : collect([$request->user()->only(['id', 'name'])]);

        $assignedWarehouseId = ! $request->user()->isSuperAdmin()
            ? $request->user()->warehouse_id
            : null;
        $warehouses = Warehouse::active()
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
            'canForceClose' => $request->user()->isSuperAdmin() || $request->user()->can('cashier-shifts-force-close'),
        ]);
    }

    public function show(Request $request, CashierShift $cashierShift): Response
    {
        $cashierShift = $this->resolveVisibleShift($request, $cashierShift);

        return Inertia::render('Dashboard/CashierShifts/Show', [
            'cashierShift' => $this->transformShift($cashierShift),
            'canForceClose' => $request->user()->isSuperAdmin() || $request->user()->can('cashier-shifts-force-close'),
        ]);
    }

    public function settlement(Request $request, CashierShift $cashierShift): Response
    {
        $cashierShift = $this->resolveVisibleShift($request, $cashierShift);
        $format = $request->string('format')->lower()->value() === 'a4' ? 'a4' : 'thermal80';

        if ($format === 'a4') {
            abort_unless(
                $request->user()->isSuperAdmin() || $request->user()->can('cashier-shifts-force-close'),
                403
            );
        }

        abort_if($cashierShift->isOpen(), 422, 'Settlement tersedia setelah shift kasir ditutup.');

        $transactions = $cashierShift->transactions()
            ->with(['customer:id,name', 'details.product:id,title,sku'])
            ->oldest('created_at')
            ->get();
        $returns = $cashierShift->salesReturns()
            ->where('status', 'completed')
            ->with('transaction:id,invoice')
            ->oldest('completed_at')
            ->get();

        $paymentBreakdown = $transactions
            ->groupBy(fn ($transaction) => $transaction->payment_method ?: 'cash')
            ->map(fn ($items, $method) => [
                'method' => $method,
                'transactions_count' => $items->count(),
                'total' => (int) $items->sum('grand_total'),
                'paid_total' => (int) $items->where('payment_status', 'paid')->sum('grand_total'),
                'pending_total' => (int) $items->where('payment_status', '!=', 'paid')->sum('grand_total'),
            ])
            ->sortBy('method')
            ->values()
            ->all();

        $productSummary = $transactions
            ->flatMap(fn ($transaction) => $transaction->details)
            ->groupBy(fn ($detail) => (string) ($detail->product_id ?: 'deleted'))
            ->map(function ($items) {
                $first = $items->first();

                return [
                    'product_id' => $first->product_id,
                    'title' => $first->product?->title ?: 'Produk dihapus',
                    'sku' => $first->product?->sku,
                    'qty' => (int) $items->sum('qty'),
                    'total' => (int) $items->sum('price'),
                ];
            })
            ->sortBy('title')
            ->values()
            ->all();

        $refundTotal = (int) $returns->sum('total_return_amount');
        $salesTotal = (int) $transactions->sum('grand_total');

        return Inertia::render('Dashboard/CashierShifts/Settlement', [
            'format' => $format,
            'settlement' => [
                'shift' => $this->transformShift($cashierShift),
                'totals' => [
                    'sales_total' => $salesTotal,
                    'paid_sales_total' => (int) $transactions->where('payment_status', 'paid')->sum('grand_total'),
                    'pending_sales_total' => (int) $transactions->where('payment_status', '!=', 'paid')->sum('grand_total'),
                    'discount_total' => (int) $transactions->sum('discount'),
                    'tax_total' => (int) $transactions->sum('tax_total'),
                    'shipping_total' => (int) $transactions->sum('shipping_cost'),
                    'refund_total' => $refundTotal,
                    'net_sales_total' => $salesTotal - $refundTotal,
                    'items_qty' => (int) $transactions->sum(fn ($transaction) => $transaction->details->sum('qty')),
                ],
                'payment_breakdown' => $paymentBreakdown,
                'products' => $productSummary,
                'transactions' => $transactions->map(fn ($transaction) => [
                    'id' => $transaction->id,
                    'invoice' => $transaction->invoice,
                    'created_at' => optional($transaction->created_at)?->toISOString(),
                    'customer' => $transaction->customer?->name ?: 'Umum',
                    'payment_method' => $transaction->payment_method ?: 'cash',
                    'payment_status' => $transaction->payment_status,
                    'items_qty' => (int) $transaction->details->sum('qty'),
                    'items' => $transaction->details->map(fn ($detail) => [
                        'title' => $detail->product?->title ?: 'Produk dihapus',
                        'sku' => $detail->product?->sku,
                        'qty' => (int) $detail->qty,
                        'unit_price' => (int) ($detail->unit_price ?: ($detail->qty > 0 ? round($detail->price / $detail->qty) : 0)),
                        'discount_total' => (int) $detail->discount_total,
                        'total' => (int) $detail->price,
                    ])->values()->all(),
                    'discount' => (int) $transaction->discount,
                    'tax_total' => (int) $transaction->tax_total,
                    'shipping_cost' => (int) $transaction->shipping_cost,
                    'grand_total' => (int) $transaction->grand_total,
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

        if ($forceClose && ! ($request->user()->isSuperAdmin() || $request->user()->can('cashier-shifts-force-close'))) {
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
