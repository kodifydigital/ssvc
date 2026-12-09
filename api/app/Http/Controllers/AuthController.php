<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** Playing positions offered by the registration form. */
    public const POSITIONS = ['Setter', 'Outside Hitter (Open)', 'Opposite Hitter', 'Middle Blocker', 'Libero', 'Belum mempunyai posisi / Beginner'];

    public function register(Request $request): JsonResponse
    {
        // The form asks for the name in capitals, and the IC number may be typed with dashes.
        $request->merge([
            'name' => is_string($request->name) ? mb_strtoupper(trim($request->name)) : $request->name,
            'ic_number' => is_string($request->ic_number) ? preg_replace('/\D/', '', $request->ic_number) : $request->ic_number,
        ]);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'ic_number' => ['required', 'digits:12', 'unique:users,ic_number'],
            'has_played' => ['required', 'boolean'],
            'positions' => ['required', 'array', 'min:1'],
            'positions.*' => ['string', Rule::in(self::POSITIONS)],
            'played_tournament' => ['required', 'boolean'],
            'other_club_experience' => ['required', 'string', 'max:500'],
            'join_reason' => ['required', 'string', 'max:500'],
            'ready_training' => ['required', 'boolean'],
            'ready_tournament' => ['required', 'boolean'],
            'agreed_rules' => ['accepted'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'phone' => ['required', 'regex:/^\+?[0-9 \-]{9,15}$/'],
            'gender' => ['required', Rule::in(['Male', 'Female'])],
            'birthday' => ['required', 'date', 'before:today'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = User::create($data + ['plan' => 'yearly', 'agreed_rules' => true]); // SSVC has a single yearly membership

        return response()->json(['user' => $this->present($user), 'token' => $user->createToken('web')->plainTextToken], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required']]);
        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['email' => 'Wrong email or password.']);
        }

        return response()->json(['user' => $this->present($user), 'token' => $user->createToken('web')->plainTextToken]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $this->present($request->user())]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['ok' => true]);
    }

    public function present(User $u): array
    {
        $latest = $u->payments()->latest('id')->first();

        return [
            'id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'phone' => $u->phone,
            'gender' => $u->gender, 'birthday' => $u->birthday?->toDateString(), 'role' => $u->role,
            'plan' => $u->plan, 'status' => $u->effectiveStatus(),
            'ic_number' => $u->ic_number, 'has_played' => $u->has_played, 'positions' => $u->positions ?? [], 'played_tournament' => $u->played_tournament,
            'other_club_experience' => $u->other_club_experience, 'join_reason' => $u->join_reason,
            'ready_training' => $u->ready_training, 'ready_tournament' => $u->ready_tournament,
            'membership_starts_at' => $u->membership_starts_at?->toDateString(),
            'membership_ends_at' => $u->membership_ends_at?->toDateString(),
            'payment' => $latest ? ['reference' => $latest->reference, 'proof_url' => $latest->proofUrl(), 'note' => $latest->note, 'status' => $latest->status] : null,
        ];
    }
}
