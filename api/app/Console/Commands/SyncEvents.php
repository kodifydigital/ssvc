<?php

namespace App\Console\Commands;

use App\Models\Event;
use App\Services\EventRegistrations;
use Illuminate\Console\Command;

class SyncEvents extends Command
{
    protected $signature = 'events:sync';

    protected $description = 'Apply payment deadlines and promote the waiting list for upcoming events';

    public function handle(EventRegistrations $registrations): int
    {
        Event::where('status', 'published')->where('starts_at', '>', now())->each(fn (Event $event) => $registrations->sync($event));
        $this->info('Events synced.');

        return self::SUCCESS;
    }
}
