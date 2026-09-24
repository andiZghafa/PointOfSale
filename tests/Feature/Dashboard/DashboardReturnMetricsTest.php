<?php

namespace Tests\Feature\Dashboard;

use App\Models\Category;
use App\Models\Product;
use App\Models\SalesReturn;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class DashboardReturnMetricsTest extends TestCase
{
    use RefreshDatabase;

    public function test_dashboard_uses_net_sales_after_completed_returns(): void
    {
        Permission::firstOrCreate(['name' => 'dashboard-access', 'guard_name' => 'web']);
        $admin = User::factory()->create();
        $admin->givePermissionTo('dashboard-access');
        $product = $this->createProduct();

        $fullyReturned = $this->createTransaction($admin, 'TRX-FULL', 100000, 40000, $product, 2);
        $partiallyReturned = $this->createTransaction($admin, 'TRX-PARTIAL', 100000, 40000, $product, 2);
        $this->createTransaction($admin, 'TRX-CLEAN', 50000, 20000, $product, 1);

        $this->createCompletedReturn($fullyReturned, 2, 100000);
        $this->createCompletedReturn($partiallyReturned, 1, 40000);

        $this->actingAs($admin)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Index')
                ->where('totalTransactions', 2)
                ->where('todayTransactions', 2)
                ->where('totalRevenue', 110000)
                ->where('todaySales', 110000)
                ->where('totalProfit', 44000)
                ->where('todayProfit', 44000)
                ->where('currentMonthSales', 110000)
                ->has('revenueTrend', 1)
                ->where('revenueTrend.0.total', 110000)
                ->has('topProducts', 1)
                ->where('topProducts.0.qty', 2)
                ->where('topProducts.0.total', 110000)
                ->has('recentTransactions', 2)
                ->where('recentTransactions.0.invoice', 'TRX-CLEAN')
                ->where('recentTransactions.0.total', 50000)
                ->where('recentTransactions.1.invoice', 'TRX-PARTIAL')
                ->where('recentTransactions.1.total', 60000));
    }

    private function createProduct(): Product
    {
        $category = Category::create([
            'name' => 'Dashboard Return',
            'description' => 'Dashboard Return',
            'image' => 'dashboard-return-category.png',
        ]);

        return Product::create([
            'category_id' => $category->id,
            'image' => 'dashboard-return-product.png',
            'barcode' => 'BAR-'.Str::upper(Str::random(8)),
            'sku' => 'SKU-'.Str::upper(Str::random(8)),
            'title' => 'Produk Dashboard Return',
            'description' => 'Produk Dashboard Return',
            'buy_price' => 30000,
            'sell_price' => 50000,
            'stock' => 10,
            'tax_rate' => 0,
        ]);
    }

    private function createTransaction(
        User $cashier,
        string $invoice,
        int $grandTotal,
        int $profit,
        Product $product,
        int $qty
    ): Transaction {
        $transaction = Transaction::create([
            'cashier_id' => $cashier->id,
            'invoice' => $invoice,
            'cash' => $grandTotal,
            'change' => 0,
            'discount' => 0,
            'grand_total' => $grandTotal,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
            'tax_rate' => 0,
        ]);
        $transaction->forceFill([
            'created_at' => match ($invoice) {
                'TRX-FULL' => now()->subMinutes(2),
                'TRX-PARTIAL' => now()->subMinute(),
                default => now(),
            },
        ])->saveQuietly();

        $transaction->details()->create([
            'product_id' => $product->id,
            'qty' => $qty,
            'unit_price' => (int) ($grandTotal / $qty),
            'price' => $grandTotal,
        ]);
        $transaction->profits()->create(['total' => $profit]);

        return $transaction;
    }

    private function createCompletedReturn(Transaction $transaction, int $qty, int $subtotal): void
    {
        $return = SalesReturn::create([
            'code' => 'SR-'.Str::upper(Str::random(8)),
            'transaction_id' => $transaction->id,
            'cashier_id' => $transaction->cashier_id,
            'status' => 'completed',
            'return_type' => 'refund_cash',
            'refund_amount' => $subtotal,
            'credited_amount' => 0,
            'total_return_amount' => $subtotal,
            'completed_at' => now(),
        ]);

        $detail = $transaction->details()->firstOrFail();
        $return->items()->create([
            'transaction_detail_id' => $detail->id,
            'product_id' => $detail->product_id,
            'qty_sold' => $detail->qty,
            'qty_returned_before' => 0,
            'qty_return' => $qty,
            'unit_price' => (int) ($subtotal / $qty),
            'subtotal' => $subtotal,
            'return_reason' => 'Pengujian dashboard',
            'restock_to_inventory' => true,
        ]);
    }
}
