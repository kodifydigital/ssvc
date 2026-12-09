<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('events', function (Blueprint $table) {
            $table->id();
            $table->string('title', 150);
            $table->text('description')->nullable();
            $table->string('venue', 150);
            $table->dateTime('starts_at')->index();
            $table->dateTime('payment_deadline');
            $table->unsignedInteger('capacity');
            $table->decimal('fee', 8, 2)->default(0);
            $table->string('status', 20)->default('published'); // published | cancelled
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('event_registrations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // reserved (spot held, awaiting payment) | payment_submitted | confirmed | waitlisted | cancelled
            $table->string('status', 20)->index();
            $table->decimal('amount', 8, 2)->default(0);
            $table->dateTime('pay_by')->nullable();
            $table->dateTime('waitlisted_at')->nullable();
            $table->boolean('lapsed')->default(false); // lost the spot by not paying in time: goes behind everyone else
            $table->string('reference')->nullable();
            $table->string('proof_path')->nullable();
            $table->string('note')->nullable();
            $table->boolean('refund_needed')->default(false);
            $table->dateTime('refunded_at')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->dateTime('reviewed_at')->nullable();
            $table->timestamps();
            $table->unique(['event_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_registrations');
        Schema::dropIfExists('events');
    }
};
