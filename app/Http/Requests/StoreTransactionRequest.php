<?php

namespace App\Http\Requests;

use App\Models\Cart;
use App\Services\CashierShiftService;
use Illuminate\Foundation\Http\FormRequest;

class StoreTransactionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'payment_method' => ['nullable', 'string'],
            'payment_gateway' => ['nullable', 'string'],
            'cash' => ['nullable', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'string', 'in:rupiah,percent'],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'remarks' => ['nullable', 'string', 'max:50'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'customer_voucher_id' => ['nullable', 'integer', 'exists:customer_vouchers,id'],
            'redeem_points' => ['nullable', 'integer', 'min:0'],
            'customer_npwp' => ['nullable', 'string', 'max:30'],
        ];
    }

    /**
     * Configure the validator instance.
     */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $discountType = $this->input('discount_type', 'rupiah');
            $discountValue = (float) ($this->input('discount_value') ?? $this->input('discount', 0));

            if ($discountValue < 0) {
                $validator->errors()->add('discount_value', 'Nilai diskon tidak boleh negatif.');
            }

            if ($discountType === 'percent' && $discountValue > 100) {
                $validator->errors()->add('discount_value', 'Persentase diskon tidak boleh melebihi 100%.');
            }

            // Check if tenant restricts allowed discount types
            $user = $this->user();
            $shift = app(CashierShiftService::class)->getActiveShiftForUser($user->id);
            $warehouse = $shift?->warehouse ?? $user->warehouse;
            $allowedTypes = $warehouse?->allowed_discount_types ?? 'both';

            if ($allowedTypes !== 'both' && $discountValue > 0) {
                if ($allowedTypes !== $discountType) {
                    $validator->errors()->add(
                        'discount_type',
                        'Tenant hanya mengizinkan diskon bertipe '.($allowedTypes === 'percent' ? 'Persen (%)' : 'Rupiah (Rp)').'.'
                    );
                }
            }

            // For rupiah, check that it does not exceed the subtotal
            if ($discountType === 'rupiah' && $discountValue > 0) {
                $cartSubtotal = Cart::where('cashier_id', $user->id)
                    ->when($shift?->warehouse_id, fn ($q, $wId) => $q->where('warehouse_id', $wId))
                    ->active()
                    ->sum('price');

                if ($cartSubtotal > 0 && $discountValue > $cartSubtotal) {
                    $validator->errors()->add('discount_value', 'Nilai diskon rupiah tidak boleh melebihi subtotal belanja.');
                }
            }
        });
    }

    public function attributes(): array
    {
        return [
            'discount_type' => 'tipe diskon',
            'discount_value' => 'nilai diskon',
            'cash' => 'jumlah bayar',
            'remarks' => 'catatan / nomor referensi',
        ];
    }
}
