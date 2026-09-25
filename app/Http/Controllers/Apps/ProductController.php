<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\Warehouse;
use App\Services\AuditLogService;
use App\Services\StockMutationService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ProductController extends Controller
{
    public function __construct(
        private readonly StockMutationService $stockMutationService,
        private readonly AuditLogService $auditLogService
    ) {}

    /**
     * Display a listing of the resource.
     *
     * @return Response
     */
    public function index(Request $request)
    {
        $products = Product::when($request->search, function ($products, $search) {
            $products = $products->where('title', 'like', '%'.$search.'%');
        })->with('category')->latest()->paginate($this->perPage())->withQueryString();

        $warehouses = Warehouse::active()->orderBy('code')->get(['id', 'code', 'name']);

        return Inertia::render('Dashboard/Products/Index', [
            'products' => $products,
            'warehouses' => $warehouses,
        ]);
    }

    /**
     * Show the form for creating a new resource.
     *
     * @return Response
     */
    public function create()
    {
        // get categories
        $categories = Category::all();
        $warehouses = Warehouse::active()->orderBy('sort_order')->orderBy('code')->get(['id', 'code', 'name', 'type']);
        $defaultWarehouseId = $warehouses->firstWhere('type', 'main')?->id
            ?? $warehouses->first()?->id;

        // return inertia
        return Inertia::render('Dashboard/Products/Create', [
            'categories' => $categories,
            'warehouses' => $warehouses,
            'defaultOutletIds' => $defaultWarehouseId ? [$defaultWarehouseId] : [],
        ]);
    }

    /**
     * Store a newly created resource in storage.
     *
     * @return Response
     */
    public function store(Request $request)
    {
        /**
         * validate
         */
        $request->validate([
            'image' => 'nullable|image|max:2048',
            'barcode' => 'required|unique:products,barcode',
            'sku' => 'required|unique:products,sku',
            'title' => 'required',
            'description' => 'required',
            'category_id' => 'required',
            'buy_price' => 'required',
            'sell_price' => 'required',
            'stock' => 'nullable|required_unless:unlimited_stock,true|integer|min:0',
            'unlimited_stock' => 'nullable|boolean',
            'min_stock' => 'nullable|integer|min:0',
            'max_stock' => 'nullable|integer|min:0',
            'outlet_ids' => ['sometimes', 'array'],
            'outlet_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('warehouses', 'id')->where('is_active', true),
            ],
        ]);

        $imageName = '';
        if ($request->hasFile('image')) {
            $image = $request->file('image');
            $imageName = $image->hashName();
            $image->storeAs('public/products', $imageName);
        }

        // create product
        $product = Product::create([
            'image' => $imageName,
            'barcode' => $request->barcode,
            'sku' => $request->sku,
            'title' => $request->title,
            'description' => $request->description,
            'category_id' => $request->category_id,
            'buy_price' => $request->buy_price,
            'sell_price' => $request->sell_price,
            'stock' => (int) ($request->stock ?: 0),
            'unlimited_stock' => $request->boolean('unlimited_stock'),
            'min_stock' => $request->min_stock ?? 0,
            'max_stock' => $request->max_stock ?? 0,
        ]);

        $warehouses = Warehouse::active()->orderBy('sort_order')->orderBy('code')->get();
        $mainWarehouseId = $warehouses->firstWhere('type', 'main')?->id
            ?? $warehouses->first()?->id;
        $selectedOutletIds = $request->has('outlet_ids')
            ? collect($request->input('outlet_ids', []))->map(fn ($id) => (int) $id)
            : collect([$mainWarehouseId])->filter();
        $product->warehouses()->attach($warehouses->mapWithKeys(fn (Warehouse $warehouse) => [
            $warehouse->id => [
                'stock' => $warehouse->id === $mainWarehouseId ? (int) ($request->stock ?: 0) : 0,
                'is_sellable' => $selectedOutletIds->contains($warehouse->id),
            ],
        ])->all());

        $this->stockMutationService->recordInitialStock($product, $request->user()?->id);
        $this->auditLogService->log(
            event: 'product.created',
            module: 'products',
            auditable: $product,
            description: 'Produk baru dibuat.',
            after: $this->productAuditPayload($product->fresh())
        );

        // redirect
        return to_route('products.index');
    }

    /**
     * Show the form for editing the specified resource.
     *
     * @param  int  $id
     * @return Response
     */
    public function edit(Product $product)
    {
        // get categories
        $categories = Category::all();
        $warehouses = Warehouse::active()->orderBy('sort_order')->orderBy('code')->get(['id', 'code', 'name', 'type']);
        $selectedOutletIds = $product->warehouses()
            ->wherePivot('is_sellable', true)
            ->pluck('warehouses.id')
            ->map(fn ($id) => (int) $id)
            ->values();

        return Inertia::render('Dashboard/Products/Edit', [
            'product' => $product,
            'categories' => $categories,
            'warehouses' => $warehouses,
            'selectedOutletIds' => $selectedOutletIds,
        ]);
    }

    /**
     * Update the specified resource in storage.
     *
     * @param  int  $id
     * @return Response
     */
    public function update(Request $request, Product $product)
    {
        $before = $this->productAuditPayload($product);

        /**
         * validate
         */
        $request->validate([
            'barcode' => 'required|unique:products,barcode,'.$product->id,
            'sku' => 'required|unique:products,sku,'.$product->id,
            'title' => 'required',
            'description' => 'required',
            'category_id' => 'required',
            'buy_price' => 'required',
            'sell_price' => 'required',
            'min_stock' => 'nullable|integer|min:0',
            'max_stock' => 'nullable|integer|min:0',
            'unlimited_stock' => 'nullable|boolean',
            'outlet_ids' => ['sometimes', 'array'],
            'outlet_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('warehouses', 'id')->where('is_active', true),
            ],
        ]);

        // check image update
        if ($request->file('image')) {

            // remove old image
            Storage::disk('local')->delete('public/products/'.basename($product->image));

            // upload new image
            $image = $request->file('image');
            $image->storeAs('public/products', $image->hashName());

            // update product with new image
            $product->update([
                'image' => $image->hashName(),
                'barcode' => $request->barcode,
                'sku' => $request->sku,
                'title' => $request->title,
                'description' => $request->description,
                'category_id' => $request->category_id,
                'buy_price' => $request->buy_price,
                'sell_price' => $request->sell_price,
                'unlimited_stock' => $request->boolean('unlimited_stock'),
            ]);

            if ($request->has('outlet_ids')) {
                $this->syncProductOutlets($product, $request->input('outlet_ids', []));
            }

            $this->logProductUpdate($product, $before);

            return to_route('products.index');
        }

        // update product without image
        $product->update([
            'barcode' => $request->barcode,
            'sku' => $request->sku,
            'title' => $request->title,
            'description' => $request->description,
            'category_id' => $request->category_id,
            'buy_price' => $request->buy_price,
            'sell_price' => $request->sell_price,
            'unlimited_stock' => $request->boolean('unlimited_stock'),
        ]);

        if ($request->has('outlet_ids')) {
            $this->syncProductOutlets($product, $request->input('outlet_ids', []));
        }

        $this->logProductUpdate($product, $before);

        // redirect
        return to_route('products.index');
    }

    /**
     * Remove the specified resource from storage.
     *
     * @param  int  $id
     * @return Response
     */
    public function destroy($id)
    {
        // find by ID
        $product = Product::findOrFail($id);
        $before = $this->productAuditPayload($product);

        // remove image
        Storage::disk('local')->delete('public/products/'.basename($product->image));

        // delete
        $product->delete();

        $this->auditLogService->log(
            event: 'product.deleted',
            module: 'products',
            auditable: $product,
            description: 'Produk dihapus.',
            before: $before
        );

        // redirect
        return back();
    }

    private function logProductUpdate(Product $product, array $before): void
    {
        $after = $this->productAuditPayload($product->fresh());

        $this->auditLogService->log(
            event: 'product.updated',
            module: 'products',
            auditable: $product,
            description: 'Data produk diperbarui.',
            before: $before,
            after: $after
        );

        if (
            (int) $before['buy_price'] !== (int) $after['buy_price']
            || (int) $before['sell_price'] !== (int) $after['sell_price']
        ) {
            $this->auditLogService->log(
                event: 'product.price_updated',
                module: 'products',
                auditable: $product,
                description: 'Harga produk diperbarui.',
                before: [
                    'buy_price' => $before['buy_price'],
                    'sell_price' => $before['sell_price'],
                ],
                after: [
                    'buy_price' => $after['buy_price'],
                    'sell_price' => $after['sell_price'],
                ]
            );
        }
    }

    private function productAuditPayload(Product $product): array
    {
        return [
            ...$this->auditLogService->only($product->toArray(), [
                'title',
                'barcode',
                'sku',
                'buy_price',
                'sell_price',
                'stock',
                'unlimited_stock',
                'category_id',
            ]),
            'outlet_ids' => $product->warehouses()
                ->wherePivot('is_sellable', true)
                ->orderBy('warehouses.id')
                ->pluck('warehouses.id')
                ->map(fn ($id) => (int) $id)
                ->all(),
        ];
    }

    private function syncProductOutlets(Product $product, array $outletIds): void
    {
        $selectedOutletIds = collect($outletIds)->map(fn ($id) => (int) $id)->unique()->values();
        $activeWarehouseIds = Warehouse::active()->pluck('id');
        $now = now();

        DB::transaction(function () use ($product, $selectedOutletIds, $activeWarehouseIds, $now): void {
            DB::table('product_warehouse')->insertOrIgnore(
                $activeWarehouseIds->map(fn ($warehouseId) => [
                    'product_id' => $product->id,
                    'warehouse_id' => $warehouseId,
                    'stock' => 0,
                    'is_sellable' => false,
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->all()
            );

            DB::table('product_warehouse')
                ->where('product_id', $product->id)
                ->whereIn('warehouse_id', $activeWarehouseIds)
                ->update(['is_sellable' => false, 'updated_at' => $now]);

            if ($selectedOutletIds->isNotEmpty()) {
                DB::table('product_warehouse')
                    ->where('product_id', $product->id)
                    ->whereIn('warehouse_id', $selectedOutletIds)
                    ->update(['is_sellable' => true, 'updated_at' => $now]);
            }
        });
    }
}
