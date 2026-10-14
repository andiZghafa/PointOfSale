<?php

namespace App\Exports;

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
        $totalTrx = $this->rows->sum('transactions_count');

        $collection = collect($this->rows);

        // Add final Totals row
        if ($collection->isNotEmpty()) {
            $collection->push((object) [
                'is_totals_row' => true,
                'product_name' => 'TOTAL KESELURUHAN',
                'product_sku' => '',
                'category_name' => '',
                'total_qty' => $totalQty,
                'gross_sales' => $totalGross,
                'total_discount' => $totalDiscount,
                'net_sales' => $totalNet,
                'transactions_count' => $totalTrx,
            ]);
        }

        return $collection;
    }

    public function headings(): array
    {
        return [
            'No',
            'Nama Produk',
            'SKU',
            'Kategori',
            'Qty Terjual',
            'Penjualan Kotor (Rp)',
            'Diskon (Rp)',
            'Penjualan Bersih (Rp)',
            'Jumlah Transaksi',
        ];
    }

    public function map($row): array
    {
        if (! empty($row->is_totals_row)) {
            return [
                '',
                $row->product_name,
                '',
                '',
                (int) $row->total_qty,
                (int) round($row->gross_sales),
                (int) round($row->total_discount),
                (int) round($row->net_sales),
                (int) $row->transactions_count,
            ];
        }

        $this->rowNumber++;

        return [
            $this->rowNumber,
            $row->product_name ?? '-',
            $row->product_sku ?? '-',
            $row->category_name ?? '-',
            (int) $row->total_qty,
            (int) round($row->gross_sales),
            (int) round($row->total_discount),
            (int) round($row->net_sales),
            (int) $row->transactions_count,
        ];
    }
}
