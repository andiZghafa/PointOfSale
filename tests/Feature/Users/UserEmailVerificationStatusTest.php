<?php

namespace Tests\Feature\Users;

use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserEmailVerificationStatusTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([PermissionSeeder::class, RoleSeeder::class, UserSeeder::class]);
        $this->admin = User::where('email', 'arya@gmail.com')->firstOrFail();
        $this->admin->markEmailAsVerified();

        $this->actingAs($this->admin);
        $this->withSession($this->recentlyConfirmedSession());
    }

    public function test_admin_can_create_a_user_with_confirmed_email(): void
    {
        $this->post(route('users.store'), [
            'name' => 'Kasir Baru',
            'email' => 'kasir-baru@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'email_verified' => true,
            'is_sandbox' => false,
            'warehouse_id' => null,
            'selectedRoles' => ['cashier'],
        ])->assertRedirect(route('users.index'));

        $user = User::where('email', 'kasir-baru@example.com')->firstOrFail();

        $this->assertNotNull($user->email_verified_at);
    }

    public function test_admin_can_change_a_users_email_confirmation_status(): void
    {
        $user = User::factory()->unverified()->create();
        $user->assignRole('cashier');

        $payload = [
            'name' => $user->name,
            'email' => $user->email,
            'password' => null,
            'password_confirmation' => null,
            'warehouse_id' => null,
            'is_sandbox' => false,
            'selectedRoles' => ['cashier'],
        ];

        $this->put(route('users.update', $user), [
            ...$payload,
            'email_verified' => true,
        ])->assertRedirect(route('users.index'));

        $this->assertNotNull($user->refresh()->email_verified_at);

        $this->put(route('users.update', $user), [
            ...$payload,
            'email_verified' => false,
        ])->assertRedirect(route('users.index'));

        $this->assertNull($user->refresh()->email_verified_at);
    }

    public function test_admin_can_enable_sandbox_mode_for_a_user(): void
    {
        $user = User::factory()->create();
        $user->assignRole('cashier');

        $this->put(route('users.update', $user), [
            'name' => $user->name,
            'email' => $user->email,
            'password' => null,
            'password_confirmation' => null,
            'email_verified' => true,
            'is_sandbox' => true,
            'warehouse_id' => null,
            'selectedRoles' => ['cashier'],
        ])->assertRedirect(route('users.index'));

        $this->assertTrue($user->refresh()->is_sandbox);
    }
}
