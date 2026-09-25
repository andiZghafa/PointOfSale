<?php

namespace Tests\Feature\Inventory;

use App\Models\CashierShift;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class ProductOutletMappingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Warehouse $jamu;

    private Warehouse $cokelat;

    private Product $jamuProduct;

    private Product $cokelatProduct;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['products-create', 'products-edit', 'transactions-access', 'cashier-shifts-access', 'cashier-shifts-open'] as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }

        $this->admin = User::factory()->create(['email_verified_at' => now()]);
        $this->admin->givePermissionTo(['products-create', 'products-edit', 'transactions-access']);

        $this->jamu = Warehouse::create([
            'code' => 'JAMU',
            'name' => 'Cafe Jamu',
            'type' => 'branch',
            'is_active' => true,
            'sort_order' => 1,
        ]);
        $this->cokelat = Warehouse::create([
            'code' => 'COKELAT',
            'name' => 'Cafe Cokelat',
            'type' => 'branch',
            'is_active' => true,
            'sort_order' => 2,
        ]);

        $category = Category::create([
            'name' => 'Minuman',
            'description' => 'Minuman',
            'image' => 'category.png',
        ]);

        $this->jamuProduct = $this->createProduct($category, 'Jamu Kunyit', 'JAMU-001');
        $this->cokelatProduct = $this->createProduct($category, 'Chocolate Latte', 'CHOC-001');

        $this->jamu->products()->attach([
            $this->jamuProduct->id => ['stock' => 10, 'is_sellable' => true],
            $this->cokelatProduct->id => ['stock' => 15, 'is_sellable' => false],
        ]);
        $this->cokelat->products()->attach([
            $this->jamuProduct->id => ['stock' => 12, 'is_sellable' => false],
            $this->cokelatProduct->id => ['stock' => 20, 'is_sellable' => true],
        ]);
    }

    public function test_admin_can_open_product_mapping_page(): void
    {
        $this->actingAs($this->admin)
            ->get(route('product-outlets.index', ['warehouse_id' => $this->jamu->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ProductOutlets/Index')
                ->where('selectedWarehouseId', $this->jamu->id)
                ->has('products', 2));
    }

    public function test_unlimited_product_can_be_created_without_an_image_or_stock_value(): void
    {
        $category = Category::firstOrFail();

        $this->actingAs($this->admin)
            ->post(route('products.store'), [
                'barcode' => 'UNLIMITED-001',
                'sku' => 'UNLIMITED-001',
                'title' => 'Menu Unlimited',
                'description' => 'Menu tanpa batas stok',
                'category_id' => $category->id,
                'buy_price' => 5000,
                'sell_price' => 10000,
                'unlimited_stock' => true,
            ])
            ->assertRedirect(route('products.index'));

        $product = Product::where('sku', 'UNLIMITED-001')->firstOrFail();

        $this->assertSame('', $product->getRawOriginal('image'));
        $this->assertSame(0, $product->stock);
        $this->assertTrue($product->unlimited_stock);
        $this->assertDatabaseHas('product_warehouse', [
            'product_id' => $product->id,
            'warehouse_id' => $this->jamu->id,
            'is_sellable' => true,
        ]);
    }

    public function test_product_can_be_mapped_to_selected_outlets_when_created(): void
    {
        $category = Category::firstOrFail();

        $this->actingAs($this->admin)
            ->post(route('products.store'), [
                'barcode' => 'DIRECT-MAPPING-001',
                'sku' => 'DIRECT-MAPPING-001',
                'title' => 'Produk Mapping Langsung',
                'description' => 'Produk untuk Cafe Cokelat',
                'category_id' => $category->id,
                'buy_price' => 5000,
                'sell_price' => 10000,
                'stock' => 8,
                'outlet_ids' => [$this->cokelat->id],
            ])
            ->assertRedirect(route('products.index'));

        $product = Product::where('sku', 'DIRECT-MAPPING-001')->firstOrFail();

        $this->assertDatabaseHas('product_warehouse', [
            'product_id' => $product->id,
            'warehouse_id' => $this->jamu->id,
            'stock' => 8,
            'is_sellable' => false,
        ]);
        $this->assertDatabaseHas('product_warehouse', [
            'product_id' => $product->id,
            'warehouse_id' => $this->cokelat->id,
            'stock' => 0,
            'is_sellable' => true,
        ]);
    }

    public function test_product_edit_page_contains_current_outlet_mapping(): void
    {
        $this->actingAs($this->admin)
            ->get(route('products.edit', $this->jamuProduct))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Products/Edit')
                ->has('warehouses', 2)
                ->where('selectedOutletIds', [$this->jamu->id]));
    }

    public function test_product_outlet_mapping_can_be_changed_from_edit_form_without_changing_stock(): void
    {
        $this->actingAs($this->admin)
            ->put(route('products.update', $this->jamuProduct), [
                'barcode' => $this->jamuProduct->barcode,
                'sku' => $this->jamuProduct->sku,
                'title' => $this->jamuProduct->title,
                'description' => $this->jamuProduct->description,
                'category_id' => $this->jamuProduct->category_id,
                'buy_price' => $this->jamuProduct->buy_price,
                'sell_price' => $this->jamuProduct->sell_price,
                'outlet_ids' => [$this->cokelat->id],
            ])
            ->assertRedirect(route('products.index'));

        $this->assertDatabaseHas('product_warehouse', [
            'product_id' => $this->jamuProduct->id,
            'warehouse_id' => $this->jamu->id,
            'stock' => 10,
            'is_sellable' => false,
        ]);
        $this->assertDatabaseHas('product_warehouse', [
            'product_id' => $this->jamuProduct->id,
            'warehouse_id' => $this->cokelat->id,
            'stock' => 12,
            'is_sellable' => true,
        ]);
    }

    public function test_mapping_update_changes_sellable_status_without_changing_stock(): void
    {
        $this->actingAs($this->admin)
            ->put(route('product-outlets.update'), [
                'warehouse_id' => $this->jamu->id,
                'product_ids' => [$this->cokelatProduct->id],
            ])
            ->assertSessionHas('success');

        $this->assertDatabaseHas('product_warehouse', [
            'warehouse_id' => $this->jamu->id,
            'product_id' => $this->jamuProduct->id,
            'stock' => 10,
            'is_sellable' => false,
        ]);
        $this->assertDatabaseHas('product_warehouse', [
            'warehouse_id' => $this->jamu->id,
            'product_id' => $this->cokelatProduct->id,
            'stock' => 15,
            'is_sellable' => true,
        ]);
    }

    public function test_pos_only_receives_sellable_products_for_active_shift_outlet(): void
    {
        CashierShift::create([
            'user_id' => $this->admin->id,
            'warehouse_id' => $this->jamu->id,
            'opened_by' => $this->admin->id,
            'opened_at' => now(),
            'opening_cash' => 0,
            'expected_cash' => 0,
            'status' => CashierShift::STATUS_OPEN,
        ]);

        $this->actingAs($this->admin)
            ->get(route('transactions.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Index')
                ->has('products', 1)
                ->where('products.0.title', 'Jamu Kunyit'));
    }

    public function test_assigned_cashier_only_sees_its_outlet_products_before_opening_shift(): void
    {
        $cashier = User::factory()->create([
            'email_verified_at' => now(),
            'warehouse_id' => $this->jamu->id,
        ]);
        $cashier->givePermissionTo('transactions-access');

        $this->actingAs($cashier)
            ->get(route('transactions.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Index')
                ->has('products', 1)
                ->where('products.0.title', 'Jamu Kunyit'));
    }

    public function test_unassigned_cashier_cannot_see_the_global_product_catalog(): void
    {
        $cashier = User::factory()->create(['email_verified_at' => now()]);
        $cashier->givePermissionTo('transactions-access');

        $this->actingAs($cashier)
            ->get(route('transactions.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Index')
                ->has('products', 0));
    }

    public function test_non_sellable_product_cannot_be_forced_into_cart(): void
    {
        CashierShift::create([
            'user_id' => $this->admin->id,
            'warehouse_id' => $this->jamu->id,
            'opened_by' => $this->admin->id,
            'opened_at' => now(),
            'opening_cash' => 0,
            'expected_cash' => 0,
            'status' => CashierShift::STATUS_OPEN,
        ]);

        $this->actingAs($this->admin)
            ->post(route('transactions.addToCart'), [
                'product_id' => $this->cokelatProduct->id,
                'qty' => 1,
            ])
            ->assertSessionHas('error', 'Produk tidak tersedia pada outlet ini.');

        $this->assertDatabaseMissing('carts', [
            'cashier_id' => $this->admin->id,
            'product_id' => $this->cokelatProduct->id,
        ]);
    }

    public function test_assigned_cashier_is_locked_to_its_outlet(): void
    {
        $cashier = User::factory()->create([
            'email_verified_at' => now(),
            'warehouse_id' => $this->jamu->id,
        ]);
        $cashier->givePermissionTo(['cashier-shifts-access', 'cashier-shifts-open']);

        $this->actingAs($cashier)
            ->from(route('cashier-shifts.index'))
            ->post(route('cashier-shifts.store'), [
                'opening_cash' => 100000,
                'warehouse_id' => $this->cokelat->id,
            ])
            ->assertSessionHasErrors('warehouse_id');

        $this->actingAs($cashier)
            ->post(route('cashier-shifts.store'), [
                'opening_cash' => 100000,
            ]);

        $this->assertDatabaseHas('cashier_shifts', [
            'user_id' => $cashier->id,
            'warehouse_id' => $this->jamu->id,
            'status' => CashierShift::STATUS_OPEN,
        ]);
    }

    private function createProduct(Category $category, string $title, string $code): Product
    {
        return Product::create([
            'category_id' => $category->id,
            'image' => 'product.png',
            'barcode' => $code,
            'sku' => $code,
            'title' => $title,
            'description' => $title,
            'buy_price' => 5000,
            'sell_price' => 10000,
            'stock' => 100,
            'tax_rate' => 0,
        ]);
    }
}
