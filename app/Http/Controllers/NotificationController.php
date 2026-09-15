<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\ProductNotificationRead;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class NotificationController extends Controller
{
    public function system(Request $request): JsonResponse
    {
        if (! Schema::hasTable('notifications')) {
            return response()->json(['notifications' => []]);
        }

        $notifications = $request->user()
            ->unreadNotifications()
            ->latest()
            ->limit(10)
            ->get()
            ->map(fn ($notification) => [
                'id' => $notification->id,
                'title' => data_get($notification->data, 'title', 'Notifikasi sistem'),
                'subtitle' => data_get($notification->data, 'subtitle', ''),
                'url' => data_get($notification->data, 'url'),
                'time' => optional($notification->created_at)->diffForHumans(),
            ])
            ->values();

        return response()->json(['notifications' => $notifications]);
    }

    /**
     * Mark a single low-stock notification as read for the current user.
     */
    public function markLowStockRead(Request $request)
    {
        $request->validate([
            'product_id' => ['required', 'exists:products,id'],
        ]);

        ProductNotificationRead::updateOrCreate(
            [
                'user_id' => $request->user()->id,
                'product_id' => $request->product_id,
            ],
            []
        );

        return back()->with('status', 'notification-read');
    }

    /**
     * Mark all low-stock notifications as read for the current user.
     */
    public function markAllLowStockRead(Request $request)
    {
        $productIds = Product::where('stock', '<=', 0)->pluck('id')->all();

        if (count($productIds) > 0) {
            $payload = collect($productIds)->map(function ($productId) use ($request) {
                return [
                    'user_id' => $request->user()->id,
                    'product_id' => $productId,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            });

            ProductNotificationRead::upsert(
                $payload->toArray(),
                ['user_id', 'product_id'],
                ['updated_at']
            );
        }

        $request->user()->unreadNotifications->markAsRead();

        return back()->with('status', 'notification-read-all');
    }

    public function markSystemRead(Request $request)
    {
        $validated = $request->validate([
            'notification_id' => ['required', 'uuid'],
        ]);

        $request->user()
            ->unreadNotifications()
            ->whereKey($validated['notification_id'])
            ->firstOrFail()
            ->markAsRead();

        return back()->with('status', 'notification-read');
    }
}
