<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Change ADMIN_EMAIL / ADMIN_PASSWORD in .env before seeding a real server.
        $admin = User::firstOrNew(['email' => env('ADMIN_EMAIL', 'admin@spikeclub.my')]);
        $admin->forceFill([
            'name' => 'Club Admin',
            'password' => Hash::make(env('ADMIN_PASSWORD', 'admin12345')),
            'role' => 'admin',
            'status' => 'active',
        ])->save();
    }
}
