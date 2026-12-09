<?php

namespace App\Http\Controllers;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Services\EventRegistrations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Member side of events: see upcoming events, say yes or no, pay. */
class EventController extends Controller
{
    public function __construct(private EventRegistrations $registrations) {}

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->isAdmin() || $request->user()->effectiveStatus() === 'active', 403, 'Pay your membership first to see club events.');

        $upcoming = Event::where('status', 'published')->where('starts_at', '>', now())->get();
        $upcoming->each(fn (Event $e) => $this->registrations->sync($e));

        $events = Event::withCounts()->whereIn('id', $upcoming->pluck('id'))->orderBy('starts_at')->get();
        $mine = EventRegistration::where('user_id', $request->user()->id)->whereIn('event_id', $events->pluck('id'))->get()->keyBy('event_id');

        return response()->json($events->map(fn (Event $e) => self::present($e, $mine->get($e->id)))->values());
    }

    public function join(Request $request, Event $event): JsonResponse
    {
        $this->registrations->join($event, $request->user());

        return $this->show($request, $event);
    }

    public function leave(Request $request, Event $event): JsonResponse
    {
        $this->registrations->leave($event, $request->user());

        return $this->show($request, $event);
    }

    public function pay(Request $request, Event $event): JsonResponse
    {
        $this->registrations->submitPayment($event, $request->user());

        return $this->show($request, $event);
    }

    private function show(Request $request, Event $event): JsonResponse
    {
        $event = Event::withCounts()->findOrFail($event->id);

        return response()->json(self::present($event, $event->registrations()->where('user_id', $request->user()->id)->first()));
    }

    public static function present(Event $e, ?EventRegistration $mine = null): array
    {
        $my = null;
        if ($mine) {
            $position = $mine->status === 'waitlisted'
                ? $e->registrations()->where('status', 'waitlisted')->orderBy('lapsed')->orderBy('waitlisted_at')->orderBy('id')->pluck('id')->search($mine->id) + 1
                : null;
            $my = [
                'status' => $mine->status, 'pay_by' => $mine->pay_by?->toIso8601String(), 'waitlist_position' => $position,
                'reference' => $mine->reference, 'note' => $mine->note, 'refund_needed' => $mine->refund_needed && ! $mine->refunded_at,
            ];
        }

        return [
            'id' => $e->id, 'title' => $e->title, 'description' => $e->description, 'venue' => $e->venue,
            'starts_at' => $e->starts_at->toIso8601String(), 'payment_deadline' => $e->payment_deadline->toIso8601String(),
            'capacity' => $e->capacity, 'fee' => (float) $e->fee, 'status' => $e->status,
            'holding' => (int) ($e->holding_count ?? 0), 'confirmed' => (int) ($e->confirmed_count ?? 0), 'waitlist' => (int) ($e->waitlist_count ?? 0),
            'spots_left' => max(0, $e->capacity - (int) ($e->holding_count ?? 0)),
            'my' => $my,
        ];
    }
}
