<?php

namespace App\Http\Controllers\Reports;

use App\Exports\ProductReportExport;
use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\TransactionDetail;
use App\Services\TenantAccessService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class ProductReportController extends Controller
{
    public function __construct(
        private readonly TenantAccessService $tenantAccessService
    ) {}

    /**
     * Display product sales report grouped by product.
     */
    public function index(Request $request)
    {
        $filters = $this->filters($request);

        $baseQuery = $this->buildBaseQuery($request, $filters);

        $aggregatedQuery = $this->buildAggregatedQuery($baseQuery);

        $products = (clone $aggregatedQuery)
            ->paginate(10)
            ->withQueryString();

        $details = $this->buildDetailQuery($baseQuery)
            ->paginate(15, ['*'], 'detail_page')
            ->withQueryString();

        // Calculate totals across all matching products (for summary cards & footer totals)
        $summaryTotals = DB::query()->fromSub(clone $aggregatedQuery, 'sub')
            ->selectRaw('
                COUNT(*) as products_count,
                COALESCE(SUM(total_qty), 0) as total_qty,
                COALESCE(SUM(gross_sales), 0) as gross_sales,
                COALESCE(SUM(total_discount), 0) as total_discount,
                COALESCE(SUM(net_sales), 0) as net_sales
            ')
            ->first();

        // Count unique transactions involved
        $uniqueTrxCount = (clone $baseQuery)
            ->distinct('transaction_details.transaction_id')
            ->count('transaction_details.transaction_id');

        $summary = [
            'products_count' => (int) ($summaryTotals->products_count ?? 0),
            'total_qty' => (int) ($summaryTotals->total_qty ?? 0),
            'gross_sales' => (int) round($summaryTotals->gross_sales ?? 0),
            'total_discount' => (int) round($summaryTotals->total_discount ?? 0),
            'net_sales' => (int) round($summaryTotals->net_sales ?? 0),
            'transactions_count' => (int) $uniqueTrxCount,
        ];

        $accessibleWarehouseIds = $this->tenantAccessService->warehouseIds($request->user());

        return Inertia::render('Dashboard/Reports/Products', [
            'products' => $products,
            'details' => $details,
            'summary' => $summary,
            'filters' => $filters,
            'warehouses' => $this->tenantAccessService->visibleWarehouses($request->user()),
            'availableProducts' => Product::select('id', 'title', 'sku')
                ->when($accessibleWarehouseIds !== null, fn (Builder $query) => $query->whereHas(
                    'warehouses',
                    fn (Builder $warehouseQuery) => $warehouseQuery->whereIn('warehouses.id', $accessibleWarehouseIds)
                ))
                ->orderBy('title')
                ->get(),
        ]);
    }

    /**
     * Export the filtered product report to Excel.
     */
    public function export(Request $request)
    {
        $filters = $this->filters($request);
        $suffix = collect([$filters['start_date'], $filters['end_date']])
            ->filter()
            ->implode('-');
        $filename = 'laporan-produk'.($suffix ? '-'.$suffix : '').'.xlsx';

        $query = $this->buildDetailQuery(
            $this->buildBaseQuery($request, $filters)
        );

        return Excel::download(
            new ProductReportExport($query->get()),
            $filename
        );
    }

    /**
     * Build the filtered base query joining transaction details, transactions, products, and categories.
     */
    protected function buildBaseQuery(Request $request, array $filters)
    {
        $trxSubtotals = DB::raw('(SELECT transaction_id, SUM(price) as trx_subtotal FROM transaction_details GROUP BY transaction_id) as trx_subtotals');
        $completedReturnItems = DB::table('sales_return_items')
            ->join('sales_returns', 'sales_returns.id', '=', 'sales_return_items.sales_return_id')
            ->select('sales_return_items.transaction_detail_id')
            ->selectRaw('SUM(sales_return_items.qty_return) as returned_qty')
            ->where('sales_returns.status', 'completed')
            ->groupBy('sales_return_items.transaction_detail_id');
        $remainingQtyExpression = $this->remainingQtyExpression();

        $query = TransactionDetail::query()
            ->join('transactions', 'transactions.id', '=', 'transaction_details.transaction_id')
            ->join('products', 'products.id', '=', 'transaction_details.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->leftJoin($trxSubtotals, 'trx_subtotals.transaction_id', '=', 'transactions.id')
            ->leftJoinSub($completedReturnItems, 'completed_return_items', fn ($join) => $join
                ->on('transaction_details.id', '=', 'completed_return_items.transaction_detail_id'))
            ->where('transactions.is_sandbox', false)
            ->where('transactions.payment_status', 'paid')
            ->whereRaw("{$remainingQtyExpression} > 0");

        // Scope to user's accessible tenants/warehouses
        $this->tenantAccessService->apply($query, $request->user(), 'transactions.warehouse_id');

        // Apply filters
        $query
            ->when($filters['start_date'] ?? null, fn ($q, $start) => $q->whereDate('transactions.created_at', '>=', $start))
            ->when($filters['end_date'] ?? null, fn ($q, $end) => $q->whereDate('transactions.created_at', '<=', $end))
            ->when(! empty($filters['warehouse_ids']), fn ($q) => $q->whereIn('transactions.warehouse_id', $filters['warehouse_ids']))
            ->when(! empty($filters['product_ids']), fn ($q) => $q->whereIn('transaction_details.product_id', $filters['product_ids']));

        return $query;
    }

    /**
     * Apply the same product-level calculations to the page and Excel export.
     */
    protected function buildAggregatedQuery(Builder $query): Builder
    {
        $remainingQty = $this->remainingQtyExpression();
        $remainingRatio = "CASE WHEN transaction_details.qty > 0 THEN (({$remainingQty}) * 1.0 / transaction_details.qty) ELSE 0 END";
        $transactionDiscount = '(COALESCE(transactions.discount, 0) + COALESCE(transactions.loyalty_discount_total, 0) + COALESCE(transactions.customer_voucher_discount, 0))';
        $allocatedTransactionDiscount = "CASE WHEN trx_subtotals.trx_subtotal > 0 THEN ((transaction_details.price * 1.0) / trx_subtotals.trx_subtotal) * {$transactionDiscount} ELSE 0 END";

        return (clone $query)
            ->selectRaw("
                products.id as product_id,
                products.title as product_name,
                products.sku as product_sku,
                categories.name as category_name,
                SUM({$remainingQty}) as total_qty,
                SUM((transaction_details.price + COALESCE(transaction_details.discount_total, 0)) * ({$remainingRatio})) as gross_sales,
                SUM((COALESCE(transaction_details.discount_total, 0) + ({$allocatedTransactionDiscount})) * ({$remainingRatio})) as total_discount,
                SUM((transaction_details.price - ({$allocatedTransactionDiscount})) * ({$remainingRatio})) as net_sales,
                COUNT(DISTINCT transaction_details.transaction_id) as transactions_count
            ")
            ->groupBy('products.id', 'products.title', 'products.sku', 'categories.name')
            ->orderByDesc('net_sales');
    }

    /**
     * Build transaction-level rows for the on-screen detail and Excel export.
     */
    protected function buildDetailQuery(Builder $query): Builder
    {
        $remainingQty = $this->remainingQtyExpression();
        $remainingRatio = "CASE WHEN transaction_details.qty > 0 THEN (({$remainingQty}) * 1.0 / transaction_details.qty) ELSE 0 END";
        $transactionDiscount = '(COALESCE(transactions.discount, 0) + COALESCE(transactions.loyalty_discount_total, 0) + COALESCE(transactions.customer_voucher_discount, 0))';
        $allocatedTransactionDiscount = "CASE WHEN trx_subtotals.trx_subtotal > 0 THEN ((transaction_details.price * 1.0) / trx_subtotals.trx_subtotal) * {$transactionDiscount} ELSE 0 END";

        return (clone $query)
            ->leftJoin('warehouses', 'warehouses.id', '=', 'transactions.warehouse_id')
            ->selectRaw("
                transaction_details.id as detail_id,
                transactions.id as transaction_id,
                transactions.invoice as transaction_number,
                transactions.created_at as transaction_date,
                products.id as product_id,
                products.title as product_name,
                products.sku as product_sku,
                categories.name as category_name,
                warehouses.id as warehouse_id,
                warehouses.name as warehouse_name,
                COALESCE(
                    NULLIF(transaction_details.unit_price, 0),
                    CASE WHEN transaction_details.qty > 0
                        THEN transaction_details.price * 1.0 / transaction_details.qty
                        ELSE 0
                    END
                ) as unit_price,
                {$remainingQty} as total_qty,
                (transaction_details.price + COALESCE(transaction_details.discount_total, 0)) * ({$remainingRatio}) as gross_sales,
                (COALESCE(transaction_details.discount_total, 0) + ({$allocatedTransactionDiscount})) * ({$remainingRatio}) as total_discount,
                (transaction_details.price - ({$allocatedTransactionDiscount})) * ({$remainingRatio}) as net_sales
            ")
            ->orderByDesc('transactions.created_at')
            ->orderByDesc('transaction_details.id');
    }

    protected function remainingQtyExpression(): string
    {
        return 'CASE WHEN transaction_details.qty - COALESCE(completed_return_items.returned_qty, 0) > 0 '
            .'THEN transaction_details.qty - COALESCE(completed_return_items.returned_qty, 0) ELSE 0 END';
    }

    /**
     * Extract normalized filter parameters from request.
     */
    protected function filters(Request $request): array
    {
        return [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'warehouse_ids' => $this->integerIds(
                $request->input('warehouse_ids', $request->input('warehouse_id'))
            ),
            'product_ids' => $this->integerIds(
                $request->input('product_ids', $request->input('product_id'))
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
}
