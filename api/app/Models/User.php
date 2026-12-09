<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'phone', 'gender', 'birthday', 'password', 'plan', 'ic_number', 'has_played', 'positions', 'played_tournament', 'other_club_experience', 'join_reason', 'ready_training', 'ready_tournament', 'agreed_rules'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /** Same as the database defaults, so a freshly created model is already correct in memory. */
    protected $attributes = ['role' => 'member', 'status' => 'pending_payment'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'birthday' => 'date:Y-m-d',
            'positions' => 'array',
            'has_played' => 'boolean', 'played_tournament' => 'boolean', 'ready_training' => 'boolean', 'ready_tournament' => 'boolean', 'agreed_rules' => 'boolean',
            'membership_starts_at' => 'date:Y-m-d',
            'membership_ends_at' => 'date:Y-m-d',
        ];
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    /** The stored status, except that an active membership past its end date reads as "expired". */
    public function effectiveStatus(): string
    {
        if ($this->status === 'active' && $this->membership_ends_at && $this->membership_ends_at->lt(today())) {
            return 'expired';
        }

        return $this->status;
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }
}
