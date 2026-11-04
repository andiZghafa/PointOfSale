<?php

namespace Tests\Feature\Transactions;

use App\Models\Cart;
use App\Models\CashierShift;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class TransactionFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::firstOrCreate([
            'name' => 'transactions-access',
            'guard_name' => 'web',
        ]);
        Permission::firstOrCreate([
            'name' => 'cashier-shifts-access',
            'guard_name' => 'web',
        ]);
        Permission::firstOrCreate([
            'name' => 'cashier-shifts-open',
            'guard_name' => 'web',
        ]);
        Permission::firstOrCreate([
            'name' => 'cashier-shifts-close',
            'guard_name' => 'web',
        ]);
    }

    public function test_cashier_can_complete_transaction_and_redirects_to_invoice(): void
    {
        $cashier = $this->createCashier();
        $shift = $this->openShiftFor($cashier);
        $customer = Customer::create([
            'name' => 'John Doe',
            'no_telp' => 62812345,
            'address' => 'Jl. Pengujian No. 1',
        ]);
        $product = $this->createProduct();

        $quantity = 2;
        $cart = Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => $quantity,
            'price' => $product->sell_price * $quantity,
        ]);

        $discount = 5000;
        $grandTotal = $cart->price - $discount;
        $cashPaid = 150000;

        $response = $this
            ->actingAs($cashier)
            ->post(route('transactions.store'), [
                'customer_id' => $customer->id,
                'discount' => $discount,
                'grand_total' => $grandTotal,
                'cash' => $cashPaid,
                'change' => $cashPaid - $grandTotal,
                'remarks' => 'Pesanan dibungkus',
            ]);

        $transaction = Transaction::with(['details', 'profits'])->latest('id')->first();

        $this->assertNotNull($transaction, 'Transaction record should exist after checkout.');
        $response->assertRedirect(route('transactions.print', $transaction->invoice));
        $this->assertStringStartsWith('TRX-', $transaction->invoice);
        $this->assertSame($cashier->id, $transaction->cashier_id);
        $this->assertSame($shift->id, $transaction->cashier_shift_id);
        $this->assertSame($customer->id, $transaction->customer_id);
        $this->assertSame($grandTotal, (int) $transaction->grand_total);
        $this->assertSame($discount, (int) $transaction->discount);
        $this->assertSame($cashPaid, (int) $transaction->cash);
        $this->assertSame($cashPaid - $grandTotal, (int) $transaction->change);
        $this->assertSame('cash', $transaction->payment_method);
        $this->assertSame('paid', $transaction->payment_status);
        $this->assertSame('Pesanan dibungkus', $transaction->remarks);
        $this->assertNull($transaction->payment_url);

        $this->assertSame(1, $transaction->details->count());
        $detail = $transaction->details->first();
        $this->assertSame($product->id, $detail->product_id);
        $this->assertSame($quantity, (int) $detail->qty);
        $this->assertSame($quantity, (int) $detail->kitchen_print_qty);
        $this->assertSame($cart->price, (int) $detail->price);

        $this->assertSame(1, $transaction->profits->count());
        $profit = $transaction->profits->first();
        $expectedProfit = (($product->sell_price * $quantity) - $discount)
            - ($product->buy_price * $quantity);
        $this->assertSame($expectedProfit, (int) $profit->total);

        $this->assertDatabaseMissing('carts', ['id' => $cart->id]);
        $this->assertSame($product->stock - $quantity, $product->fresh()->stock);
    }

    public function test_cashier_can_add_product_with_lightweight_json_response(): void
    {
        $cashier = $this->createCashier();
        $this->openShiftFor($cashier);
        $product = $this->createProduct();

        $this
            ->actingAs($cashier)
            ->postJson(route('transactions.addToCart'), [
                'product_id' => $product->id,
                'qty' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('cart.product_id', $product->id)
            ->assertJsonPath('cart.product.id', $product->id)
            ->assertJsonPath('cart.qty', 1);

        $this->assertDatabaseHas('carts', [
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 1,
        ]);
    }

    public function test_sandbox_transaction_does_not_affect_operational_data_or_stock(): void
    {
        $cashier = $this->createCashier();
        $cashier->update(['is_sandbox' => true]);
        $shift = $this->openShiftFor($cashier);
        $shift->update(['is_sandbox' => true]);
        $product = $this->createProduct();
        $stockBefore = (int) $product->stock;

        Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 2,
            'price' => $product->sell_price * 2,
        ]);

        $response = $this
            ->actingAs($cashier)
            ->post(route('transactions.store'), [
                'discount' => 0,
                'cash' => $product->sell_price * 2,
                'payment_method' => 'cash',
            ]);

        $transaction = Transaction::withSandbox()->latest('id')->firstOrFail();

        $response->assertRedirect(route('transactions.print', $transaction->invoice));
        $this->assertTrue($transaction->is_sandbox);
        $this->assertSame(0, Transaction::count());
        $this->assertSame(1, Transaction::withSandbox()->count());
        $this->assertSame(0, $transaction->profits()->count());
        $this->assertSame($stockBefore, (int) $product->fresh()->stock);

        $this->actingAs($cashier)
            ->get(route('transactions.history'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('transactions.data', 1)
                ->where('transactions.data.0.is_sandbox', true));
    }

    public function test_cashier_can_open_one_time_auto_print_page_after_transaction(): void
    {
        $cashier = $this->createCashier();
        $shift = $this->openShiftFor($cashier);
        $customer = Customer::create([
            'name' => 'Jane Customer',
            'no_telp' => 62856789,
            'address' => 'Jl. Inertia No. 2',
        ]);
        $product = $this->createProduct();

        $transaction = Transaction::create([
            'cashier_id' => $cashier->id,
            'cashier_shift_id' => $shift->id,
            'customer_id' => $customer->id,
            'invoice' => 'TRX-'.Str::upper(Str::random(8)),
            'cash' => 200000,
            'change' => 50000,
            'discount' => 10000,
            'grand_total' => 150000,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);

        $transaction->details()->create([
            'product_id' => $product->id,
            'qty' => 3,
            'price' => $product->sell_price * 3,
        ]);

        $response = $this
            ->withSession(['transaction_auto_print_invoice' => $transaction->invoice])
            ->actingAs($cashier)
            ->get(route('transactions.print', $transaction->invoice));

        $response
            ->assertOk()
            ->assertInertia(
                fn (Assert $page) => $page
                    ->component('Dashboard/Transactions/Print')
                    ->where('autoPrint', true)
                    ->where('canReprint', false)
                    ->where('transaction.invoice', $transaction->invoice)
                    ->where('transaction.grand_total', $transaction->grand_total)
                    ->where('transaction.customer.name', $customer->name)
                    ->where('transaction.cashier.name', $cashier->name)
                    ->where('transaction.details.0.product.title', $product->title)
                    ->where('transaction.details.0.qty', 3)
            );

        $this->actingAs($cashier)
            ->get(route('transactions.print', $transaction->invoice))
            ->assertRedirect(route('transactions.index'))
            ->assertSessionHas('error', 'Cetak ulang struk hanya dapat dilakukan oleh admin.');
    }

    public function test_transaction_page_recovers_pending_auto_print_after_connection_interruption(): void
    {
        $cashier = $this->createCashier();
        $shift = $this->openShiftFor($cashier);
        $transaction = Transaction::create([
            'cashier_id' => $cashier->id,
            'cashier_shift_id' => $shift->id,
            'invoice' => 'TRX-RECOVER01',
            'cash' => 0,
            'change' => 0,
            'discount' => 0,
            'grand_total' => 50000,
            'payment_method' => 'qris',
            'payment_status' => 'paid',
        ]);

        $this
            ->withSession(['transaction_auto_print_invoice' => $transaction->invoice])
            ->actingAs($cashier)
            ->get(route('transactions.index'))
            ->assertRedirect(route('transactions.print', $transaction->invoice));

        $this
            ->actingAs($cashier)
            ->get(route('transactions.print', $transaction->invoice))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Transactions/Print')
                ->where('autoPrint', true)
                ->where('transaction.invoice', $transaction->invoice));
    }

    public function test_transaction_page_serializes_product_and_category_numeric_fields_as_integers(): void
    {
        $cashier = $this->createCashier();
        $shift = $this->openShiftFor($cashier);
        $product = $this->createProduct();

        $response = $this
            ->actingAs($cashier)
            ->get(route('transactions.index'));

        $response
            ->assertOk()
            ->assertInertia(function (Assert $page) use ($product, $shift) {
                $page->component('Dashboard/Transactions/Index');

                $products = $page->toArray()['props']['products'] ?? [];
                $categories = $page->toArray()['props']['categories'] ?? [];

                $serializedProduct = collect($products)->firstWhere('id', $product->id);
                $serializedCategory = collect($categories)->firstWhere('id', $product->category_id);

                $this->assertIsInt($serializedProduct['id']);
                $this->assertIsInt($serializedProduct['category_id']);
                $this->assertIsInt($serializedProduct['sell_price']);
                $this->assertIsInt($serializedProduct['stock']);
                $this->assertIsInt($serializedCategory['id']);
                $this->assertSame($shift->id, $page->toArray()['props']['activeCashierShift']['id']);
            });
    }

    public function test_held_bill_prints_automatically_and_keeps_session_label_when_resumed(): void
    {
        $cashier = $this->createCashier();
        $this->openShiftFor($cashier);
        $product = $this->createProduct();
        $cart = Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 2,
            'price' => $product->sell_price * 2,
        ]);

        $holdResponse = $this
            ->actingAs($cashier)
            ->post(route('transactions.hold'), [
                'label' => 'Meja Jamu 01',
            ]);

        $heldCart = $cart->fresh();
        $this->assertNotNull($heldCart->hold_id);
        $this->assertSame('Meja Jamu 01', $heldCart->hold_label);
        $holdResponse->assertRedirect(route('transactions.hold.print', $heldCart->hold_id));

        $this
            ->withSession(['hold_auto_print_id' => $heldCart->hold_id])
            ->actingAs($cashier)
            ->get(route('transactions.hold.print', $heldCart->hold_id))
            ->assertOk()
            ->assertInertia(
                fn (Assert $page) => $page
                    ->component('Dashboard/Transactions/HoldPrint')
                    ->where('autoPrint', true)
                    ->where('hold.label', 'Meja Jamu 01')
                    ->where('hold.items.0.product.title', $product->title)
                    ->where('hold.items.0.qty', 2)
            );

        $this->assertSame(2, $cart->fresh()->hold_printed_qty);

        $this
            ->actingAs($cashier)
            ->post(route('transactions.resume', $heldCart->hold_id))
            ->assertRedirect();

        $resumedCart = $cart->fresh();
        $this->assertNull($resumedCart->hold_id);
        $this->assertSame('Meja Jamu 01', $resumedCart->hold_label);

        $this
            ->actingAs($cashier)
            ->get(route('transactions.index'))
            ->assertInertia(
                fn (Assert $page) => $page
                    ->where('activeHoldSession.label', 'Meja Jamu 01')
            );

        $cart->update([
            'qty' => 3,
            'price' => $product->sell_price * 3,
        ]);
        $additionalProduct = $this->createProduct();
        $additionalProduct->update(['title' => 'Produk Tambahan']);
        $additionalCart = Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $additionalProduct->id,
            'qty' => 1,
            'price' => $additionalProduct->sell_price,
        ]);

        $secondHoldResponse = $this
            ->actingAs($cashier)
            ->postJson(route('transactions.hold'));
        $secondHeldCart = $cart->fresh();

        $secondHoldResponse
            ->assertOk()
            ->assertJsonPath('print_url', route('transactions.hold.print', $secondHeldCart->hold_id));
        $this->assertSame('Meja Jamu 01', $secondHeldCart->hold_label);

        $this
            ->actingAs($cashier)
            ->get(route('transactions.hold.print', $secondHeldCart->hold_id))
            ->assertOk()
            ->assertInertia(
                fn (Assert $page) => $page
                    ->where('hold.label', 'Meja Jamu 01')
                    ->where('hold.items.0.product.title', $product->title)
                    ->where('hold.items.0.qty', 1)
                    ->where('hold.items.1.product.title', 'Produk Tambahan')
                    ->where('hold.items.1.qty', 1)
            );

        $this->assertSame(3, $cart->fresh()->hold_printed_qty);
        $this->assertSame(1, $additionalCart->fresh()->hold_printed_qty);

        $this
            ->actingAs($cashier)
            ->post(route('transactions.resume', $secondHeldCart->hold_id))
            ->assertRedirect();

        $this
            ->actingAs($cashier)
            ->post(route('transactions.hold'))
            ->assertRedirect(route('transactions.index'))
            ->assertSessionMissing('hold_auto_print_id');

        $finalHoldId = $cart->fresh()->hold_id;
        $this
            ->actingAs($cashier)
            ->post(route('transactions.resume', $finalHoldId))
            ->assertRedirect();

        $this
            ->actingAs($cashier)
            ->post(route('transactions.store'), [
                'discount' => 0,
                'cash' => 500000,
                'payment_method' => 'cash',
            ])
            ->assertRedirect();

        $completedTransaction = Transaction::with('details')->latest('id')->first();
        $this->assertTrue(
            $completedTransaction->details->every(
                fn ($detail) => (int) $detail->kitchen_print_qty === 0
            )
        );
    }

    public function test_cashier_can_complete_edc_payment_without_customer_or_follow_up_action(): void
    {
        $cashier = $this->createCashier();
        $shift = $this->openShiftFor($cashier);
        $product = $this->createProduct();

        $cart = Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 1,
            'price' => $product->sell_price,
        ]);

        $response = $this
            ->actingAs($cashier)
            ->post(route('transactions.store'), [
                'discount' => 0,
                'grand_total' => $cart->price,
                'cash' => 0,
                'change' => 0,
                'payment_method' => 'edc',
            ]);

        $transaction = Transaction::latest('id')->first();

        $this->assertNotNull($transaction);
        $response->assertRedirect(route('transactions.print', $transaction->invoice));
        $this->assertSame($shift->id, $transaction->cashier_shift_id);
        $this->assertNull($transaction->customer_id);
        $this->assertSame('edc', $transaction->payment_method);
        $this->assertSame('paid', $transaction->payment_status);
        $this->assertSame(0, (int) $transaction->cash);
        $this->assertSame(0, (int) $transaction->change);
        $this->assertNull($transaction->payment_url);
        $this->assertNull($transaction->payment_reference);
    }

    public function test_cashier_can_complete_qris_payment_like_edc(): void
    {
        $cashier = $this->createCashier();
        $shift = $this->openShiftFor($cashier);
        $product = $this->createProduct();

        Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 1,
            'price' => $product->sell_price,
        ]);

        $response = $this
            ->actingAs($cashier)
            ->post(route('transactions.store'), [
                'discount' => 0,
                'cash' => 0,
                'change' => 0,
                'payment_method' => 'qris',
            ]);

        $transaction = Transaction::latest('id')->firstOrFail();

        $response->assertRedirect(route('transactions.print', $transaction->invoice));
        $this->assertSame($shift->id, $transaction->cashier_shift_id);
        $this->assertNull($transaction->customer_id);
        $this->assertSame('qris', $transaction->payment_method);
        $this->assertSame('paid', $transaction->payment_status);
        $this->assertSame(0, (int) $transaction->cash);
        $this->assertSame(0, (int) $transaction->change);
        $this->assertNull($transaction->payment_url);
        $this->assertNull($transaction->payment_reference);
    }

    public function test_repeated_checkout_request_returns_a_friendly_error_without_duplicate_transaction(): void
    {
        $cashier = $this->createCashier();
        $this->openShiftFor($cashier);
        $product = $this->createProduct();

        Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 1,
            'price' => $product->sell_price,
        ]);

        $payload = [
            'discount' => 0,
            'cash' => 0,
            'change' => 0,
            'payment_method' => 'qris',
        ];

        $this
            ->actingAs($cashier)
            ->post(route('transactions.store'), $payload)
            ->assertRedirect();

        $this->assertDatabaseCount('transactions', 1);

        $this
            ->from(route('transactions.index'))
            ->actingAs($cashier)
            ->post(route('transactions.store'), $payload)
            ->assertRedirect(route('transactions.index'))
            ->assertSessionHasErrors([
                'checkout' => 'Transaksi sudah diproses atau keranjang sudah kosong. Silakan cek riwayat transaksi.',
            ]);

        $this->assertDatabaseCount('transactions', 1);
    }

    protected function createCashier(): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo([
            'transactions-access',
            'cashier-shifts-access',
            'cashier-shifts-open',
            'cashier-shifts-close',
        ]);

        return $user;
    }

    public function test_cashier_cannot_store_transaction_without_active_shift(): void
    {
        $cashier = $this->createCashier();
        $customer = Customer::create([
            'name' => 'No Shift',
            'no_telp' => 62812345,
            'address' => 'Jl. Tanpa Shift',
        ]);
        $product = $this->createProduct();

        Cart::create([
            'cashier_id' => $cashier->id,
            'product_id' => $product->id,
            'qty' => 1,
            'price' => $product->sell_price,
        ]);

        $response = $this
            ->from(route('transactions.index'))
            ->actingAs($cashier)
            ->post(route('transactions.store'), [
                'customer_id' => $customer->id,
                'discount' => 0,
                'grand_total' => $product->sell_price,
                'cash' => $product->sell_price,
                'change' => 0,
            ]);

        $response->assertRedirect(route('transactions.index'));
        $response->assertSessionHas('error', 'Shift kasir belum dibuka.');
        $this->assertDatabaseCount('transactions', 0);
    }

    protected function openShiftFor(User $cashier)
    {
        return CashierShift::create([
            'user_id' => $cashier->id,
            'opened_by' => $cashier->id,
            'opened_at' => now(),
            'opening_cash' => 100000,
            'expected_cash' => 100000,
            'status' => 'open',
            'is_sandbox' => (bool) $cashier->is_sandbox,
        ]);
    }

    protected function createProduct(): Product
    {
        $category = Category::create([
            'name' => 'Sembako',
            'description' => 'Kategori pengujian',
            'image' => 'category.png',
        ]);

        return Product::create([
            'category_id' => $category->id,
            'image' => 'product.png',
            'barcode' => 'BRCD-'.Str::upper(Str::random(10)),
            'title' => 'Produk Uji',
            'description' => 'Deskripsi produk uji.',
            'buy_price' => 45000,
            'sell_price' => 60000,
            'stock' => 25,
            'tax_rate' => 0,
        ]);
    }
}
