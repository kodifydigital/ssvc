<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['title', 'description', 'venue', 'starts_at', 'payment_deadline', 'capacity', 'fee', 'status', 'created_by'])]
class Event extends Model
{
    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'payment_deadline' => 'datetime', 'fee' => 'decimal:2', 'capacity' => 'integer'];
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(EventRegistration::class);
    }

    /** Adds holding_count, confirmed_count, waitlist_count, review_count and refund_count. */
    public function scopeWithCounts(Builder $query): Builder
    {
        return $query->withCount([
            'registrations as holding_count' => fn ($q) => $q->whereIn('status', EventRegistration::HOLDING),
            'registrations as confirmed_count' => fn ($q) => $q->where('status', 'confirmed'),
            'registrations as waitlist_count' => fn ($q) => $q->where('status', 'waitlisted'),
            'registrations as review_count' => fn ($q) => $q->where('status', 'payment_submitted'),
            'registrations as refund_count' => fn ($q) => $q->where('refund_needed', true)->whereNull('refunded_at'),
        ]);
    }

    /** Payment is due the day before the event, at 5PM (club time). */
    public static function deadlineFor(Carbon $startsAt): Carbon
    {
        return $startsAt->copy()->subDay()->setTime((int) config('club.event_deadline_hour'), 0);
    }

    public function isOpen(): bool
    {
        return $this->status === 'published' && now()->lt($this->starts_at);
    }
}
