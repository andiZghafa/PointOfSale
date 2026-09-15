@php($line = str_repeat('-', 28))
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <style>
        @page { margin: 0; }
        body {
            width: 58mm;
            margin: 0;
            padding: 6px;
            font-family: monospace;
            font-size: 11px;
            font-weight: 700;
            line-height: 1.35;
        }
        .center { text-align: center; }
        .row { display: flex; justify-content: space-between; gap: 8px; }
        .item { margin: 8px 0; }
        .item-name { font-size: 13px; font-weight: 800; }
        pre { margin: 4px 0; white-space: pre-wrap; }
    </style>
</head>
<body>
    <div class="center" style="font-size:14px; margin-bottom:4px;">STRUK DAPUR</div>
    <pre>{{ $line }}</pre>
    <div class="row"><span>ID Transaksi:</span><span>{{ $transaction->invoice }}</span></div>
    <div class="row"><span>Tanggal:</span><span>{{ \Carbon\Carbon::parse($transaction->created_at)->format('d/m/Y H:i') }}</span></div>
    <div class="row"><span>Kasir:</span><span>{{ $transaction->cashier->name ?? '-' }}</span></div>
    <pre>{{ $line }}</pre>

    @foreach($transaction->details as $item)
        <div class="item">
            <div class="item-name">{{ $item->product->title ?? 'Produk' }}</div>
            <div>Jumlah: {{ max(1, (int) $item->qty) }}</div>
        </div>
    @endforeach

    <pre>{{ $line }}</pre>
</body>
</html>
