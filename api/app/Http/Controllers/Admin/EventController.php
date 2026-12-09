<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\EventController as MemberEventController;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Notifications\EventNotice;
use App\Services\EventRegistrations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

class EventController extends Controller
{
    public function __construct(private EventRegistrations $registrations) {}

    public function index(): JsonResponse
    {
        Event::where('status', 'published')->where('starts_at', '>', now())->get()->each(fn (Event $e) => $this->registrations->sync($e));

        return response()->json(Event::withCounts()->orderByDesc('starts_at')->get()->map(fn (Event $e) => self::present($e))->values());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'venue' => ['required', 'string', 'max:150'],
            'starts_at' => ['required', 'date'],
            'capacity' => ['required', 'integer', 'min:1', 'max:1000'],
            'fee' => ['required', 'numeric', 'min:0', 'max:10000'],
        ]);
        $startsAt = now()->parse($data['starts_at']);
        $deadline = Event::deadlineFor($startsAt);
        if ($deadline->isPast()) {
            throw ValidationException::withMessages(['starts_at' => 'The event must start later than tomorrow 5PM, so members still have time to pay before the deadline (5PM the day before).']);
        }

        $event = Event::create($data + ['starts_at' => $startsAt, 'payment_deadline' => $deadline, 'status' => 'published', 'created_by' => $request->user()->id]);

        $this->announce($event);

        return response()->json(self::present(Event::withCounts()->find($event->id)), 201);
    }

    /** Title, description, venue and capacity can always change. Date and fee only before anyone has signed up. */
    public function update(Request $request, Event $event): JsonResponse
    {
        abort_unless($event->isOpen(), 422, 'This event can no longer be edited.');
        $data = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'venue' => ['sometimes', 'required', 'string', 'max:150'],
            'starts_at' => ['sometimes', 'required', 'date'],
            'capacity' => ['sometimes', 'required', 'integer', 'min:1', 'max:1000'],
            'fee' => ['sometimes', 'required', 'numeric', 'min:0', 'max:10000'],
        ]);

        $hasSignups = $event->registrations()->where('status', '!=', 'cancelled')->exists();
        if (isset($data['starts_at'])) {
            $data['starts_at'] = now()->parse($data['starts_at']);
            if (! $data['starts_at']->eq($event->starts_at)) {
                abort_if($hasSignups, 422, 'The date cannot be changed after members have signed up. Cancel the event and create a new one.');
                $data['payment_deadline'] = Event::deadlineFor($data['starts_at']);
                abort_if($data['payment_deadline']->isPast(), 422, 'The event must start later than tomorrow 5PM.');
            }
        }
        if (isset($data['fee']) && (float) $data['fee'] !== (float) $event->fee) {
            abort_if($hasSignups, 422, 'The fee cannot be changed after members have signed up.');
        }
        if (isset($data['capacity'])) {
            $holding = $event->registrations()->whereIn('status', EventRegistration::HOLDING)->count();
            abort_if($data['capacity'] < $holding, 422, "{$holding} places are already taken. Remove a participant first to go lower.");
        }

        $event->update($data);
        $this->registrations->refill($event); // a higher capacity opens places for the waiting list

        return response()->json(self::present(Event::withCounts()->find($event->id)));
    }

    public function cancel(Event $event): JsonResponse
    {
        $this->registrations->cancelEvent($event);

        return response()->json(self::present(Event::withCounts()->find($event->id)));
    }

    public function registrations(Event $event): JsonResponse
    {
        $this->registrations->sync($event);
        $waiting = $event->registrations()->where('status', 'waitlisted')->orderBy('lapsed')->orderBy('waitlisted_at')->orderBy('id')->pluck('id')->values();

        $rank = ['payment_submitted' => 0, 'reserved' => 1, 'confirmed' => 2, 'waitlisted' => 3, 'cancelled' => 4];
        $rows = $event->registrations()->with('user')->get()
            ->sortBy(fn (EventRegistration $r) => sprintf('%d-%05d-%010d', $rank[$r->status] ?? 9, $r->status === 'waitlisted' ? $waiting->search($r->id) : 0, $r->id))
            ->map(fn (EventRegistration $r) => self::presentRegistration($r, $waiting->search($r->id)))
            ->values();

        return response()->json($rows);
    }

    public static function present(Event $e): array
    {
        return MemberEventController::present($e) + [
            'needs_review' => (int) $e->review_count, 'refunds_due' => (int) $e->refund_count,
        ];
    }

    public static function presentRegistration(EventRegistration $r, int|false|null $waitIndex = null): array
    {
        return [
            'id' => $r->id, 'status' => $r->status, 'amount' => (float) $r->amount,
            'member' => ['id' => $r->user->id, 'name' => $r->user->name, 'email' => $r->user->email, 'phone' => $r->user->phone],
            'reference' => $r->reference, 'proof_url' => $r->proofUrl(), 'pay_by' => $r->pay_by?->toIso8601String(), 'note' => $r->note,
            'waitlist_position' => $r->status === 'waitlisted' && $waitIndex !== false && $waitIndex !== null ? $waitIndex + 1 : null,
            'lapsed' => $r->lapsed, 'refund_needed' => $r->refund_needed && ! $r->refunded_at, 'refunded' => (bool) $r->refunded_at,
        ];
    }

    /** Tell every registered member about the new event (in-app and email). */
    private function announce(Event $event): void
    {
        $fee = (float) $event->fee > 0 ? 'RM'.number_format((float) $event->fee, 2) : 'free';
        $notice = new EventNotice(
            'new_event', "New event: {$event->title}",
            "{$event->title} at {$event->venue} on {$event->starts_at->format('D j M Y, g:ia')}. Fee: {$fee}. Only {$event->capacity} places. "
            ."Open the SSVC app to say if you are joining. If you join, payment is due by {$event->payment_deadline->format('D j M, g:ia')}, or your place goes to the waiting list.",
            $event->id,
        );

        User::where('role', 'member')->chunkById(200, fn ($members) => Notification::send($members, $notice));
    }
}
