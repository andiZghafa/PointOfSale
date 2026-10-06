<?php

namespace Tests\Feature\Authorization;

use App\Models\CashierShift;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CashierShiftService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class TenantDataScopeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['transactions-access', 'dashboard-access', 'cashier-shifts-access', 'cashier-shifts-close', 'cashier-shifts-force-close'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        Role::firstOrCreate(['name' => 'Kasir', 'guard_name' => 'web'])
            ->syncPermissions([
                'transactions-access',
                'dashboard-access',
                'cashier-shifts-access',
                'cashier-shifts-close',
                'cashier-shifts-force-close',
            ]);
    }

    public function test_cashier_only_sees_own_transaction_history(): void
    {
        $warehouse = Warehouse::factory()->create();
        $cashier = User::factory()->create(['warehouse_id' => $warehouse->id]);
        $otherCashier = User::factory()->create(['warehouse_id' => $warehouse->id]);
        $cashier->assignRole('Kasir');

        $this->createTransaction($cashier, $warehouse, 'OWN-001');
        $this->createTransaction($otherCashier, $warehouse, 'OTHER-001');

        $this->actingAs($cashier)
            ->get(route('transactions.history'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('transactions.data', 1)
                ->where('transactions.data.0.invoice', 'OWN-001'));
    }

    public function test_dashboard_user_only_sees_selected_tenant_transactions(): void
    {
        $allowedWarehouse = Warehouse::factory()->create();
        $otherWarehouse = Warehouse::factory()->create();
        $dashboardUser = User::factory()->create(['all_warehouse_access' => false]);
        $dashboardUser->givePermissionTo(['transactions-access', 'dashboard-access']);
        $dashboardUser->accessibleWarehouses()->sync([$allowedWarehouse->id]);

        $this->createTransaction(User::factory()->create(), $allowedWarehouse, 'ALLOWED-001');
        $this->createTransaction(User::factory()->create(), $otherWarehouse, 'HIDDEN-001');

        $this->actingAs($dashboardUser)
            ->get(route('transactions.history'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('transactions.data', 1)
                ->where('transactions.data.0.invoice', 'ALLOWED-001'));
    }

    public function test_cashier_shift_scope_never_exposes_coworker_shift(): void
    {
        $warehouse = Warehouse::factory()->create();
        $cashier = User::factory()->create(['warehouse_id' => $warehouse->id]);
        $otherCashier = User::factory()->create(['warehouse_id' => $warehouse->id]);
        $cashier->assignRole('Kasir');

        $ownShift = $this->createShift($cashier, $warehouse);
        $this->createShift($otherCashier, $warehouse);

        $visibleIds = app(CashierShiftService::class)
            ->visibleToUser(CashierShift::query(), $cashier)
            ->pluck('id')
            ->all();

        $this->assertSame([$ownShift->id], $visibleIds);
    }

    private function createTransaction(User $cashier, Warehouse $warehouse, string $invoice): Transaction
    {
        return Transaction::create([
            'cashier_id' => $cashier->id,
            'warehouse_id' => $warehouse->id,
            'invoice' => $invoice,
            'cash' => 10000,
            'change' => 0,
            'discount' => 0,
            'grand_total' => 10000,
        ]);
    }

    private function createShift(User $cashier, Warehouse $warehouse): CashierShift
    {
        return CashierShift::create([
            'user_id' => $cashier->id,
            'opened_by' => $cashier->id,
            'warehouse_id' => $warehouse->id,
            'opened_at' => now(),
            'opening_cash' => 0,
            'expected_cash' => 0,
            'status' => CashierShift::STATUS_OPEN,
        ]);
    }
}
