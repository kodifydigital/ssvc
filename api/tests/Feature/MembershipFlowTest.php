<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MembershipFlowTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $over = []): array
    {
        return array_merge([
            'name' => 'Aisyah Rahman', 'email' => 'aisyah@test.my', 'phone' => '012-3456789', 'gender' => 'Female',
            'birthday' => '2000-05-01', 'password' => 'secret123', 'password_confirmation' => 'secret123',
            'ic_number' => '000501-10-1234', 'has_played' => true, 'positions' => ['Setter', 'Libero'], 'played_tournament' => false,
            'other_club_experience' => 'Tiada', 'join_reason' => 'Nak main bola tampar', 'ready_training' => true, 'ready_tournament' => true, 'agreed_rules' => true,
        ], $over);
    }

    private function api(string $token): static
    {
        $this->app['auth']->forgetGuards(); // tokens are swapped within one test process

        return $this->withToken($token);
    }

    private function admin(): User
    {
        return tap(new User(['name' => 'Admin', 'email' => 'a@x.my', 'password' => 'secret123']), fn ($u) => $u->forceFill(['role' => 'admin', 'status' => 'active'])->save());
    }

    public function test_full_flow_register_pay_approve(): void
    {
        Storage::fake('public');

        $token = $this->postJson('/api/register', $this->payload())->assertCreated()->json('token');
        $this->api($token)->getJson('/api/me')->assertJsonPath('user.status', 'pending_payment');

        // Registering does not force payment: the member can look around, but events stay locked until they pay.
        $this->api($token)->getJson('/api/events')->assertForbidden();
        $this->api($token)->postJson('/api/payments')
            ->assertCreated()->assertJsonPath('user.status', 'awaiting_approval');
        $this->api($token)->postJson('/api/payments')->assertUnprocessable();

        $member = User::where('email', 'aisyah@test.my')->first();
        $adminToken = $this->admin()->createToken('t')->plainTextToken;

        $this->api($adminToken)->getJson('/api/admin/stats')->assertJsonPath('needs_review', 1);
        $this->api($adminToken)->postJson("/api/admin/members/{$member->id}/approve")
            ->assertOk()->assertJsonPath('user.status', 'active')
            ->assertJsonPath('user.membership_ends_at', now()->startOfDay()->addMonths(12)->toDateString());
        $this->api($adminToken)->getJson('/api/admin/stats')->assertJsonPath('revenue', 50)->assertJsonPath('active', 1);
        $this->api($token)->getJson('/api/events')->assertOk();
    }

    public function test_members_cannot_use_admin_routes_and_guests_are_blocked(): void
    {
        $token = $this->postJson('/api/register', $this->payload())->json('token');
        $this->api($token)->getJson('/api/admin/members')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', '')->getJson('/api/admin/members')->assertUnauthorized();
        $this->getJson('/api/me')->assertUnauthorized();
    }

    public function test_registration_validation_and_login(): void
    {
        $this->postJson('/api/register', $this->payload(['password_confirmation' => 'nope']))->assertUnprocessable();
        $this->postJson('/api/register', $this->payload(['role' => 'admin']))->assertCreated();
        $this->assertSame('member', User::first()->role);
        $this->postJson('/api/register', $this->payload())->assertUnprocessable(); // duplicate email
        $this->postJson('/api/login', ['email' => 'aisyah@test.my', 'password' => 'bad'])->assertUnprocessable();
        $this->postJson('/api/login', ['email' => 'aisyah@test.my', 'password' => 'secret123'])->assertOk()->assertJsonStructure(['token']);
    }

    /** Registration is rate limited; this test makes many attempts, so reset the limiter each time. */
    private function register(array $payload)
    {
        Cache::flush();

        return $this->postJson('/api/register', $payload);
    }

    public function test_registration_form_details_are_required_and_stored(): void
    {
        // Every question of the club form must be answered, and the rules must be accepted.
        foreach (['ic_number', 'has_played', 'positions', 'played_tournament', 'other_club_experience', 'join_reason', 'ready_training', 'ready_tournament', 'agreed_rules'] as $field) {
            $p = $this->payload(); unset($p[$field]);
            $this->register($p)->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->register($this->payload(['agreed_rules' => false]))->assertUnprocessable();
        $this->register($this->payload(['ic_number' => '12345']))->assertUnprocessable();
        $this->register($this->payload(['positions' => ['Goalkeeper']]))->assertUnprocessable();
        $this->register($this->payload(['positions' => []]))->assertUnprocessable();

        $this->register($this->payload(['name' => 'aisyah rahman']))->assertCreated()
            ->assertJsonPath('user.name', 'AISYAH RAHMAN')->assertJsonPath('user.ic_number', '000501101234')
            ->assertJsonPath('user.positions', ['Setter', 'Libero'])->assertJsonPath('user.played_tournament', false);

        // The same IC number cannot register twice.
        $this->register($this->payload(['email' => 'other@test.my', 'ic_number' => '000501101234']))->assertUnprocessable()->assertJsonValidationErrors('ic_number');
    }

    public function test_reject_flow(): void
    {
        $token = $this->postJson('/api/register', $this->payload())->json('token');
        $this->api($token)->postJson('/api/payments')->assertCreated();
        $m = User::where('email', 'aisyah@test.my')->first();
        $adminToken = $this->admin()->createToken('t')->plainTextToken;
        $this->app['auth']->forgetGuards();
        $this->api($adminToken)->postJson("/api/admin/members/{$m->id}/reject", ['note' => 'Amount mismatch'])
            ->assertOk()->assertJsonPath('user.status', 'rejected')->assertJsonPath('user.payment.note', 'Amount mismatch');
        $this->api($token)->postJson('/api/payments')->assertCreated(); // can resubmit
    }

    public function test_admin_can_approve_a_member_who_never_pressed_the_button_and_price_follows_settings(): void
    {
        $this->postJson('/api/register', $this->payload())->assertCreated();
        $m = User::where('email', 'aisyah@test.my')->first();
        $adminToken = $this->admin()->createToken('t')->plainTextToken;
        $this->api($adminToken)->postJson('/api/admin/settings', ['price' => 65])->assertOk()->assertJsonPath('price', 65);
        $this->api($adminToken)->postJson("/api/admin/members/{$m->id}/approve")->assertOk()->assertJsonPath('user.status', 'active');
        $this->api($adminToken)->getJson('/api/admin/stats')->assertJsonPath('revenue', 65);
    }
}
