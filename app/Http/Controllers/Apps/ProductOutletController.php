<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Services\TenantAccessService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ProductOutletController extends Controller
{
    public function __construct(
        private readonly TenantAccessService $tenantAccessService
    ) {}

    public function index(Request $request): Response
    {
        $warehouses = $this->tenantAccessService->visibleWarehouses($request->user());

        $selectedWarehouseId = $request->integer('warehouse_id') ?: $warehouses->first()?->id;

        if ($selectedWarehouseId && ! $warehouses->contains('id', $selectedWarehouseId)) {
            abort(404);
        }

        $products = Product::query()
            ->with([
                'category:id,name',
                'warehouses' => fn ($query) => $query->where('warehouses.id', $selectedWarehouseId),
            ])
            ->orderBy('title')
            ->get(['id', 'barcode', 'sku', 'title', 'category_id', 'unlimited_stock'])
            ->map(fn (Product $product) => [
                'id' => $product->id,
                'barcode' => $product->barcode,
                'sku' => $product->sku,
                'title' => $product->title,
                'category' => $product->category?->name,
                'is_sellable' => (bool) ($product->warehouses->first()?->pivot?->is_sellable ?? false),
                'stock' => (int) ($product->warehouses->first()?->pivot?->stock ?? 0),
                'unlimited_stock' => (bool) $product->unlimited_stock,
            ]);

        return Inertia::render('Dashboard/ProductOutlets/Index', [
            'warehouses' => $warehouses,
            'selectedWarehouseId' => $selectedWarehouseId,
            'products' => $products,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'product_ids' => ['present', 'array'],
            'product_ids.*' => ['integer', 'distinct', 'exists:products,id'],
        ]);

        $warehouseId = (int) $validated['warehouse_id'];
        $accessibleWarehouseIds = $this->tenantAccessService->warehouseIds($request->user());

        abort_if($accessibleWarehouseIds !== null && ! in_array($warehouseId, $accessibleWarehouseIds, true), 403);

        $productIds = collect($validated['product_ids'])->map(fn ($id) => (int) $id)->unique()->values();
        $now = now();

        DB::transaction(function () use ($warehouseId, $productIds, $now): void {
            $missingRows = Product::query()->pluck('id')->map(fn ($productId) => [
                'product_id' => $productId,
                'warehouse_id' => $warehouseId,
                'stock' => 0,
                'is_sellable' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all();

            DB::table('product_warehouse')->insertOrIgnore($missingRows);

            DB::table('product_warehouse')
                ->where('warehouse_id', $warehouseId)
                ->update(['is_sellable' => false, 'updated_at' => $now]);

            if ($productIds->isNotEmpty()) {
                DB::table('product_warehouse')
                    ->where('warehouse_id', $warehouseId)
                    ->whereIn('product_id', $productIds)
                    ->update(['is_sellable' => true, 'updated_at' => $now]);
            }
        });

        return back()->with('success', 'Mapping produk POS berhasil disimpan.');
    }
}
