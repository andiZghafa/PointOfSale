<?php

namespace Tests\Feature\Categories;

use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class CategoryManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['categories-access', 'categories-create', 'categories-edit'] as $permission) {
            Permission::firstOrCreate([
                'name' => $permission,
                'guard_name' => 'web',
            ]);
        }
    }

    public function test_category_can_be_created_without_an_image(): void
    {
        $user = $this->authorizedUser();

        $this
            ->actingAs($user)
            ->post(route('categories.store'), [
                'name' => 'Minuman Herbal',
                'description' => '',
            ])
            ->assertRedirect(route('categories.index'));

        $this->assertDatabaseHas('categories', [
            'name' => 'Minuman Herbal',
            'description' => '',
            'image' => null,
        ]);
    }

    public function test_category_can_be_updated_without_an_image(): void
    {
        $user = $this->authorizedUser();
        $category = Category::create([
            'name' => 'Nama Lama',
            'description' => 'Deskripsi lama',
            'image' => null,
        ]);

        $this
            ->actingAs($user)
            ->put(route('categories.update', $category), [
                'name' => 'Nama Baru',
                'description' => 'Deskripsi baru',
            ])
            ->assertRedirect(route('categories.index'));

        $this->assertDatabaseHas('categories', [
            'id' => $category->id,
            'name' => 'Nama Baru',
            'description' => 'Deskripsi baru',
            'image' => null,
        ]);
    }

    private function authorizedUser(): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo([
            'categories-access',
            'categories-create',
            'categories-edit',
        ]);

        return $user;
    }
}
