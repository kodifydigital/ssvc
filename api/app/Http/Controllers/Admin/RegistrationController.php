<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\EventRegistration;
use App\Services\EventRegistrations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Admin actions on one person's event registration. */
class RegistrationController extends Controller
{
    public function __construct(private EventRegistrations $registrations) {}

    public function approve(Request $request, EventRegistration $registration): JsonResponse
    {
        return $this->done($this->registrations->approve($registration, $request->user()));
    }

    public function reject(Request $request, EventRegistration $registration): JsonResponse
    {
        $data = $request->validate(['note' => ['nullable', 'string', 'max:255']]);

        return $this->done($this->registrations->reject($registration, $request->user(), $data['note'] ?? null));
    }

    public function remove(EventRegistration $registration): JsonResponse
    {
        return $this->done($this->registrations->remove($registration));
    }

    /** The admin has paid the money back. */
    public function refunded(EventRegistration $registration): JsonResponse
    {
        abort_unless($registration->refund_needed && ! $registration->refunded_at, 422, 'No refund is due for this registration.');
        $registration->forceFill(['refunded_at' => now()])->save();

        return $this->done($registration);
    }

    private function done(EventRegistration $registration): JsonResponse
    {
        return response()->json(EventController::presentRegistration($registration->fresh('user')));
    }
}
