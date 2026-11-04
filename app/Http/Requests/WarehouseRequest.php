<?php

namespace App\Http\Requests;

use App\Models\Warehouse;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class WarehouseRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     * Enforced server-side: kasir/cashier cannot edit warehouse settings.
     */
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user) {
            return false;
        }

        // Strictly disallow cashier role from modifying warehouse/tenant settings
        $hasCashierRole = $user->getRoleNames()
            ->map(fn (string $role) => strtolower($role))
            ->contains(fn (string $role) => in_array($role, ['cashier', 'kasir'], true));

        if ($hasCashierRole) {
            return false;
        }

        return $this->isMethod('post')
            ? $user->can('warehouses-create')
            : $user->can('warehouses-update');
    }

    /**
     * Prepare inputs before validation.
     */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'is_active' => $this->boolean('is_active'),
            'kitchen_receipt_enabled' => $this->boolean('kitchen_receipt_enabled'),
            'receipt_paper_size' => $this->input('receipt_paper_size', '58mm'),
            'receipt_font_size' => (float) $this->input('receipt_font_size', 5.5),
            'allowed_discount_types' => $this->input('allowed_discount_types', 'both'),
            'sort_order' => (int) $this->input('sort_order', 0),
        ]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array|string>
     */
    public function rules(): array
    {
        $warehouse = $this->route('warehouse');
        $warehouseId = $warehouse instanceof Warehouse ? $warehouse->id : $warehouse;

        return [
            'code' => [
                'required',
                'string',
                'max:20',
                Rule::unique('warehouses', 'code')->ignore($warehouseId),
            ],
            'name' => ['required', 'string', 'max:100'],
            'type' => ['required', Rule::in(['main', 'branch', 'warehouse'])],
            'address' => ['nullable', 'string', 'max:500'],
            'phone' => ['nullable', 'string', 'max:20'],
            'is_active' => ['boolean'],
            'sort_order' => ['integer', 'min:0'],
            'receipt_paper_size' => ['required', Rule::in(['58mm', '80mm'])],
            'receipt_font_size' => ['required', 'numeric', 'min:4.5', 'max:10'],
            'kitchen_receipt_enabled' => ['boolean'],
            'allowed_discount_types' => ['nullable', Rule::in(['both', 'rupiah', 'percent'])],
        ];
    }

    /**
     * Custom attribute names for validation errors.
     */
    public function attributes(): array
    {
        return [
            'code' => 'kode gudang',
            'name' => 'nama gudang',
            'type' => 'tipe gudang',
            'address' => 'alamat',
            'phone' => 'telepon',
            'receipt_paper_size' => 'ukuran kertas struk',
            'receipt_font_size' => 'ukuran font struk',
            'kitchen_receipt_enabled' => 'struk dapur',
            'allowed_discount_types' => 'tipe diskon yang diizinkan',
        ];
    }
}
