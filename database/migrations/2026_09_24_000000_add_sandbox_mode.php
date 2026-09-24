<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_sandbox')->default(false)->after('email_verified_at')->index();
        });

        Schema::table('cashier_shifts', function (Blueprint $table) {
            $table->boolean('is_sandbox')->default(false)->after('status')->index();
        });

        Schema::table('transactions', function (Blueprint $table) {
            $table->boolean('is_sandbox')->default(false)->after('cashier_shift_id')->index();
        });

        Schema::table('sales_returns', function (Blueprint $table) {
            $table->boolean('is_sandbox')->default(false)->after('cashier_shift_id')->index();
        });
    }

    public function down(): void
    {
        Schema::table('sales_returns', fn (Blueprint $table) => $table->dropColumn('is_sandbox'));
        Schema::table('transactions', fn (Blueprint $table) => $table->dropColumn('is_sandbox'));
        Schema::table('cashier_shifts', fn (Blueprint $table) => $table->dropColumn('is_sandbox'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('is_sandbox'));
    }
};
