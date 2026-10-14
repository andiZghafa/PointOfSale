<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureKasirRole
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            abort(Response::HTTP_UNAUTHORIZED);
        }

        // Must strictly have cashier or kasir role and not super-admin
        $hasCashierRole = $user->getRoleNames()
            ->map(fn (string $role) => strtolower($role))
            ->contains(fn (string $role) => in_array($role, ['cashier', 'kasir'], true));

        if (! $hasCashierRole || $user->isSuperAdmin()) {
            abort(Response::HTTP_FORBIDDEN, 'Akses pengaturan ini hanya dapat diakses oleh peran kasir.');
        }

        return $next($request);
    }
}
