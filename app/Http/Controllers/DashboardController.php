<?php

namespace App\Http\Controllers;

use App\Models\CashierShift;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Profit;
use App\Models\SalesReturn;
use App\Models\SalesReturnItem;
use App\Models\Setting;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use App\Models\User;
use App\Services\CashierShiftService;
use App\Services\TenantAccessService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function __construct(
        private readonly TenantAccessService $tenantAccessService
    ) {}

    public function index(CashierShiftService $cashierShiftService)
    {
        $user = request()->user();
        $warehouseIds = $this->tenantAccessService->warehouseIds($user);
        $netTransactionExpression = $this->netTransactionExpression();
        $netTransactions = $this->netTransactionQuery($user);
        $totalCategories = Category::query()
            ->when($warehouseIds !== null, fn (Builder $query) => $query->whereHas(
                'products.warehouses',
                fn (Builder $warehouseQuery) => $warehouseQuery->whereIn('warehouses.id', $warehouseIds)
            ))
            ->count();
        $totalProducts = $this->applyProductTenantScope(Product::query(), $warehouseIds)->count();
        $totalTransactions = (clone $netTransactions)
            ->whereRaw("{$netTransactionExpression} > 0")
            ->count('transactions.id');
        $totalCustomers = Customer::query()
            ->when($warehouseIds !== null, fn (Builder $query) => $query->whereHas(
                'transactions',
                fn (Builder $transactionQuery) => $transactionQuery->whereIn('warehouse_id', $warehouseIds)
            ))
            ->count();
        $totalRevenue = (int) (clone $netTransactions)->sum(DB::raw($netTransactionExpression));
        $totalProfit = $this->netProfitQuery($user)->sum(DB::raw($this->netProfitExpression()));
        $averageOrder = $totalTransactions > 0 ? $totalRevenue / $totalTransactions : 0;
        $todayNetTransactions = (clone $netTransactions)
            ->whereDate('transactions.created_at', Carbon::today());
        $todayTransactions = (clone $todayNetTransactions)
            ->whereRaw("{$netTransactionExpression} > 0")
            ->count('transactions.id');

        // New: Today's Sales and Profit
        $todaySales = (int) (clone $todayNetTransactions)->sum(DB::raw($netTransactionExpression));
        $todayProfit = (int) $this->netProfitQuery($user)
            ->whereDate('profits.created_at', Carbon::today())
            ->sum(DB::raw($this->netProfitExpression()));

        // New: Monthly Target (from settings)
        $monthlyTarget = Setting::where('key', 'monthly_sales_target')->first()?->value ?? 0;
        $currentMonthSales = (int) (clone $netTransactions)
            ->whereMonth('transactions.created_at', Carbon::now()->month)
            ->whereYear('transactions.created_at', Carbon::now()->year)
            ->sum(DB::raw($netTransactionExpression));

        $revenueTrend = (clone $netTransactions)
            ->selectRaw("DATE(transactions.created_at) as date, SUM({$netTransactionExpression}) as total")
            ->groupBy('date')
            ->havingRaw("SUM({$netTransactionExpression}) > 0")
            ->orderBy('date', 'desc')
            ->take(12)
            ->get()
            ->map(function ($row) {
                return [
                    'date' => $row->date,
                    'label' => Carbon::parse($row->date)->format('d M'),
                    'total' => (int) $row->total,
                ];
            })
            ->reverse()
            ->values();

        $returnedItems = $this->completedReturnItemsSubquery();
        $remainingQtyExpression = 'CASE WHEN transaction_details.qty - COALESCE(completed_return_items.returned_qty, 0) > 0 '
            .'THEN transaction_details.qty - COALESCE(completed_return_items.returned_qty, 0) ELSE 0 END';
        $remainingItemTotalExpression = 'CASE WHEN transaction_details.price - COALESCE(completed_return_items.returned_total, 0) > 0 '
            .'THEN transaction_details.price - COALESCE(completed_return_items.returned_total, 0) ELSE 0 END';

        $topProducts = TransactionDetail::query()
            ->leftJoinSub($returnedItems, 'completed_return_items', fn ($join) => $join->on('transaction_details.id', '=', 'completed_return_items.transaction_detail_id'))
            ->select('transaction_details.product_id')
            ->selectRaw("SUM({$remainingQtyExpression}) as qty")
            ->selectRaw("SUM({$remainingItemTotalExpression}) as total")
            ->whereHas('transaction', fn (Builder $query) => $this->tenantAccessService->apply($query, $user))
            ->with('product:id,title,sku')
            ->groupBy('transaction_details.product_id')
            ->havingRaw("SUM({$remainingQtyExpression}) > 0")
            ->orderByDesc('qty')
            ->take(3)
            ->get()
            ->map(function ($detail) {
                return [
                    'name' => $detail->product?->title ?? 'Produk terhapus',
                    'sku' => $detail->product?->sku ?? '-',
                    'qty' => (int) $detail->qty,
                    'total' => (int) $detail->total,
                ];
            });

        // New: Low Stock Products (stock < 10)
        $lowStockProducts = $this->applyProductTenantScope(Product::query(), $warehouseIds)
            ->where('stock', '<', 10)
            ->orderBy('stock', 'asc')
            ->take(5)
            ->get()
            ->map(function ($product) {
                return [
                    'name' => $product->title,
                    'stock' => (int) $product->stock,
                    'image' => $product->image,
                ];
            });

        // New: Slow Moving Products (no sales in 30 days)
        $thirtyDaysAgo = Carbon::now()->subDays(30);
        $recentlySoldProductIds = TransactionDetail::query()
            ->leftJoinSub($this->completedReturnItemsSubquery(), 'completed_return_items', fn ($join) => $join->on('transaction_details.id', '=', 'completed_return_items.transaction_detail_id'))
            ->where('transaction_details.created_at', '>=', $thirtyDaysAgo)
            ->whereHas('transaction', fn (Builder $query) => $this->tenantAccessService->apply($query, $user))
            ->select('transaction_details.product_id')
            ->groupBy('transaction_details.product_id')
            ->havingRaw("SUM({$remainingQtyExpression}) > 0")
            ->pluck('transaction_details.product_id');

        $slowMovingProducts = $this->applyProductTenantScope(Product::query(), $warehouseIds)
            ->whereNotIn('id', $recentlySoldProductIds)
            ->where('stock', '>', 0)
            ->take(5)
            ->get()
            ->map(function ($product) {
                return [
                    'name' => $product->title,
                    'stock' => (int) $product->stock,
                    'image' => $product->image,
                ];
            });

        $recentTransactions = (clone $netTransactions)
            ->select('transactions.*')
            ->selectRaw("{$netTransactionExpression} as net_total")
            ->whereRaw("{$netTransactionExpression} > 0")
            ->with('cashier:id,name', 'customer:id,name')
            ->latest('transactions.created_at')
            ->take(5)
            ->get()
            ->map(function ($transaction) {
                return [
                    'invoice' => $transaction->invoice,
                    'date' => Carbon::parse($transaction->created_at)->format('d M Y'),
                    'customer' => $transaction->customer?->name ?? '-',
                    'cashier' => $transaction->cashier?->name ?? '-',
                    'total' => (int) $transaction->net_total,
                ];
            });

        $topCustomers = (clone $netTransactions)
            ->select('transactions.customer_id')
            ->selectRaw('COUNT(transactions.id) as orders')
            ->selectRaw("SUM({$netTransactionExpression}) as total")
            ->with('customer:id,name')
            ->whereNotNull('transactions.customer_id')
            ->whereRaw("{$netTransactionExpression} > 0")
            ->groupBy('transactions.customer_id')
            ->orderByDesc('total')
            ->take(5)
            ->get()
            ->map(function ($row) {
                return [
                    'name' => $row->customer?->name ?? 'Pelanggan',
                    'orders' => (int) $row->orders,
                    'total' => (int) $row->total,
                ];
            });

        $topLocations = (clone $netTransactions)
            ->join('customers', 'transactions.customer_id', '=', 'customers.id')
            ->select('customers.village_name', DB::raw('COUNT(*) as orders'))
            ->whereNotNull('customers.village_name')
            ->whereRaw("{$netTransactionExpression} > 0")
            ->groupBy('customers.village_name')
            ->orderByDesc('orders')
            ->take(5)
            ->get()
            ->map(function ($row) {
                return [
                    'name' => $row->village_name ?? 'Lainnya',
                    'orders' => (int) $row->orders,
                ];
            });

        $activeShiftsQuery = CashierShift::query()
            ->with('user:id,name')
            ->where('is_sandbox', false)
            ->open()
            ->latest('opened_at');
        $this->tenantAccessService->apply($activeShiftsQuery, $user);
        $activeShifts = $activeShiftsQuery
            ->take(5)
            ->get()
            ->map(function (CashierShift $shift) use ($cashierShiftService, $netTransactionExpression, $user) {
                $summary = $cashierShiftService->calculateSummary($shift);
                $summary['transactions_count'] = $this->netTransactionQuery($user)
                    ->where('transactions.cashier_shift_id', $shift->id)
                    ->whereRaw("{$netTransactionExpression} > 0")
                    ->count('transactions.id');

                return [
                    'id' => $shift->id,
                    'opened_at' => optional($shift->opened_at)?->toISOString(),
                    'opening_cash' => (int) $shift->opening_cash,
                    'expected_cash' => $summary['expected_cash'],
                    'transactions_count' => $summary['transactions_count'],
                    'cash_sales_total' => $summary['cash_sales_total'],
                    'user' => [
                        'id' => $shift->user?->id,
                        'name' => $shift->user?->name,
                    ],
                ];
            })
            ->values();

        return Inertia::render('Dashboard/Index', [
            'totalCategories' => $totalCategories,
            'totalProducts' => $totalProducts,
            'totalTransactions' => $totalTransactions,
            'totalCustomers' => $totalCustomers,
            'revenueTrend' => $revenueTrend,
            'totalRevenue' => (int) $totalRevenue,
            'totalProfit' => (int) $totalProfit,
            'averageOrder' => (int) round($averageOrder),
            'todayTransactions' => (int) $todayTransactions,
            'todaySales' => (int) $todaySales,
            'todayProfit' => (int) $todayProfit,
            'monthlyTarget' => (int) $monthlyTarget,
            'currentMonthSales' => (int) $currentMonthSales,
            'topProducts' => $topProducts,
            'lowStockProducts' => $lowStockProducts,
            'slowMovingProducts' => $slowMovingProducts,
            'recentTransactions' => $recentTransactions,
            'topCustomers' => $topCustomers,
            'topLocations' => $topLocations,
            'activeShifts' => $activeShifts,
        ]);
    }

    private function completedReturnsSubquery()
    {
        return SalesReturn::query()
            ->select('transaction_id')
            ->selectRaw('SUM(total_return_amount) as returned_total')
            ->where('status', 'completed')
            ->groupBy('transaction_id');
    }

    private function completedReturnItemsSubquery()
    {
        return SalesReturnItem::query()
            ->join('sales_returns', 'sales_returns.id', '=', 'sales_return_items.sales_return_id')
            ->select('sales_return_items.transaction_detail_id')
            ->selectRaw('SUM(sales_return_items.qty_return) as returned_qty')
            ->selectRaw('SUM(sales_return_items.subtotal) as returned_total')
            ->where('sales_returns.status', 'completed')
            ->groupBy('sales_return_items.transaction_detail_id');
    }

    private function netTransactionQuery(User $user): Builder
    {
        $query = Transaction::query()
            ->leftJoinSub(
                $this->completedReturnsSubquery(),
                'completed_returns',
                fn ($join) => $join->on('transactions.id', '=', 'completed_returns.transaction_id')
            );

        return $this->tenantAccessService->apply($query, $user, 'transactions.warehouse_id');
    }

    private function netTransactionExpression(): string
    {
        return 'CASE WHEN transactions.grand_total - COALESCE(completed_returns.returned_total, 0) > 0 '
            .'THEN transactions.grand_total - COALESCE(completed_returns.returned_total, 0) ELSE 0 END';
    }

    private function netProfitQuery(User $user)
    {
        $query = Profit::query()
            ->join('transactions', 'transactions.id', '=', 'profits.transaction_id')
            ->leftJoinSub(
                $this->completedReturnsSubquery(),
                'completed_returns',
                fn ($join) => $join->on('transactions.id', '=', 'completed_returns.transaction_id')
            )
            ->where('transactions.is_sandbox', false);

        return $this->tenantAccessService->apply($query, $user, 'transactions.warehouse_id');
    }

    private function netProfitExpression(): string
    {
        $netTransactionExpression = $this->netTransactionExpression();

        return "CASE WHEN transactions.grand_total > 0 THEN profits.total * ({$netTransactionExpression}) / transactions.grand_total ELSE 0 END";
    }

    private function applyProductTenantScope(Builder $query, ?array $warehouseIds): Builder
    {
        return $query->when(
            $warehouseIds !== null,
            fn (Builder $builder) => $builder->whereHas(
                'warehouses',
                fn (Builder $warehouseQuery) => $warehouseQuery->whereIn('warehouses.id', $warehouseIds)
            )
        );
    }
}
