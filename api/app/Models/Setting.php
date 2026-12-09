<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Simple key/value store for club-wide settings (payment QR, bank details). */
class Setting extends Model
{
    public $incrementing = false;

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    protected $guarded = [];

    public static function get(string $key): ?string
    {
        return static::find($key)?->value;
    }

    /** Current yearly membership price in RM (admin-editable, falls back to config/plans.php). */
    public static function membershipPrice(): float
    {
        $v = static::get('membership_price');

        return $v !== null && $v !== '' ? (float) $v : (float) config('plans.yearly.price');
    }

    public static function put(string $key, ?string $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }
}
