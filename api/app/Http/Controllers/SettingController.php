<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SettingController extends Controller
{
    /** Public: what a member needs to pay (QR image and bank details). */
    public function show(): JsonResponse
    {
        $path = Setting::get('payment_qr_path');

        return response()->json([
            'qr_url' => $path ? Storage::disk('public')->url($path) : null,
            'bank_name' => Setting::get('payment_bank_name'),
            'account_name' => Setting::get('payment_account_name'),
            'note' => Setting::get('payment_note'),
            'price' => Setting::membershipPrice(),
            'whatsapp_slots' => collect([1, 2])->map(fn ($n) => ['label' => Setting::get("whatsapp_{$n}_label"), 'url' => Setting::get("whatsapp_{$n}_url")])->values(),
            'whatsapp' => collect([1, 2])->map(fn ($n) => ['label' => Setting::get("whatsapp_{$n}_label"), 'url' => Setting::get("whatsapp_{$n}_url")])
                ->filter(fn ($w) => $w['url'])->values(),
        ]);
    }

    /** Admin: update bank details and optionally replace or remove the QR image. */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'qr' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'remove_qr' => ['nullable', 'boolean'],
            'bank_name' => ['nullable', 'string', 'max:80'],
            'account_name' => ['nullable', 'string', 'max:120'],
            'note' => ['nullable', 'string', 'max:300'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'whatsapp_1_label' => ['nullable', 'string', 'max:60'],
            'whatsapp_2_label' => ['nullable', 'string', 'max:60'],
            'whatsapp_1_url' => ['nullable', 'url:https,http', 'max:300', 'regex:~^https?://(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|wa\.link)/~i'],
            'whatsapp_2_url' => ['nullable', 'url:https,http', 'max:300', 'regex:~^https?://(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|wa\.link)/~i'],
        ], ['whatsapp_1_url.regex' => 'WhatsApp link 1 must be a wa.me, wa.link or chat.whatsapp.com link.', 'whatsapp_2_url.regex' => 'WhatsApp link 2 must be a wa.me, wa.link or chat.whatsapp.com link.']);

        foreach (['bank_name' => 'payment_bank_name', 'account_name' => 'payment_account_name', 'note' => 'payment_note'] as $field => $key) {
            if ($request->has($field)) {
                Setting::put($key, $data[$field] ?? null);
            }
        }

        foreach (['whatsapp_1_label', 'whatsapp_1_url', 'whatsapp_2_label', 'whatsapp_2_url'] as $key) {
            if ($request->has($key)) {
                Setting::put($key, $data[$key] ?? null);
            }
        }
        if ($request->filled('price')) {
            Setting::put('membership_price', (string) $data['price']);
        }

        $old = Setting::get('payment_qr_path');
        if ($request->file('qr')) {
            Setting::put('payment_qr_path', $request->file('qr')->store('qr', 'public'));
            $old && Storage::disk('public')->delete($old);
        } elseif ($request->boolean('remove_qr')) {
            Setting::put('payment_qr_path', null);
            $old && Storage::disk('public')->delete($old);
        }

        return $this->show();
    }
}
