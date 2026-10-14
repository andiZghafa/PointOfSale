<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateReceiptSettingRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $user = $this->user();

        if (! $user) {
            return false;
        }

        $hasCashierRole = $user->getRoleNames()
            ->map(fn (string $role) => strtolower($role))
            ->contains(fn (string $role) => in_array($role, ['cashier', 'kasir'], true));

        return $hasCashierRole && ! $user->isSuperAdmin();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'receipt_paper_size' => ['required', 'string', 'in:58mm,80mm'],
            'kitchen_receipt_enabled' => ['required', 'boolean'],
            'allowed_discount_types' => ['nullable', 'string', 'in:both,rupiah,percent'],
        ];
    }

    /**
     * Custom attribute names for validation errors.
     */
    public function attributes(): array
    {
        return [
            'receipt_paper_size' => 'ukuran kertas struk',
            'kitchen_receipt_enabled' => 'struk dapur',
            'allowed_discount_types' => 'tipe diskon yang diizinkan',
        ];
    }
}
