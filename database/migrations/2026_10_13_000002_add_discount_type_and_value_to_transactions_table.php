<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->string('discount_type', 20)->default('rupiah')->after('discount');
            $table->decimal('discount_value', 12, 2)->default(0)->after('discount_type');
            $table->bigInteger('discount_amount')->default(0)->after('discount_value');
        });

        // Set default values for existing transactions based on their current discount value
        DB::table('transactions')->update([
            'discount_type' => 'rupiah',
            'discount_value' => DB::raw('COALESCE(discount, 0)'),
            'discount_amount' => DB::raw('COALESCE(discount, 0)'),
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropColumn([
                'discount_type',
                'discount_value',
                'discount_amount',
            ]);
        });
    }
};
