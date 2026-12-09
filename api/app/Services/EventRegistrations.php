<?php

namespace App\Services;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Notifications\EventNotice;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * Event places, payment deadline and waiting list.
 *
 * Rules:
 *  - Joining takes a place if one is free (status "reserved"), otherwise the member joins the waiting list.
 *  - A reserved member must pay by the deadline (5PM the day before the event). Payment is then checked by an admin.
 *  - Unpaid at the deadline: the member loses the place and goes to the back of the waiting list, behind everyone
 *    who was waiting (and behind new joiners). The next person on the list gets the place.
 *  - After the deadline a freed place is held for the next person for a short window (config club.promotion_window_hours).
 */
class EventRegistrations
{
    /** Apply the deadline and waiting-list rules to one event. Safe to call as often as you like. */
    public function sync(Event $event): void
    {
        $notices = [];
        DB::transaction(function () use ($event, &$notices) {
            $event = $this->lock($event);
            if (! $event->isOpen()) {
                return;
            }
            $this->applyRules($event, $notices);
        });
        $this->send($notices);
    }

    /** Member says "I want to join". Returns the registration (reserved, confirmed for free events, or waitlisted). */
    public function join(Event $event, User $user): EventRegistration
    {
        $this->sync($event);

        $notices = [];
        $reg = DB::transaction(function () use ($event, $user, &$notices) {
            $event = $this->lock($event);
            abort_unless($event->isOpen(), 422, 'This event is no longer open for sign-up.');
            $this->assertEligible($event, $user);

            $reg = $event->registrations()->where('user_id', $user->id)->first();
            abort_if($reg && $reg->status !== 'cancelled', 422, 'You have already responded to this event.');
            abort_if($reg?->refund_needed && ! $reg->refunded_at, 422, 'Please wait until the admin has settled your refund before joining again.');

            $reg ??= new EventRegistration(['event_id' => $event->id, 'user_id' => $user->id]);
            $reg->forceFill([
                'status' => 'waitlisted', 'amount' => $event->fee, 'waitlisted_at' => now(), 'lapsed' => false, 'pay_by' => null,
                'reference' => null, 'proof_path' => null, 'note' => null, 'refund_needed' => false, 'refunded_at' => null,
                'reviewed_by' => null, 'reviewed_at' => null,
            ])->save();

            $this->fill($event, $notices, $user->id);

            return $reg->fresh();
        });
        $this->send($notices);

        return $reg;
    }

    /** Member says "no" (or withdraws later). Frees their place for the waiting list. */
    public function leave(Event $event, User $user): EventRegistration
    {
        $this->sync($event);

        $notices = [];
        $reg = DB::transaction(function () use ($event, $user, &$notices) {
            $event = $this->lock($event);
            abort_unless($event->starts_at->isFuture(), 422, 'This event has already started.');
            $reg = $event->registrations()->where('user_id', $user->id)->first();
            if (! $reg) { // answering "no" before ever joining
                return EventRegistration::create(['event_id' => $event->id, 'user_id' => $user->id, 'status' => 'cancelled', 'amount' => $event->fee]);
            }
            abort_if($reg->status === 'cancelled', 422, 'You have already said you are not joining.');

            $this->cancel($reg);
            $this->fill($event, $notices, $user->id);

            return $reg->fresh();
        });
        $this->send($notices);

        return $reg;
    }

    /** Member says "I have paid and sent the receipt on WhatsApp". An admin still has to check it. */
    public function submitPayment(Event $event, User $user): EventRegistration
    {
        $this->sync($event);

        return DB::transaction(function () use ($event, $user) {
            $event = $this->lock($event);
            abort_unless($event->isOpen(), 422, 'This event is no longer open.');
            $reg = $event->registrations()->where('user_id', $user->id)->first();
            abort_unless($reg, 422, 'You are not signed up for this event.');
            abort_if($reg->status === 'waitlisted', 422, 'You are on the waiting list. You can pay once a place is offered to you.');
            abort_unless($reg->status === 'reserved', 422, 'There is nothing to pay for this event right now.');

            $reg->forceFill(['status' => 'payment_submitted', 'note' => null])->save();

            return $reg->fresh();
        });
    }

    public function approve(EventRegistration $reg, User $admin): EventRegistration
    {
        abort_unless($reg->status === 'payment_submitted', 422, 'There is no submitted payment to approve.');
        $reg->forceFill(['status' => 'confirmed', 'pay_by' => null, 'note' => null, 'reviewed_by' => $admin->id, 'reviewed_at' => now()])->save();

        return $reg;
    }

    /** Payment could not be verified: the member gets another chance to pay. */
    public function reject(EventRegistration $reg, User $admin, ?string $note): EventRegistration
    {
        abort_unless($reg->status === 'payment_submitted', 422, 'There is no submitted payment to reject.');
        $event = $reg->event;
        $reg->forceFill([
            'status' => 'reserved', 'pay_by' => $this->payBy($event), 'note' => $note,
            'reviewed_by' => $admin->id, 'reviewed_at' => now(),
        ])->save();

        return $reg;
    }

    /** Admin removes a participant. */
    public function remove(EventRegistration $reg): EventRegistration
    {
        abort_if($reg->status === 'cancelled', 422, 'Already cancelled.');
        $notices = [];
        DB::transaction(function () use ($reg, &$notices) {
            $event = $this->lock($reg->event);
            $this->cancel($reg);
            $this->notice($notices, $reg->user, 'removed', "Removed from {$event->title}", "The club admin removed you from \"{$event->title}\"."
                .($reg->refund_needed ? ' Your payment will be refunded.' : ''), $event);
            if ($event->isOpen()) {
                $this->fill($event, $notices);
            }
        });
        $this->send($notices);

        return $reg->fresh();
    }

    /** Call after an admin raises the capacity: gives the new places to the waiting list. */
    public function refill(Event $event): void
    {
        $notices = [];
        DB::transaction(function () use ($event, &$notices) {
            $event = $this->lock($event);
            if ($event->isOpen()) {
                $this->fill($event, $notices);
            }
        });
        $this->send($notices);
    }

    /** Cancel the whole event and tell everyone who had signed up. */
    public function cancelEvent(Event $event): void
    {
        $notices = [];
        DB::transaction(function () use ($event, &$notices) {
            $event = $this->lock($event);
            abort_if($event->status === 'cancelled', 422, 'This event is already cancelled.');
            $event->forceFill(['status' => 'cancelled'])->save();
            foreach ($event->registrations()->whereIn('status', [...EventRegistration::HOLDING, 'waitlisted'])->with('user')->get() as $reg) {
                $this->cancel($reg);
                $this->notice($notices, $reg->user, 'event_cancelled', "Event cancelled: {$event->title}", "\"{$event->title}\" on {$this->when($event->starts_at)} has been cancelled."
                    .($reg->refund_needed ? ' Your payment will be refunded.' : ''), $event);
            }
        });
        $this->send($notices);
    }

    /** The time by which a member who has just been given a place must pay. */
    public function payBy(Event $event): Carbon
    {
        if (now()->lt($event->payment_deadline)) {
            return $event->payment_deadline->copy();
        }
        $window = now()->addHours((int) config('club.promotion_window_hours'));

        return $window->gt($event->starts_at) ? $event->starts_at->copy() : $window;
    }

    // ---- internals -------------------------------------------------------------------------------------------

    private function lock(Event $event): Event
    {
        return Event::whereKey($event->id)->lockForUpdate()->firstOrFail();
    }

    private function holding(Event $event): int
    {
        return $event->registrations()->whereIn('status', EventRegistration::HOLDING)->count();
    }

    /** Unpaid past their deadline -> back of the waiting list; then fill free places from the list. */
    private function applyRules(Event $event, array &$notices): void
    {
        $lapsed = $event->registrations()->where('status', 'reserved')->where('pay_by', '<', now())->with('user')->get();
        foreach ($lapsed as $reg) {
            $reg->forceFill(['status' => 'waitlisted', 'waitlisted_at' => now(), 'lapsed' => true, 'pay_by' => null])->save();
        }

        $this->fill($event, $notices);

        foreach ($lapsed as $reg) {
            // Only tell them if nobody offered the place straight back to them.
            if ($reg->fresh()->status === 'waitlisted') {
                $this->notice($notices, $reg->user, 'moved_to_waitlist', "Moved to the waiting list: {$event->title}",
                    "We did not receive your payment for \"{$event->title}\" by the deadline, so your place went to the waiting list. If a place opens up we will let you know.", $event);
            }
        }
    }

    /** Give free places to the waiting list. People who never lost a place go first; lapsed payers go last. */
    private function fill(Event $event, array &$notices, ?int $actingUserId = null): void
    {
        while ($this->holding($event) < $event->capacity) {
            $next = $event->registrations()->where('status', 'waitlisted')
                ->orderBy('lapsed')->orderBy('waitlisted_at')->orderBy('id')->with('user')->first();
            if (! $next) {
                return;
            }

            $free = (float) $event->fee <= 0;
            $next->forceFill([
                'status' => $free ? 'confirmed' : 'reserved', 'pay_by' => $free ? null : $this->payBy($event), 'waitlisted_at' => null,
            ])->save();

            if ($next->user_id !== $actingUserId) {
                $this->notice($notices, $next->user, 'spot_open', "A place opened up: {$event->title}",
                    $free ? "You now have a place in \"{$event->title}\"."
                        : "A place opened up in \"{$event->title}\". It is held for you: please pay RM".number_format((float) $event->fee, 2)." by {$this->when($next->pay_by)}.", $event);
            }
        }
    }

    private function cancel(EventRegistration $reg): void
    {
        $reg->forceFill([
            'refund_needed' => $reg->isPaid() ? true : $reg->refund_needed,
            'status' => 'cancelled', 'pay_by' => null, 'waitlisted_at' => null,
        ])->save();
    }

    private function assertEligible(Event $event, User $user): void
    {
        abort_unless($user->role === 'member', 403, 'Only members can join events.');
        $ok = $user->effectiveStatus() === 'active' && $user->membership_ends_at
            && $user->membership_ends_at->gte($event->starts_at->copy()->startOfDay());
        abort_unless($ok, 422, 'You need an active membership on the day of the event to join.');
    }

    private function when(Carbon $t): string
    {
        return $t->format('D j M Y, g:ia');
    }

    private function notice(array &$notices, ?User $user, string $kind, string $title, string $body, Event $event): void
    {
        if ($user) {
            $notices[] = [$user, new EventNotice($kind, $title, $body, $event->id)];
        }
    }

    /** Sent after the database transaction has committed. */
    private function send(array $notices): void
    {
        foreach ($notices as [$user, $notice]) {
            Notification::send($user, $notice);
        }
    }
}
