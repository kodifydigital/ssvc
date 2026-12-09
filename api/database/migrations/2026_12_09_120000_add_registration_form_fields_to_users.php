<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Extra details collected by the SSVC registration form (mirrors the club's Google Form). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('ic_number', 12)->nullable()->unique();
            $table->boolean('has_played')->nullable();
            $table->json('positions')->nullable();
            $table->boolean('played_tournament')->nullable();
            $table->text('other_club_experience')->nullable();
            $table->text('join_reason')->nullable();
            $table->boolean('ready_training')->nullable();
            $table->boolean('ready_tournament')->nullable();
            $table->boolean('agreed_rules')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['ic_number']);
            $table->dropColumn(['ic_number', 'has_played', 'positions', 'played_tournament', 'other_club_experience', 'join_reason', 'ready_training', 'ready_tournament', 'agreed_rules']);
        });
    }
};
