<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\AuthController;
use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class MemberController extends Controller
{
    public function stats(): JsonResponse
    {
        $members = User::where('role', 'member');

        return response()->json([
            'needs_review' => (clone $members)->where('status', 'awaiting_approval')->count(),
            'active' => (clone $members)->where('status', 'active')->where('membership_ends_at', '>=', today())->count(),
            'expired' => (clone $members)->where('status', 'active')->where('membership_ends_at', '<', today())->count(),
            'total' => (clone $members)->count(),
            'revenue' => (float) DB::table('payments')->where('status', 'approved')->sum('amount'),
            'event_revenue' => (float) DB::table('event_registrations')->where('status', 'confirmed')->sum('amount'),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate(['status' => ['nullable', Rule::in(['pending_payment', 'awaiting_approval', 'active', 'expired', 'rejected'])]]);

        $members = User::where('role', 'member')
            ->when($request->status, fn ($q, $s) => match ($s) {
                'active' => $q->where('status', 'active')->where('membership_ends_at', '>=', today()),
                'expired' => $q->where('status', 'active')->where('membership_ends_at', '<', today()),
                default => $q->where('status', $s),
            })
            ->when($request->q, fn ($q, $term) => $q->where(fn ($w) => $w
                ->where('name', 'like', "%{$term}%")->orWhere('email', 'like', "%{$term}%")->orWhere('phone', 'like', "%{$term}%")))
            ->latest('id')
            ->paginate(25);

        $presenter = app(AuthController::class);

        return response()->json($members->through(fn (User $u) => $presenter->present($u)));
    }

    public function approve(Request $request, User $member): JsonResponse
    {
        abort_unless(in_array($member->effectiveStatus(), ['awaiting_approval', 'pending_payment', 'rejected', 'expired'], true), 422, 'This member is already active.');

        DB::transaction(function () use ($request, $member) {
            $months = config('plans.yearly.months');
            // Receipts arrive on WhatsApp, so the admin can approve straight from the member list.
            $open = $member->payments()->where('status', 'pending')->latest('id')->first()
                ?? $member->payments()->create(['plan' => 'yearly', 'amount' => Setting::membershipPrice()]);
            // The year runs from the day the member paid, so everyone has their own expiry date.
            $start = $open->created_at->copy()->startOfDay();
            $member->forceFill(['status' => 'active', 'membership_starts_at' => $start, 'membership_ends_at' => $start->copy()->addMonths($months)])->save();
            $this->review($member, $request->user()->id, 'approved');
        });

        return response()->json(['user' => app(AuthController::class)->present($member->fresh())]);
    }

    public function reject(Request $request, User $member): JsonResponse
    {
        abort_unless(in_array($member->status, ['awaiting_approval', 'active'], true), 422, 'Nothing to reject.');
        $data = $request->validate(['note' => ['nullable', 'string', 'max:255']]);

        DB::transaction(function () use ($request, $member, $data) {
            $member->forceFill(['status' => 'rejected', 'membership_starts_at' => null, 'membership_ends_at' => null])->save();
            $this->review($member, $request->user()->id, 'rejected', $data['note'] ?? null);
        });

        return response()->json(['user' => app(AuthController::class)->present($member->fresh())]);
    }

    private function review(User $member, int $adminId, string $status, ?string $note = null): void
    {
        $member->payments()->latest('id')->first()?->update([
            'status' => $status, 'reviewed_by' => $adminId, 'reviewed_at' => now(), 'note' => $note,
        ]);
    }
}
