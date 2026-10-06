<?php

namespace App\Http\Controllers\Reports;

use App\Exports\SalesReportExport;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Profit;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use App\Models\User;
use App\Services\TenantAccessService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class SalesReportController extends Controller
{
    public function __construct(
        private readonly TenantAccessService $tenantAccessService
    ) {}

    /**
     * Display the sales report.
     */
    public function index(Request $request)
    {
        $filters = $this->filters($request);

        $listQuery = Transaction::query()
            ->with(['cashier:id,name', 'customer:id,name', 'warehouse:id,code,name'])
            ->withSum('details as total_items', 'qty')
            ->withSum('profits as total_profit', 'total');
        $this->tenantAccessService->apply($listQuery, $request->user());
        $baseListQuery = $this->applyFilters(
            $listQuery,
            $filters
        )->orderByDesc('created_at');

        $transactions = (clone $baseListQuery)
            ->paginate(10)
            ->withQueryString();

        $aggregateBaseQuery = Transaction::query();
        $this->tenantAccessService->apply($aggregateBaseQuery, $request->user());
        $aggregateQuery = $this->applyFilters($aggregateBaseQuery, $filters);

        $totals = (clone $aggregateQuery)
            ->selectRaw('
                COUNT(*) as orders_count,
                COALESCE(SUM(grand_total), 0) as revenue_total,
                COALESCE(SUM(discount), 0) as discount_total
            ')
            ->first();

        $transactionIds = (clone $aggregateQuery)->pluck('id');

        $itemsSold = $transactionIds->isNotEmpty()
            ? TransactionDetail::whereIn('transaction_id', $transactionIds)->sum('qty')
            : 0;

        $profitTotal = $transactionIds->isNotEmpty()
            ? Profit::whereIn('transaction_id', $transactionIds)->sum('total')
            : 0;

        $summary = [
            'orders_count' => (int) ($totals->orders_count ?? 0),
            'revenue_total' => (int) ($totals->revenue_total ?? 0),
            'discount_total' => (int) ($totals->discount_total ?? 0),
            'items_sold' => (int) $itemsSold,
            'profit_total' => (int) $profitTotal,
            'average_order' => ($totals->orders_count ?? 0) > 0
                ? (int) round($totals->revenue_total / $totals->orders_count)
                : 0,
        ];

        $accessibleWarehouseIds = $this->tenantAccessService->warehouseIds($request->user());

        return Inertia::render('Dashboard/Reports/Sales', [
            'transactions' => $transactions,
            'summary' => $summary,
            'filters' => $filters,
            'cashiers' => User::select('id', 'name')
                ->when($accessibleWarehouseIds !== null, fn ($query) => $query->whereIn('warehouse_id', $accessibleWarehouseIds))
                ->orderBy('name')->get(),
            'customers' => Customer::select('id', 'name')->orderBy('name')->get(),
            'warehouses' => $this->tenantAccessService->visibleWarehouses($request->user()),
        ]);
    }

    /**
     * Export the filtered sales report to Excel.
     */
    public function export(Request $request)
    {
        $filters = $this->filters($request);
        $suffix = collect([$filters['start_date'], $filters['end_date']])
            ->filter()
            ->implode('-');
        $filename = 'laporan-penjualan'.($suffix ? '-'.$suffix : '').'.xlsx';

        return Excel::download(
            new SalesReportExport($filters, $this->tenantAccessService->warehouseIds($request->user())),
            $filename
        );
    }

    protected function filters(Request $request): array
    {
        return [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'invoice' => $request->input('invoice'),
            'cashier_ids' => $this->integerIds(
                $request->input('cashier_ids', $request->input('cashier_id'))
            ),
            'customer_id' => $request->input('customer_id'),
            'warehouse_ids' => $this->integerIds(
                $request->input('warehouse_ids', $request->input('warehouse_id'))
            ),
        ];
    }

    protected function integerIds(mixed $value): array
    {
        $values = is_array($value) ? $value : [$value];

        return collect($values)
            ->filter(fn ($id) => $id !== null && $id !== '')
            ->map(fn ($id) => (int) $id)
            ->filter(fn (int $id) => $id > 0)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Apply table filters.
     */
    protected function applyFilters($query, array $filters)
    {
        return $query
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('invoice', 'like', '%'.$invoice.'%'))
            ->when($filters['cashier_ids'] ?? [], fn ($q, $cashiers) => $q->whereIn('cashier_id', $cashiers))
            ->when($filters['customer_id'] ?? null, fn ($q, $customer) => $q->where('customer_id', $customer))
            ->when($filters['start_date'] ?? null, fn ($q, $start) => $q->whereDate('created_at', '>=', $start))
            ->when($filters['end_date'] ?? null, fn ($q, $end) => $q->whereDate('created_at', '<=', $end))
            ->when($filters['warehouse_ids'] ?? [], fn ($q, $warehouses) => $q->whereIn('warehouse_id', $warehouses));
    }
}
