<?php

namespace App\Exports;

use App\Models\Transaction;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

class SalesReportExport implements FromQuery, ShouldAutoSize, WithHeadings, WithMapping
{
    public function __construct(
        private readonly array $filters = [],
        private readonly ?array $accessibleWarehouseIds = null
    ) {}

    public function query(): Builder
    {
        return Transaction::query()
            ->with([
                'cashier:id,name',
                'customer:id,name',
                'warehouse:id,code,name',
            ])
            ->withSum('details as total_items', 'qty')
            ->withSum('profits as total_profit', 'total')
            ->when(
                $this->accessibleWarehouseIds !== null,
                fn (Builder $query) => $query->whereIn('warehouse_id', $this->accessibleWarehouseIds)
            )
            ->when(
                $this->filters['invoice'] ?? null,
                fn (Builder $query, string $invoice) => $query->where('invoice', 'like', '%'.$invoice.'%')
            )
            ->when(
                $this->filters['cashier_ids'] ?? [],
                fn (Builder $query, array $cashierIds) => $query->whereIn('cashier_id', $cashierIds)
            )
            ->when(
                $this->filters['customer_id'] ?? null,
                fn (Builder $query, $customerId) => $query->where('customer_id', $customerId)
            )
            ->when(
                $this->filters['start_date'] ?? null,
                fn (Builder $query, string $startDate) => $query->whereDate('created_at', '>=', $startDate)
            )
            ->when(
                $this->filters['end_date'] ?? null,
                fn (Builder $query, string $endDate) => $query->whereDate('created_at', '<=', $endDate)
            )
            ->when(
                $this->filters['warehouse_ids'] ?? [],
                fn (Builder $query, array $warehouseIds) => $query->whereIn('warehouse_id', $warehouseIds)
            )
            ->orderByDesc('created_at');
    }

    public function headings(): array
    {
        return [
            'Invoice',
            'Tanggal',
            'Pelanggan',
            'Kasir',
            'Outlet',
            'Jumlah Item',
            'Metode Pembayaran',
            'Tipe Diskon',
            'Nilai Diskon',
            'Diskon (Rp)',
            'Total Penjualan',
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
            (int) ($transaction->discount ?? 0),
            (int) ($transaction->grand_total ?? 0),
            (int) ($transaction->total_profit ?? 0),
        ];
    }
}
