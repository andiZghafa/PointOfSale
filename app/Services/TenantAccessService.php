<?php

namespace App\Services;

use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class TenantAccessService
{
    public function isCashierOperator(User $user): bool
    {
        if ($user->isSuperAdmin()) {
            return false;
        }

        $hasCashierRole = $user->getRoleNames()
            ->map(fn (string $role) => strtolower($role))
            ->contains(fn (string $role) => in_array($role, ['cashier', 'kasir'], true));

        if ($hasCashierRole) {
            return true;
        }

        if ($user->can('cashier-shifts-force-close')) {
            return false;
        }

        return $user->can('cashier-shifts-open')
            || $user->can('cashier-shifts-close');
    }

    public function canManageOtherCashiers(User $user): bool
    {
        return $user->isSuperAdmin()
            || (! $this->isCashierOperator($user) && $user->can('cashier-shifts-force-close'));
    }

    /**
     * Null means the user can access every tenant.
     *
     * @return array<int>|null
     */
    public function warehouseIds(User $user): ?array
    {
        if ($user->isSuperAdmin() || $user->all_warehouse_access) {
            return null;
        }

        $warehouseIds = $user->relationLoaded('accessibleWarehouses')
            ? $user->accessibleWarehouses->pluck('id')
            : $user->accessibleWarehouses()->pluck('warehouses.id');

        return $warehouseIds
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    public function apply(Builder $query, User $user, string $column = 'warehouse_id'): Builder
    {
        $warehouseIds = $this->warehouseIds($user);

        return $warehouseIds === null
            ? $query
            : $query->whereIn($column, $warehouseIds);
    }

    public function visibleWarehouses(User $user): Collection
    {
        $query = Warehouse::active()->orderBy('sort_order')->orderBy('code');
        $warehouseIds = $this->warehouseIds($user);

        return $query
            ->when($warehouseIds !== null, fn (Builder $builder) => $builder->whereIn('id', $warehouseIds))
            ->get(['id', 'code', 'name']);
    }
}
