<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PaymentSettingsTest extends TestCase
{
    use RefreshDatabase;

    private function token(string $role): string
    {
        $u = new User(['name' => $role, 'email' => "$role@x.my", 'password' => 'secret123']);
        $u->forceFill(['role' => $role, 'status' => 'active'])->save();

        return $u->createToken('t')->plainTextToken;
    }

    private function as(string $token): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token)->withHeader('Accept', 'application/json');
    }

    public function test_public_settings_are_empty_by_default(): void
    {
        $this->getJson('/api/payment-settings')->assertOk()->assertJson(['qr_url' => null, 'bank_name' => null]);
    }

    public function test_admin_uploads_replaces_and_removes_qr(): void
    {
        Storage::fake('public');
        $admin = $this->token('admin');

        $this->as($admin)->post('/api/admin/settings', [
            'qr' => UploadedFile::fake()->create('qr.png', 100, 'image/png'), 'bank_name' => 'Maybank', 'account_name' => 'SpikeClub Sdn Bhd',
        ])->assertOk()->assertJsonPath('bank_name', 'Maybank');

        $first = $this->getJson('/api/payment-settings')->json('qr_url');
        $this->assertNotNull($first);
        $this->assertCount(1, Storage::disk('public')->files('qr'));

        // Replacing deletes the old file; saving details alone keeps the QR.
        $this->as($admin)->post('/api/admin/settings', ['qr' => UploadedFile::fake()->create('new.jpg', 100, 'image/jpeg')])->assertOk();
        $this->assertCount(1, Storage::disk('public')->files('qr'));
        $this->as($admin)->post('/api/admin/settings', ['note' => 'Use DuitNow QR'])->assertOk()->assertJsonPath('note', 'Use DuitNow QR');
        $this->assertNotNull($this->getJson('/api/payment-settings')->json('qr_url'));

        $this->as($admin)->post('/api/admin/settings', ['remove_qr' => true])->assertOk()->assertJsonPath('qr_url', null);
        $this->assertCount(0, Storage::disk('public')->files('qr'));
    }

    public function test_price_defaults_to_rm50_and_admin_sets_two_whatsapp_links(): void
    {
        $admin = $this->token('admin');
        $this->getJson('/api/payment-settings')->assertOk()->assertJsonPath('price', 50)->assertJsonPath('whatsapp', []);

        $this->as($admin)->post('/api/admin/settings', [
            'price' => 75, 'whatsapp_1_label' => 'Treasurer', 'whatsapp_1_url' => 'https://wa.me/60123456789',
            'whatsapp_2_label' => 'Committee', 'whatsapp_2_url' => 'https://chat.whatsapp.com/abc123',
        ])->assertOk()->assertJsonPath('price', 75)->assertJsonPath('whatsapp.1.label', 'Committee');

        // Only wa.me style links, and an emptied link disappears from the public list.
        $this->as($admin)->post('/api/admin/settings', ['whatsapp_1_url' => 'https://evil.example/x'])->assertUnprocessable();
        $this->as($admin)->post('/api/admin/settings', ['whatsapp_1_url' => '', 'whatsapp_1_label' => ''])->assertOk()->assertJsonCount(1, 'whatsapp');
        $this->as($admin)->post('/api/admin/settings', ['price' => -5])->assertUnprocessable();
    }

    public function test_rejects_bad_files_and_non_admins(): void
    {
        Storage::fake('public');
        $this->as($this->token('admin'))->post('/api/admin/settings', ['qr' => UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')])->assertUnprocessable();
        $this->as($this->token('member'))->post('/api/admin/settings', ['note' => 'hack'])->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->flushHeaders()->postJson('/api/admin/settings', [])->assertUnauthorized();
    }
}
