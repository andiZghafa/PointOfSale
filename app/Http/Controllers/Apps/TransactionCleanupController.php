<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\CashierShift;
use App\Models\Customer;
use App\Models\CustomerVoucher;
use App\Models\DiscountApprovalLog;
use App\Models\LoyaltyPointHistory;
use App\Models\Profit;
use App\Models\Receivable;
use App\Models\SalesReturn;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use App\Services\AuditLogService;
use App\Services\CashierShiftService;
use App\Services\LoyaltyService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class TransactionCleanupController extends Controller
{
    private const CONFIRMATION = 'HAPUS TRANSAKSI';

    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly CashierShiftService $cashierShiftService,
        private readonly LoyaltyService $loyaltyService,
    ) {}

    public function index(Request $request): Response
    {
        $validated = $request->validate([
            'mode' => ['nullable', Rule::in(['exact', 'before', 'invoice'])],
            'date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'invoice' => ['nullable', 'string', 'max:100'],
            'preview' => ['nullable', 'boolean'],
        ]);

        $mode = $validated['mode'] ?? 'before';
        $date = $validated['date'] ?? now()->toDateString();
        $invoice = trim($validated['invoice'] ?? '');
        $preview = null;

        if ($request->boolean('preview')) {
            $query = $this->transactionQuery($mode, $date, $invoice);
            $transactionIds = (clone $query)->select('transactions.id');

            $preview = [
                'count' => (int) (clone $query)->count(),
                'grand_total' => (int) (clone $query)->sum('grand_total'),
                'first_transaction_at' => (clone $query)->min('created_at'),
                'last_transaction_at' => (clone $query)->max('created_at'),
                'returns_count' => (int) SalesReturn::query()
                    ->whereIn('transaction_id', clone $transactionIds)
                    ->count(),
                'shift_count' => (int) (clone $query)
                    ->whereNotNull('cashier_shift_id')
                    ->distinct()
                    ->count('cashier_shift_id'),
                'open_shift_count' => (int) (clone $query)
                    ->whereHas('cashierShift', fn (Builder $shiftQuery) => $shiftQuery->open())
                    ->distinct()
                    ->count('cashier_shift_id'),
                'sample' => (clone $query)
                    ->with('cashier:id,name')
                    ->latest('created_at')
                    ->limit(8)
                    ->get(['id', 'invoice', 'cashier_id', 'grand_total', 'created_at', 'is_sandbox'])
                    ->map(fn (Transaction $transaction) => [
                        'id' => $transaction->id,
                        'invoice' => $transaction->invoice,
                        'cashier' => $transaction->cashier?->name ?? '-',
                        'grand_total' => (int) $transaction->grand_total,
                        'created_at' => $transaction->created_at?->toISOString(),
                        'is_sandbox' => (bool) $transaction->is_sandbox,
                    ]),
            ];
        }

        return Inertia::render('Dashboard/Transactions/Cleanup', [
            'filters' => compact('mode', 'date', 'invoice'),
            'preview' => $preview,
            'confirmationText' => self::CONFIRMATION,
        ]);
    }

    public function destroy(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'mode' => ['required', Rule::in(['exact', 'before', 'invoice'])],
            'date' => ['nullable', 'required_unless:mode,invoice', 'date_format:Y-m-d', 'before_or_equal:today'],
            'invoice' => ['nullable', 'required_if:mode,invoice', 'string', 'max:100'],
            'expected_count' => ['required', 'integer', 'min:1'],
            'confirmation' => ['required', Rule::in([self::CONFIRMATION])],
        ], [
            'confirmation.in' => 'Ketik HAPUS TRANSAKSI dengan tepat untuk melanjutkan.',
            'expected_count.min' => 'Tidak ada transaksi yang dapat dihapus.',
        ]);

        $result = DB::transaction(function () use ($validated) {
            $transactions = $this->transactionQuery(
                $validated['mode'],
                $validated['date'] ?? null,
                trim($validated['invoice'] ?? '')
            )
                ->lockForUpdate()
                ->get(['id', 'customer_id', 'cashier_shift_id', 'grand_total']);

            if ($transactions->count() !== (int) $validated['expected_count']) {
                throw ValidationException::withMessages([
                    'expected_count' => 'Data transaksi berubah sejak preview. Tampilkan preview ulang sebelum menghapus.',
                ]);
            }

            $transactionIds = $transactions->pluck('id');
            $shiftIds = $transactions->pluck('cashier_shift_id')->filter()->unique()->values();
            $customerIds = $transactions->pluck('customer_id')->filter()->unique()->values();

            $openShiftCount = CashierShift::query()
                ->whereIn('id', $shiftIds)
                ->open()
                ->count();

            if ($openShiftCount > 0) {
                throw ValidationException::withMessages([
                    'date' => 'Rentang ini berisi transaksi dari shift yang masih terbuka. Tutup shift tersebut terlebih dahulu.',
                    'invoice' => 'Transaksi ini berasal dari shift yang masih terbuka. Tutup shift tersebut terlebih dahulu.',
                ]);
            }

            $returnsCount = SalesReturn::query()->whereIn('transaction_id', $transactionIds)->count();
            $grandTotal = (int) $transactions->sum('grand_total');

            foreach ($transactionIds->chunk(500) as $ids) {
                CustomerVoucher::query()
                    ->whereIn('used_transaction_id', $ids)
                    ->update(['is_used' => false, 'used_at' => null, 'used_transaction_id' => null]);
                LoyaltyPointHistory::query()->whereIn('transaction_id', $ids)->delete();
                Receivable::query()->whereIn('transaction_id', $ids)->delete();
                DiscountApprovalLog::query()->whereIn('transaction_id', $ids)->delete();
                Profit::query()->whereIn('transaction_id', $ids)->delete();
                TransactionDetail::query()->whereIn('transaction_id', $ids)->delete();
                Transaction::withSandbox()->whereIn('id', $ids)->delete();
            }

            foreach (CashierShift::query()->whereIn('id', $shiftIds)->get() as $shift) {
                $summary = $this->cashierShiftService->calculateSummary($shift);
                $shift->forceFill([
                    ...$summary,
                    'cash_difference' => $shift->actual_cash === null
                        ? null
                        : (int) $shift->actual_cash - $summary['expected_cash'],
                ])->save();
            }

            $this->rebuildCustomerLoyalty($customerIds->all());

            return [
                'count' => $transactions->count(),
                'grand_total' => $grandTotal,
                'returns_count' => $returnsCount,
                'shift_count' => $shiftIds->count(),
            ];
        });

        $this->auditLogService->log(
            event: 'transactions.cleanup',
            module: 'transactions',
            auditable: ['target_label' => 'Pembersihan transaksi'],
            description: $result['count'].' transaksi dihapus melalui halaman pembersihan.',
            before: [
                'mode' => $validated['mode'],
                'date' => $validated['date'] ?? null,
                'invoice' => $validated['invoice'] ?? null,
                ...$result,
            ],
            meta: ['severity' => 'critical'],
        );

        return redirect()
            ->route('transactions.cleanup')
            ->with('success', $result['count'].' transaksi berhasil dihapus. Stok produk tidak diubah.');
    }

    private function transactionQuery(string $mode, ?string $date, ?string $invoice = null): Builder
    {
        $query = Transaction::withSandbox();

        if ($mode === 'invoice') {
            return filled($invoice)
                ? $query->where('invoice', trim($invoice))
                : $query->whereRaw('1 = 0');
        }

        $boundary = CarbonImmutable::createFromFormat('Y-m-d', $date, config('app.timezone'))->startOfDay();

        return $mode === 'exact'
            ? $query->where('created_at', '>=', $boundary)->where('created_at', '<', $boundary->addDay())
            : $query->where('created_at', '<', $boundary);
    }

    private function rebuildCustomerLoyalty(array $customerIds): void
    {
        foreach (Customer::query()->whereIn('id', $customerIds)->get() as $customer) {
            $remainingTransactions = Transaction::query()->where('customer_id', $customer->id);
            $runningPoints = 0;

            foreach ($customer->loyaltyPointHistories()->oldest('created_at')->oldest('id')->get() as $history) {
                $runningPoints = max(0, $runningPoints + (int) $history->points_delta);
                $history->forceFill(['balance_after' => $runningPoints])->save();
            }

            $customer->forceFill([
                'loyalty_points' => $runningPoints,
                'loyalty_total_spent' => (int) (clone $remainingTransactions)->sum('grand_total'),
                'loyalty_transaction_count' => (int) (clone $remainingTransactions)->count(),
                'last_purchase_at' => (clone $remainingTransactions)->max('created_at'),
            ])->save();

            if ($customer->is_loyalty_member) {
                $this->loyaltyService->syncTier($customer->fresh());
            }
        }
    }
}
