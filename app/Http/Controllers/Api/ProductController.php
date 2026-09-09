<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProductResource;
use App\Http\Traits\ApiResponder;
use App\Models\Product;
use App\Models\Warehouse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    use ApiResponder;

    /**
     * GET /api/v1/products
     * List products with optional search, category filter, pagination (per_page).
     */
    public function index(Request $request): JsonResponse
    {
        $products = Product::query()
            ->with('category')
            ->when($request->string('search')->toString(), function ($q, $search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('title', 'like', "%{$search}%")
                        ->orWhere('barcode', 'like', "%{$search}%")
                        ->orWhere('sku', 'like', "%{$search}%");
                });
            })
            ->when($request->integer('category_id'), function ($q, $categoryId) {
                $q->where('category_id', $categoryId);
            })
            ->latest()
            ->paginate($this->perPage());

        return $this->paginated($products, ProductResource::collection($products));
    }

    /**
     * POST /api/v1/products
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'barcode' => ['required', 'string', 'max:255', Rule::unique('products', 'barcode')],
            'sku' => ['nullable', 'string', 'max:255', Rule::unique('products', 'sku')],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'buy_price' => ['required', 'numeric', 'min:0'],
            'sell_price' => ['required', 'numeric', 'min:0'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'unlimited_stock' => ['nullable', 'boolean'],
            'min_stock' => ['nullable', 'integer', 'min:0'],
            'max_stock' => ['nullable', 'integer', 'min:0'],
            'tax_type' => ['nullable', 'in:exclusive,inclusive'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'image' => ['nullable', 'string', 'max:255'],
            'is_composite' => ['nullable', 'boolean'],
            'warehouse_id' => [
                'nullable',
                'integer',
                Rule::exists('warehouses', 'id')->where('is_active', true),
            ],
        ]);

        $product = Product::create([
            ...collect($validated)->except('warehouse_id')->all(),
            'image' => $validated['image'] ?? '',
            'description' => $validated['description'] ?? '',
            'stock' => $validated['stock'] ?? 0,
            'unlimited_stock' => $validated['unlimited_stock'] ?? false,
            'min_stock' => $validated['min_stock'] ?? 0,
            'max_stock' => $validated['max_stock'] ?? 0,
            'tax_type' => $validated['tax_type'] ?? 'exclusive',
            'tax_rate' => $validated['tax_rate'] ?? 0,
            'is_composite' => $validated['is_composite'] ?? false,
        ]);

        $warehouses = Warehouse::active()->orderBy('sort_order')->orderBy('code')->get();
        $targetWarehouseId = $validated['warehouse_id']
            ?? $warehouses->firstWhere('type', 'main')?->id
            ?? $warehouses->first()?->id;

        if ($warehouses->isNotEmpty()) {
            $product->warehouses()->attach($warehouses->mapWithKeys(fn (Warehouse $warehouse) => [
                $warehouse->id => [
                    'stock' => $warehouse->id === $targetWarehouseId ? (int) ($validated['stock'] ?? 0) : 0,
                    'is_sellable' => $warehouse->id === $targetWarehouseId,
                ],
            ])->all());
        }

        return $this->created(new ProductResource($product->load('category')), 'Produk berhasil dibuat');
    }

    /**
     * GET /api/v1/products/{product}
     */
    public function show(Request $request, Product $product): JsonResponse
    {
        $product->load('category', 'warehouses');

        return $this->ok(new ProductResource($product));
    }

    /**
     * PUT/PATCH /api/v1/products/{product}
     */
    public function update(Request $request, Product $product): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'barcode' => ['sometimes', 'string', 'max:255', Rule::unique('products', 'barcode')->ignore($product->id)],
            'sku' => ['nullable', 'string', 'max:255', Rule::unique('products', 'sku')->ignore($product->id)],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'buy_price' => ['sometimes', 'numeric', 'min:0'],
            'sell_price' => ['sometimes', 'numeric', 'min:0'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'unlimited_stock' => ['nullable', 'boolean'],
            'min_stock' => ['nullable', 'integer', 'min:0'],
            'max_stock' => ['nullable', 'integer', 'min:0'],
            'tax_type' => ['nullable', 'in:exclusive,inclusive'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'image' => ['nullable', 'string', 'max:255'],
            'is_composite' => ['nullable', 'boolean'],
        ]);

        $product->update($validated);

        return $this->ok(new ProductResource($product->load('category')), 'Produk berhasil diperbarui');
    }

    /**
     * DELETE /api/v1/products/{product}
     */
    public function destroy(Request $request, Product $product): JsonResponse
    {
        $product->delete();

        return $this->noContent();
    }
}
