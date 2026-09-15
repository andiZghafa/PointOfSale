<?php

namespace App\Notifications;

use App\Models\SalesReturn;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SalesReturnApprovedNotification extends Notification
{
    use Queueable;

    public function __construct(public readonly SalesReturn $salesReturn) {}

    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Pengajuan Retur Telah Disetujui')
            ->greeting('Halo '.$notifiable->name.',')
            ->line('Pengajuan retur '.$this->salesReturn->code.' telah disetujui.')
            ->line('Invoice: '.($this->salesReturn->transaction?->invoice ?? '-'))
            ->action('Lihat Riwayat Transaksi', route('transactions.history'));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'title' => 'Pengajuan retur disetujui',
            'subtitle' => $this->salesReturn->code.' telah selesai diproses',
            'url' => route('transactions.history'),
            'sales_return_id' => $this->salesReturn->id,
        ];
    }
}
