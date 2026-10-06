<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UserRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'all_warehouse_access' => $this->has('all_warehouse_access')
                ? $this->boolean('all_warehouse_access')
                : true,
            'warehouse_ids' => $this->input('warehouse_ids', []),
        ]);
    }

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array|string>
     */
    public function rules(): array
    {
        $userId = $this->route('user')?->id ?? null;
        $isCreate = $this->isMethod('post');

        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($userId)],
            'email_verified' => ['required', 'boolean'],
            'is_sandbox' => ['required', 'boolean'],
            'password' => [$isCreate ? 'required' : 'nullable', 'string', 'min:8', 'confirmed'],
            'avatar' => ['nullable', 'image', 'max:2048'],
            'warehouse_id' => [
                'nullable',
                'integer',
                Rule::exists('warehouses', 'id')->where('is_active', true),
            ],
            'all_warehouse_access' => ['required', 'boolean'],
            'warehouse_ids' => [
                Rule::requiredIf(fn () => ! $this->boolean('all_warehouse_access')),
                'array',
                Rule::when(! $this->boolean('all_warehouse_access'), ['min:1']),
            ],
            'warehouse_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('warehouses', 'id')->where('is_active', true),
            ],
            'selectedRoles' => ['required', 'array', 'min:1'],
            'selectedRoles.*' => ['string'],
        ];
    }
}
