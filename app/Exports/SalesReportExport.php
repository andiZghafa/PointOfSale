<?php

namespace App\Exports;

use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

class SalesReportExport implements FromQuery, ShouldAutoSize, WithHeadings, WithMapping
{
    public function __construct(
        private readonly Builder $reportQuery
    ) {}

    public function query(): Builder
    {
        return clone $this->reportQuery;
    }

    public function headings(): array
    {
        return [
            'Invoice',
            'Tanggal',
            'Pelanggan',
            'Kasir',
            'Outlet',
            'Qty Terjual Bersih',
            'Metode Pembayaran',
            'Tipe Diskon',
            'Nilai Diskon',
            'Diskon (Rp)',
            'Penjualan Bersih',
            'Profit',
        ];
    }

    public function map($transaction): array
    {
        $outlet = $transaction->warehouse
            ? trim($transaction->warehouse->code.' - '.$transaction->warehouse->name, ' -')
            : '-';
        $discountType = $transaction->discount_type === 'percent' ? 'Persen (%)' : 'Rupiah (Rp)';
        $discountValue = $transaction->discount_type === 'percent'
            ? rtrim(rtrim((string) $transaction->discount_value, '0'), '.').'%'
            : (int) ($transaction->discount_value ?? $transaction->discount ?? 0);

        return [
            $transaction->invoice,
            $transaction->created_at
                ->copy()
                ->timezone(config('app.timezone', 'Asia/Jakarta'))
                ->format('d/m/Y H:i:s'),
            $transaction->customer?->name ?? 'Umum',
            $transaction->cashier?->name ?? '-',
            $outlet,
            (int) ($transaction->total_items ?? 0),
            strtoupper((string) ($transaction->payment_method ?? '-')),
            $discountType,
            $discountValue,
            (int) round($transaction->report_discount_total ?? 0),
            (int) round($transaction->report_net_sales ?? 0),
            (int) ($transaction->total_profit ?? 0),
        ];
    }
}
