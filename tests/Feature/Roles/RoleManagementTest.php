<?php

namespace Tests\Feature\Roles;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class RoleManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_role_permissions_can_be_updated_with_inline_password_confirmation(): void
    {
        $updatePermission = Permission::create([
            'name' => 'roles-update',
            'guard_name' => 'web',
        ]);
        $oldPermission = Permission::create([
            'name' => 'dashboard-access',
            'guard_name' => 'web',
        ]);
        $newPermission = Permission::create([
            'name' => 'transactions-access',
            'guard_name' => 'web',
        ]);

        $admin = User::factory()->create();
        $admin->givePermissionTo($updatePermission);

        $cashierRole = Role::create([
            'name' => 'cashier',
            'guard_name' => 'web',
        ]);
        $cashierRole->givePermissionTo($oldPermission);

        $this->actingAs($admin)
            ->put(route('roles.update', $cashierRole), [
                'name' => 'cashier',
                'selectedPermission' => [$newPermission->id],
                '_step_up_password' => 'password',
            ])
            ->assertRedirect();

        $this->assertTrue($cashierRole->fresh()->hasPermissionTo($newPermission));
        $this->assertFalse($cashierRole->fresh()->hasPermissionTo($oldPermission));
    }

    public function test_role_update_is_rejected_when_inline_password_is_wrong(): void
    {
        $updatePermission = Permission::create([
            'name' => 'roles-update',
            'guard_name' => 'web',
        ]);
        $rolePermission = Permission::create([
            'name' => 'transactions-access',
            'guard_name' => 'web',
        ]);

        $admin = User::factory()->create();
        $admin->givePermissionTo($updatePermission);
        $cashierRole = Role::create([
            'name' => 'cashier',
            'guard_name' => 'web',
        ]);

        $this->actingAs($admin)
            ->from(route('roles.index'))
            ->put(route('roles.update', $cashierRole), [
                'name' => 'cashier',
                'selectedPermission' => [$rolePermission->id],
                '_step_up_password' => 'wrong-password',
            ])
            ->assertRedirect(route('roles.index'))
            ->assertSessionHasErrors('_step_up_password');

        $this->assertFalse($cashierRole->fresh()->hasPermissionTo($rolePermission));
    }
}
