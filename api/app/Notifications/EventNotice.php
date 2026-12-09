<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** One notification type for everything event-related: stored in-app (the bell) and emailed. */
class EventNotice extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $kind, public string $title, public string $body, public ?int $eventId = null) {}

    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("[".config('club.name')."] {$this->title}")
            ->greeting("Hi {$notifiable->name},")
            ->line($this->body)
            ->action('Open events', rtrim(config('club.frontend_url'), '/').'/events');
    }

    public function toArray(object $notifiable): array
    {
        return ['kind' => $this->kind, 'title' => $this->title, 'body' => $this->body, 'event_id' => $this->eventId];
    }
}
