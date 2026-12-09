<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Payment deadlines and the event waiting list. Production needs the scheduler running (see README).
Schedule::command('events:sync')->everyFiveMinutes();
