<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\User;
use App\Notifications\EventNotice;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class EventsTest extends TestCase
{
    use RefreshDatabase;

    private int $n = 0;

    /** @return array{0: User, 1: string} */
    private function person(string $role = 'member', array $over = []): array
    {
        $this->n++;
        $u = new User(['name' => "{$role} {$this->n}", 'email' => "{$role}{$this->n}@x.my", 'password' => 'secret123']);
        $u->forceFill($over + ['role' => $role, 'status' => 'active', 'plan' => 'yearly',
            'membership_starts_at' => today(), 'membership_ends_at' => today()->addYear()])->save();

        return [$u, $u->createToken('t')->plainTextToken];
    }

    private function as(string $token): static
    {
        $this->app['auth']->forgetGuards();

        return $this->flushHeaders()->withToken($token)->withHeader('Accept', 'application/json');
    }

    private function event(array $over = []): Event
    {
        $startsAt = $over['starts_at'] ?? now()->addDays(5)->setTime(20, 0);

        return Event::create($over + [
            'title' => 'Friday Fun Game', 'venue' => 'SSVC Court', 'starts_at' => $startsAt, 'payment_deadline' => Event::deadlineFor($startsAt),
            'capacity' => 2, 'fee' => 10, 'status' => 'published',
        ]);
    }

    private function mine(string $token, Event $e): ?array
    {
        return collect($this->as($token)->getJson('/api/events')->assertOk()->json())->firstWhere('id', $e->id)['my'] ?? null;
    }

    public function test_admin_creates_event_and_every_member_is_notified(): void
    {
        Notification::fake();
        [, $admin] = $this->person('admin');
        [$a] = $this->person();
        [$pending] = $this->person('member', ['status' => 'pending_payment', 'membership_ends_at' => null]);
        $startsAt = now()->addDays(10)->setTime(20, 0);

        $res = $this->as($admin)->postJson('/api/admin/events', [
            'title' => 'Friendly match', 'venue' => 'SSVC Court', 'starts_at' => $startsAt->format('Y-m-d\TH:i'), 'capacity' => 12, 'fee' => 15,
        ])->assertCreated();

        $this->assertSame($startsAt->copy()->subDay()->setTime(17, 0)->format('Y-m-d H:i'), Carbon::parse($res->json('payment_deadline'))->format('Y-m-d H:i'));
        Notification::assertSentTo([$a, $pending], EventNotice::class, fn ($n) => $n->kind === 'new_event' && $n->eventId === $res->json('id'));
        Notification::assertCount(2); // members only, not the admin
    }

    public function test_event_must_leave_time_to_pay_and_only_admins_create(): void
    {
        [, $admin] = $this->person('admin');
        [, $member] = $this->person();
        $payload = ['title' => 'X', 'venue' => 'Y', 'capacity' => 5, 'fee' => 0];

        $this->as($admin)->postJson('/api/admin/events', $payload + ['starts_at' => now()->addHours(5)->format('Y-m-d\TH:i')])->assertUnprocessable()->assertJsonValidationErrors('starts_at');
        $this->as($member)->postJson('/api/admin/events', $payload + ['starts_at' => now()->addDays(9)->format('Y-m-d\TH:i')])->assertForbidden();
    }

    public function test_join_pay_and_admin_approval(): void
    {
        Storage::fake('public');
        $event = $this->event();
        [, $admin] = $this->person('admin');
        [, $a] = $this->person();

        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertOk()->assertJsonPath('my.status', 'reserved')->assertJsonPath('spots_left', 1);
        $this->assertSame($event->payment_deadline->toIso8601String(), $this->mine($a, $event)['pay_by']);

        $this->as($a)->postJson("/api/events/{$event->id}/pay")
            ->assertOk()->assertJsonPath('my.status', 'payment_submitted');

        $reg = $this->as($admin)->getJson("/api/admin/events/{$event->id}/registrations")->assertOk()->json(0);
        $this->assertSame('payment_submitted', $reg['status']);
        $this->as($admin)->postJson("/api/admin/registrations/{$reg['id']}/approve")->assertOk()->assertJsonPath('status', 'confirmed');
        $this->assertSame('confirmed', $this->mine($a, $event)['status']);
        $this->assertEquals(10, $this->as($admin)->getJson('/api/admin/stats')->json('event_revenue'));
    }

    public function test_rejected_payment_can_be_paid_again(): void
    {
        $event = $this->event();
        [, $admin] = $this->person('admin');
        [, $a] = $this->person();
        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertOk();
        $this->as($a)->postJson("/api/events/{$event->id}/pay", ['reference' => 'WRONG'])->assertOk();
        $id = $this->as($admin)->getJson("/api/admin/events/{$event->id}/registrations")->json('0.id');

        $this->as($admin)->postJson("/api/admin/registrations/{$id}/reject", ['note' => 'Amount too low'])->assertOk()->assertJsonPath('status', 'reserved');
        $this->assertSame('Amount too low', $this->mine($a, $event)['note']);
        $this->as($a)->postJson("/api/events/{$event->id}/pay", ['reference' => 'RIGHT'])->assertOk()->assertJsonPath('my.status', 'payment_submitted');
    }

    public function test_full_event_uses_waiting_list_and_leaving_promotes_the_next_person(): void
    {
        Notification::fake();
        $event = $this->event(['capacity' => 1]);
        [, $a] = $this->person();
        [$b, $bt] = $this->person();
        [, $c] = $this->person();

        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.status', 'reserved');
        $this->as($bt)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.status', 'waitlisted')->assertJsonPath('my.waitlist_position', 1);
        $this->as($c)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.waitlist_position', 2)->assertJsonPath('waitlist', 2);

        $this->as($a)->postJson("/api/events/{$event->id}/leave")->assertOk()->assertJsonPath('my.status', 'cancelled');
        $this->assertSame('reserved', $this->mine($bt, $event)['status']);
        $this->assertSame(1, $this->mine($c, $event)['waitlist_position']);
        Notification::assertSentTo($b, EventNotice::class, fn ($n) => $n->kind === 'spot_open');
    }

    public function test_unpaid_at_deadline_goes_behind_everyone_on_the_waiting_list(): void
    {
        Notification::fake();
        $event = $this->event(['capacity' => 1]);
        [$a, $at] = $this->person();
        [$b, $bt] = $this->person();
        [, $ct] = $this->person();

        $this->as($at)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.status', 'reserved');
        $this->as($bt)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.status', 'waitlisted');

        $this->travelTo($event->payment_deadline->copy()->addMinute()); // 5:01PM the day before, A never paid

        $this->assertSame('reserved', $this->mine($bt, $event)['status'], 'the person waiting gets the place');
        $this->assertSame(now()->addHours(3)->toIso8601String(), $this->mine($bt, $event)['pay_by'], 'with a short window to pay');
        $this->assertSame('waitlisted', $this->mine($at, $event)['status']);
        Notification::assertSentTo($a, EventNotice::class, fn ($n) => $n->kind === 'moved_to_waitlist');

        // A can no longer pay, and a newcomer is ahead of A on the list.
        $this->as($at)->postJson("/api/events/{$event->id}/pay", ['reference' => 'LATE'])->assertUnprocessable();
        $this->as($ct)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.waitlist_position', 1);
        $this->assertSame(2, $this->mine($at, $event)['waitlist_position']);

        // B misses the short window too: C (never lapsed) is offered the place before A.
        $this->travelTo(now()->addHours(3)->addMinute());
        $this->assertSame('reserved', $this->mine($ct, $event)['status']);
        $this->assertSame('waitlisted', $this->mine($bt, $event)['status']);
    }

    public function test_only_members_with_valid_membership_on_the_event_day_can_join(): void
    {
        $event = $this->event();
        [, $unpaid] = $this->person('member', ['status' => 'pending_payment', 'membership_ends_at' => null]);
        [, $expired] = $this->person('member', ['membership_ends_at' => today()->subDay()]);
        [, $endsBefore] = $this->person('member', ['membership_ends_at' => today()->addDays(2)]);
        [, $endsOnDay] = $this->person('member', ['membership_ends_at' => $event->starts_at->copy()->startOfDay()]);

        foreach ([$unpaid, $expired, $endsBefore] as $token) {
            $this->as($token)->postJson("/api/events/{$event->id}/join")->assertUnprocessable();
        }
        $this->as($endsOnDay)->postJson("/api/events/{$event->id}/join")->assertOk();
        $this->as($expired)->getJson('/api/me')->assertJsonPath('user.status', 'expired');
    }

    public function test_member_can_say_no_without_joining_and_change_their_mind(): void
    {
        $event = $this->event(['capacity' => 1]);
        [, $a] = $this->person();

        $this->as($a)->postJson("/api/events/{$event->id}/leave")->assertOk()->assertJsonPath('my.status', 'cancelled')->assertJsonPath('holding', 0);
        $this->as($a)->postJson("/api/events/{$event->id}/leave")->assertUnprocessable();
        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertOk()->assertJsonPath('my.status', 'reserved');
    }

    public function test_free_event_is_confirmed_straight_away(): void
    {
        $event = $this->event(['fee' => 0]);
        [, $a] = $this->person();

        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertJsonPath('my.status', 'confirmed');
    }

    public function test_leaving_after_paying_flags_a_refund_for_the_admin(): void
    {
        $event = $this->event();
        [, $admin] = $this->person('admin');
        [, $a] = $this->person();
        $this->as($a)->postJson("/api/events/{$event->id}/join");
        $this->as($a)->postJson("/api/events/{$event->id}/pay", ['reference' => 'R1']);

        $this->as($a)->postJson("/api/events/{$event->id}/leave")->assertOk()->assertJsonPath('my.refund_needed', true);
        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertUnprocessable(); // refund not settled yet

        $this->as($admin)->getJson('/api/admin/events')->assertJsonPath('0.refunds_due', 1);
        $id = $this->as($admin)->getJson("/api/admin/events/{$event->id}/registrations")->json('0.id');
        $this->as($admin)->postJson("/api/admin/registrations/{$id}/refunded")->assertOk()->assertJsonPath('refunded', true);
        $this->as($admin)->postJson("/api/admin/registrations/{$id}/refunded")->assertUnprocessable();
        $this->as($a)->postJson("/api/events/{$event->id}/join")->assertOk();
    }

    public function test_raising_capacity_and_removing_people_promote_the_waiting_list(): void
    {
        $event = $this->event(['capacity' => 1]);
        [, $admin] = $this->person('admin');
        [, $a] = $this->person();
        [, $b] = $this->person();
        [, $c] = $this->person();
        foreach ([$a, $b, $c] as $t) {
            $this->as($t)->postJson("/api/events/{$event->id}/join");
        }

        $this->as($admin)->putJson("/api/admin/events/{$event->id}", ['capacity' => 2])->assertOk();
        $this->assertSame('reserved', $this->mine($b, $event)['status']);
        $this->assertSame('waitlisted', $this->mine($c, $event)['status']);
        $this->as($admin)->putJson("/api/admin/events/{$event->id}", ['capacity' => 1])->assertUnprocessable(); // 2 places already taken

        $aId = collect($this->as($admin)->getJson("/api/admin/events/{$event->id}/registrations")->json())->firstWhere('member.name', 'member 3')['id'];
        $this->as($admin)->postJson("/api/admin/registrations/{$aId}/remove")->assertOk()->assertJsonPath('status', 'cancelled');
        $this->assertSame('reserved', $this->mine($c, $event)['status']);
    }

    public function test_cancelling_an_event_notifies_everyone_who_signed_up(): void
    {
        Notification::fake();
        $event = $this->event(['capacity' => 1]);
        [, $admin] = $this->person('admin');
        [$a, $at] = $this->person();
        [$b, $bt] = $this->person();
        $this->as($at)->postJson("/api/events/{$event->id}/join");
        $this->as($bt)->postJson("/api/events/{$event->id}/join");

        $this->as($admin)->postJson("/api/admin/events/{$event->id}/cancel")->assertOk()->assertJsonPath('status', 'cancelled');
        Notification::assertSentTo([$a, $b], EventNotice::class, fn ($n) => $n->kind === 'event_cancelled');
        $this->as($at)->getJson('/api/events')->assertJsonCount(0);
    }

    public function test_notifications_endpoint_lists_and_marks_read(): void
    {
        [$a, $at] = $this->person();
        $a->notify(new EventNotice('new_event', 'New event: X', 'Details', 1));

        $this->as($at)->getJson('/api/notifications')->assertOk()->assertJsonPath('unread', 1)->assertJsonPath('items.0.title', 'New event: X');
        $this->as($at)->postJson('/api/notifications/read')->assertOk();
        $this->as($at)->getJson('/api/notifications')->assertJsonPath('unread', 0)->assertJsonPath('items.0.read', true);
    }
}
