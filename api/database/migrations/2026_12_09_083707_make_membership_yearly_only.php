<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** SSVC only sells the yearly membership: move any users created on the old multi-plan setup. */
    public function up(): void
    {
        DB::table('users')->whereNotNull('plan')->update(['plan' => 'yearly']);
        DB::table('payments')->update(['plan' => 'yearly']);
    }

    public function down(): void
    {
        // Old plan values are not recoverable.
    }
};
