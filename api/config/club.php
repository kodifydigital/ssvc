<?php

return [
    'name' => 'SSVC',
    'full_name' => 'Shrimp Spikers Volleyball Club',

    // Where links in emails point (the React site).
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),

    // Event payment rule: pay before this time on the day before the event.
    'event_deadline_hour' => 17,

    // After the deadline, a member who gets a freed-up spot has this many hours to pay (never past the event start).
    'promotion_window_hours' => 3,
];
