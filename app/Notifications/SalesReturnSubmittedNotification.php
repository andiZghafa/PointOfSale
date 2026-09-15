<?php

namespace App\Notifications;

use App\Models\SalesReturn;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SalesReturnSubmittedNotification extends Notification
{
    use Queueable;

    public function __construct(public readonly SalesReturn $salesReturn) {}

    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $invoice = $this->salesReturn->transaction?->invoice ?? '-';

        return (new MailMessage)
            ->subject('Pengajuan Retur Menunggu Approval')
            ->greeting('Halo '.$notifiable->name.',')
            ->line('Ada pengajuan retur baru yang menunggu approval.')
            ->line('Kode retur: '.$this->salesReturn->code)
            ->line('Invoice: '.$invoice)
            ->line('Kasir: '.($this->salesReturn->cashier?->name ?? '-'))
            ->action('Periksa Pengajuan Retur', route('sales-returns.show', $this->salesReturn));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'title' => 'Pengajuan retur menunggu approval',
            'subtitle' => $this->salesReturn->code.' oleh '.($this->salesReturn->cashier?->name ?? 'Kasir'),
            'url' => route('sales-returns.show', $this->salesReturn),
            'sales_return_id' => $this->salesReturn->id,
        ];
    }
}
