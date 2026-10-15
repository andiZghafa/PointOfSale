<?php

namespace App\Http\Controllers\Reports;

use App\Exports\SalesReportExport;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Profit;
use App\Models\Transaction;
use App\Models\User;
use App\Services\SalesReportMetricsService;
use App\Services\TenantAccessService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class SalesReportController extends Controller
{
    public function __construct(
        private readonly TenantAccessService $tenantAccessService,
        private readonly SalesReportMetricsService $salesMetrics
    ) {}

    /**
     * Display the sales report.
     */
    public function index(Request $request)
    {
        $filters = $this->filters($request);

        $baseQuery = $this->buildReportQuery($request, $filters);

        $listQuery = (clone $baseQuery)
            ->select('transactions.*')
            ->selectRaw('report_metrics.items_sold as total_items')
            ->selectRaw('report_metrics.discount_total as report_discount_total')
            ->selectRaw('report_metrics.net_sales as report_net_sales')
            ->with(['cashier:id,name', 'customer:id,name', 'warehouse:id,code,name'])
            ->withSum('profits as total_profit', 'total');

        $transactions = $listQuery
            ->orderByDesc('transactions.created_at')
            ->paginate(10)
            ->withQueryString();

        $totals = (clone $baseQuery)
            ->selectRaw('
                COUNT(*) as orders_count,
                COALESCE(SUM(report_metrics.net_sales), 0) as revenue_total,
                COALESCE(SUM(report_metrics.discount_total), 0) as discount_total,
                COALESCE(SUM(report_metrics.items_sold), 0) as items_sold
            ')
            ->first();

        $transactionIds = (clone $baseQuery)->pluck('transactions.id');

        $profitTotal = $transactionIds->isNotEmpty()
            ? Profit::whereIn('transaction_id', $transactionIds)->sum('total')
            : 0;

        $summary = [
            'orders_count' => (int) ($totals->orders_count ?? 0),
            'revenue_total' => (int) ($totals->revenue_total ?? 0),
            'discount_total' => (int) ($totals->discount_total ?? 0),
            'items_sold' => (int) round($totals->items_sold ?? 0),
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
            new SalesReportExport(
                $this->buildReportQuery($request, $filters)
                    ->select('transactions.*')
                    ->selectRaw('report_metrics.items_sold as total_items')
                    ->selectRaw('report_metrics.discount_total as report_discount_total')
                    ->selectRaw('report_metrics.net_sales as report_net_sales')
                    ->with(['cashier:id,name', 'customer:id,name', 'warehouse:id,code,name'])
                    ->withSum('profits as total_profit', 'total')
                    ->orderByDesc('transactions.created_at')
            ),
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
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('transactions.invoice', 'like', '%'.$invoice.'%'))
            ->when($filters['cashier_ids'] ?? [], fn ($q, $cashiers) => $q->whereIn('transactions.cashier_id', $cashiers))
            ->when($filters['customer_id'] ?? null, fn ($q, $customer) => $q->where('transactions.customer_id', $customer))
            ->when($filters['start_date'] ?? null, fn ($q, $start) => $q->whereDate('transactions.created_at', '>=', $start))
            ->when($filters['end_date'] ?? null, fn ($q, $end) => $q->whereDate('transactions.created_at', '<=', $end))
            ->when($filters['warehouse_ids'] ?? [], fn ($q, $warehouses) => $q->whereIn('transactions.warehouse_id', $warehouses));
    }

    protected function buildReportQuery(Request $request, array $filters): Builder
    {
        $query = Transaction::query()
            ->joinSub(
                $this->salesMetrics->transactionMetricsSubquery(),
                'report_metrics',
                fn ($join) => $join->on('report_metrics.transaction_id', '=', 'transactions.id')
            );

        $this->tenantAccessService->apply($query, $request->user(), 'transactions.warehouse_id');

        return $this->applyFilters($query, $filters);
    }
}
