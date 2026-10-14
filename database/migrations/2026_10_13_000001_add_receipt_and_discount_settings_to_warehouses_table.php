<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('warehouses', function (Blueprint $table) {
            $table->string('receipt_paper_size', 10)->default('80mm')->after('phone');
            $table->boolean('kitchen_receipt_enabled')->default(true)->after('receipt_paper_size');
            $table->string('allowed_discount_types', 20)->default('both')->after('kitchen_receipt_enabled');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('warehouses', function (Blueprint $table) {
            $table->dropColumn([
                'receipt_paper_size',
                'kitchen_receipt_enabled',
                'allowed_discount_types',
            ]);
        });
    }
};
