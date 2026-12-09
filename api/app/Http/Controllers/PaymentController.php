<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    /** Member says "I have paid and sent my receipt on WhatsApp": flags it for admin review. No upload. */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_if($user->isAdmin(), 403);
        abort_unless(in_array($user->effectiveStatus(), ['pending_payment', 'rejected', 'expired'], true), 422, 'A payment is already submitted or your membership is still active.');

        $user->payments()->create([
            'plan' => 'yearly',
            'amount' => Setting::membershipPrice(),
        ]);
        $user->forceFill(['status' => 'awaiting_approval'])->save();

        return response()->json(['user' => app(AuthController::class)->present($user->fresh())], 201);
    }
}
