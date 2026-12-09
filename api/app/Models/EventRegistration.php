<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class EventRegistration extends Model
{
    /** Statuses that occupy one of the event's places. */
    public const HOLDING = ['reserved', 'payment_submitted', 'confirmed'];

    // Only ever filled by our own service code, never directly from request input.
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2', 'pay_by' => 'datetime', 'waitlisted_at' => 'datetime', 'refunded_at' => 'datetime',
            'reviewed_at' => 'datetime', 'lapsed' => 'boolean', 'refund_needed' => 'boolean',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function proofUrl(): ?string
    {
        return $this->proof_path ? Storage::disk('public')->url($this->proof_path) : null;
    }

    public function isPaid(): bool
    {
        return in_array($this->status, ['payment_submitted', 'confirmed'], true);
    }
}
