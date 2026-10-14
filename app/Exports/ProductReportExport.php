<?php

namespace App\Exports;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

class ProductReportExport implements FromCollection, ShouldAutoSize, WithHeadings, WithMapping
{
    private int $rowNumber = 0;

    public function __construct(
        private readonly Collection $rows
    ) {}

    public function collection(): Collection
    {
        $totalQty = $this->rows->sum('total_qty');
        $totalGross = $this->rows->sum('gross_sales');
        $totalDiscount = $this->rows->sum('total_discount');
        $totalNet = $this->rows->sum('net_sales');
        $collection = collect($this->rows);

        // Add final Totals row
        if ($collection->isNotEmpty()) {
            $collection->push((object) [
                'is_totals_row' => true,
                'product_name' => 'TOTAL KESELURUHAN',
                'transaction_number' => '',
                'transaction_date' => '',
                'product_sku' => '',
                'category_name' => '',
                'warehouse_name' => '',
                'unit_price' => 0,
                'total_qty' => $totalQty,
                'gross_sales' => $totalGross,
                'total_discount' => $totalDiscount,
                'net_sales' => $totalNet,
            ]);
        }

        return $collection;
    }

    public function headings(): array
    {
        return [
            'No',
            'Nomor Transaksi',
            'Tanggal Transaksi',
            'Nama Produk',
            'SKU',
            'Kategori',
            'Tenant / Warehouse',
            'Harga Satuan (Rp)',
            'Qty Terjual',
            'Penjualan Kotor (Rp)',
            'Diskon (Rp)',
            'Penjualan Bersih (Rp)',
        ];
    }

    public function map($row): array
    {
        if (! empty($row->is_totals_row)) {
            return [
                '',
                '',
                '',
                $row->product_name,
                '',
                '',
                '',
                '',
                (int) $row->total_qty,
                (int) round($row->gross_sales),
                (int) round($row->total_discount),
                (int) round($row->net_sales),
            ];
        }

        $this->rowNumber++;

        return [
            $this->rowNumber,
            $row->transaction_number ?? '-',
            $this->formatTransactionDate($row->transaction_date ?? null),
            $row->product_name ?? '-',
            $row->product_sku ?? '-',
            $row->category_name ?? 'Tanpa Kategori',
            $row->warehouse_name ?? 'Tanpa Tenant',
            (int) round($row->unit_price ?? 0),
            (int) $row->total_qty,
            (int) round($row->gross_sales),
            (int) round($row->total_discount),
            (int) round($row->net_sales),
        ];
    }

    private function formatTransactionDate(mixed $value): string
    {
        if (blank($value)) {
            return '-';
        }

        return Carbon::parse($value, 'UTC')
            ->setTimezone('Asia/Jakarta')
            ->format('d/m/Y H:i:s');
    }
}
