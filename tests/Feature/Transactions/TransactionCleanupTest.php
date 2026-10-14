<?php

namespace Tests\Feature\Transactions;

use App\Models\CashierShift;
use App\Models\Category;
use App\Models\Product;
use App\Models\Profit;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class TransactionCleanupTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $permission = Permission::firstOrCreate([
            'name' => 'transaction-cleanup-access',
            'guard_name' => 'web',
        ]);

        $this->admin = User::factory()->create();
        $this->admin->givePermissionTo($permission);
    }

    public function test_user_without_permission_cannot_access_cleanup_page(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('transactions.cleanup'))
            ->assertForbidden();
    }

    public function test_super_admin_can_access_cleanup_page_without_direct_permission(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole(Role::create([
            'name' => 'super-admin',
            'guard_name' => 'web',
        ]));

        $this->actingAs($superAdmin)
            ->get(route('transactions.cleanup'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Cleanup'));
    }

    public function test_preview_before_date_excludes_boundary_date_and_includes_sandbox_transactions(): void
    {
        $this->createTransaction('TRX-OLD', '2026-09-22 12:00:00', false);
        $this->createTransaction('TRX-SANDBOX', '2026-09-22 13:00:00', true);
        $this->createTransaction('TRX-BOUNDARY', '2026-09-23 09:00:00', false);

        $this->actingAs($this->admin)
            ->get(route('transactions.cleanup', [
                'mode' => 'before',
                'date' => '2026-09-23',
                'preview' => 1,
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Cleanup')
                ->where('preview.count', 2)
                ->where('preview.grand_total', 20000)
                ->where('filters.mode', 'before')
                ->where('filters.date', '2026-09-23'));
    }

    public function test_cleanup_deletes_selected_transactions_and_recalculates_closed_shift(): void
    {
        $shift = CashierShift::create([
            'user_id' => $this->admin->id,
            'opened_by' => $this->admin->id,
            'opened_at' => '2026-09-22 08:00:00',
            'closed_at' => '2026-09-22 18:00:00',
            'opening_cash' => 50000,
            'expected_cash' => 70000,
            'actual_cash' => 70000,
            'cash_sales_total' => 20000,
            'transactions_count' => 2,
            'cash_difference' => 0,
            'status' => CashierShift::STATUS_CLOSED,
        ]);

        $deleted = $this->createTransaction('TRX-DELETE', '2026-09-22 12:00:00', false, $shift);
        $kept = $this->createTransaction('TRX-KEEP', '2026-09-23 12:00:00', false, $shift);
        $product = $this->createProduct();

        TransactionDetail::create([
            'transaction_id' => $deleted->id,
            'product_id' => $product->id,
            'qty' => 1,
            'price' => 10000,
        ]);
        Profit::create(['transaction_id' => $deleted->id, 'total' => 5000]);

        $this->actingAs($this->admin)
            ->withSession($this->recentlyConfirmedSession())
            ->delete(route('transactions.cleanup.destroy'), [
                'mode' => 'before',
                'date' => '2026-09-23',
                'expected_count' => 1,
                'confirmation' => 'HAPUS TRANSAKSI',
            ])
            ->assertRedirect(route('transactions.cleanup'));

        $this->assertDatabaseMissing('transactions', ['id' => $deleted->id]);
        $this->assertDatabaseHas('transactions', ['id' => $kept->id]);
        $this->assertDatabaseMissing('transaction_details', ['transaction_id' => $deleted->id]);
        $this->assertDatabaseMissing('profits', ['transaction_id' => $deleted->id]);

        $shift->refresh();
        $this->assertSame(1, $shift->transactions_count);
        $this->assertSame(10000, $shift->cash_sales_total);
        $this->assertSame(60000, $shift->expected_cash);
        $this->assertSame(10000, $shift->cash_difference);
    }

    public function test_cleanup_can_preview_and_delete_one_transaction_by_invoice(): void
    {
        $deleted = $this->createTransaction('TRX-SINGLE-DELETE', '2026-09-22 12:00:00', false);
        $kept = $this->createTransaction('TRX-SINGLE-KEEP', '2026-09-22 13:00:00', false);

        $this->actingAs($this->admin)
            ->get(route('transactions.cleanup', [
                'mode' => 'invoice',
                'invoice' => $deleted->invoice,
                'preview' => 1,
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Cleanup')
                ->where('filters.mode', 'invoice')
                ->where('filters.invoice', $deleted->invoice)
                ->where('preview.count', 1)
                ->where('preview.sample.0.invoice', $deleted->invoice));

        $this->actingAs($this->admin)
            ->withSession($this->recentlyConfirmedSession())
            ->delete(route('transactions.cleanup.destroy'), [
                'mode' => 'invoice',
                'invoice' => $deleted->invoice,
                'expected_count' => 1,
                'confirmation' => 'HAPUS TRANSAKSI',
            ])
            ->assertRedirect(route('transactions.cleanup'));

        $this->assertDatabaseMissing('transactions', ['id' => $deleted->id]);
        $this->assertDatabaseHas('transactions', ['id' => $kept->id]);
    }

    public function test_cleanup_is_blocked_when_selected_transaction_has_open_shift(): void
    {
        $shift = CashierShift::create([
            'user_id' => $this->admin->id,
            'opened_by' => $this->admin->id,
            'opened_at' => '2026-09-22 08:00:00',
            'opening_cash' => 50000,
            'expected_cash' => 60000,
            'cash_sales_total' => 10000,
            'transactions_count' => 1,
            'status' => CashierShift::STATUS_OPEN,
        ]);

        $transaction = $this->createTransaction('TRX-OPEN', '2026-09-22 12:00:00', false, $shift);

        $this->from(route('transactions.cleanup'))
            ->actingAs($this->admin)
            ->withSession($this->recentlyConfirmedSession())
            ->delete(route('transactions.cleanup.destroy'), [
                'mode' => 'before',
                'date' => '2026-09-23',
                'expected_count' => 1,
                'confirmation' => 'HAPUS TRANSAKSI',
            ])
            ->assertRedirect(route('transactions.cleanup'))
            ->assertSessionHasErrors('date');

        $this->assertDatabaseHas('transactions', ['id' => $transaction->id]);
    }

    private function createTransaction(
        string $invoice,
        string $createdAt,
        bool $sandbox,
        ?CashierShift $shift = null
    ): Transaction {
        $transaction = Transaction::withoutEvents(fn () => Transaction::create([
            'cashier_id' => $this->admin->id,
            'cashier_shift_id' => $shift?->id,
            'is_sandbox' => $sandbox,
            'invoice' => $invoice,
            'cash' => 10000,
            'change' => 0,
            'discount' => 0,
            'grand_total' => 10000,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]));

        $transaction->forceFill([
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ])->saveQuietly();

        return $transaction;
    }

    private function createProduct(): Product
    {
        $category = Category::create([
            'name' => 'Cleanup '.Str::random(6),
            'description' => 'Test cleanup',
        ]);

        return Product::create([
            'category_id' => $category->id,
            'image' => 'cleanup-product.png',
            'barcode' => 'BAR-'.Str::upper(Str::random(8)),
            'sku' => 'SKU-'.Str::upper(Str::random(8)),
            'title' => 'Produk Cleanup',
            'description' => 'Produk test cleanup',
            'buy_price' => 5000,
            'sell_price' => 10000,
            'stock' => 10,
            'tax_rate' => 0,
        ]);
    }
}
