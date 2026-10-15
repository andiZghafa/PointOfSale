<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class SalesReportMetricsService
{
    public function completedReturnItemsSubquery(): Builder
    {
        return DB::table('sales_return_items')
            ->join('sales_returns', 'sales_returns.id', '=', 'sales_return_items.sales_return_id')
            ->select('sales_return_items.transaction_detail_id')
            ->selectRaw('SUM(sales_return_items.qty_return) as returned_qty')
            ->where('sales_returns.status', 'completed')
            ->groupBy('sales_return_items.transaction_detail_id');
    }

    public function remainingQtyExpression(string $detailTable = 'transaction_details'): string
    {
        return "CASE WHEN {$detailTable}.qty - COALESCE(completed_return_items.returned_qty, 0) > 0 "
            ."THEN {$detailTable}.qty - COALESCE(completed_return_items.returned_qty, 0) ELSE 0 END";
    }

    public function remainingRatioExpression(string $detailTable = 'transaction_details'): string
    {
        $remainingQty = $this->remainingQtyExpression($detailTable);

        return "CASE WHEN {$detailTable}.qty > 0 THEN (({$remainingQty}) * 1.0 / {$detailTable}.qty) ELSE 0 END";
    }

    public function transactionDiscountExpression(string $transactionTable = 'transactions'): string
    {
        return "(COALESCE({$transactionTable}.discount, 0) "
            ."+ COALESCE({$transactionTable}.loyalty_discount_total, 0) "
            ."+ COALESCE({$transactionTable}.customer_voucher_discount, 0))";
    }

    public function allocatedTransactionDiscountExpression(
        string $detailTable = 'transaction_details',
        string $transactionTable = 'transactions',
        string $subtotalTable = 'trx_subtotals'
    ): string {
        $transactionDiscount = $this->transactionDiscountExpression($transactionTable);

        return "CASE WHEN {$subtotalTable}.trx_subtotal > 0 "
            ."THEN (({$detailTable}.price * 1.0) / {$subtotalTable}.trx_subtotal) * {$transactionDiscount} ELSE 0 END";
    }

    public function transactionMetricsSubquery(): Builder
    {
        $detailTable = 'report_details';
        $transactionTable = 'report_transactions';
        $subtotalTable = 'report_subtotals';
        $remainingQty = $this->remainingQtyExpression($detailTable);
        $remainingRatio = $this->remainingRatioExpression($detailTable);
        $allocatedDiscount = $this->allocatedTransactionDiscountExpression(
            $detailTable,
            $transactionTable,
            $subtotalTable
        );

        $transactionSubtotals = DB::table('transaction_details')
            ->select('transaction_id')
            ->selectRaw('SUM(price) as trx_subtotal')
            ->groupBy('transaction_id');

        return DB::table('transaction_details as report_details')
            ->join('transactions as report_transactions', 'report_transactions.id', '=', 'report_details.transaction_id')
            ->leftJoinSub($transactionSubtotals, $subtotalTable, fn ($join) => $join
                ->on("{$subtotalTable}.transaction_id", '=', 'report_transactions.id'))
            ->leftJoinSub($this->completedReturnItemsSubquery(), 'completed_return_items', fn ($join) => $join
                ->on('report_details.id', '=', 'completed_return_items.transaction_detail_id'))
            ->where('report_transactions.payment_status', 'paid')
            ->whereRaw("{$remainingQty} > 0")
            ->select('report_details.transaction_id')
            ->selectRaw("SUM({$remainingQty}) as items_sold")
            ->selectRaw("SUM((report_details.price + COALESCE(report_details.discount_total, 0)) * ({$remainingRatio})) as gross_sales")
            ->selectRaw("SUM((COALESCE(report_details.discount_total, 0) + ({$allocatedDiscount})) * ({$remainingRatio})) as discount_total")
            ->selectRaw("SUM((report_details.price - ({$allocatedDiscount})) * ({$remainingRatio})) as net_sales")
            ->groupBy('report_details.transaction_id');
    }
}
