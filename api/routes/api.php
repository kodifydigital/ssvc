<?php

use App\Http\Controllers\Admin\EventController as AdminEventController;
use App\Http\Controllers\Admin\MemberController;
use App\Http\Controllers\Admin\RegistrationController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\EventController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\SettingController;
use Illuminate\Support\Facades\Route;

Route::get('/plans', fn () => response()->json(config('plans')));
Route::get('/payment-settings', [SettingController::class, 'show']);

Route::middleware('throttle:10,1')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/payments', [PaymentController::class, 'store']);

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read', [NotificationController::class, 'readAll']);

    Route::get('/events', [EventController::class, 'index']);
    Route::post('/events/{event}/join', [EventController::class, 'join']);
    Route::post('/events/{event}/leave', [EventController::class, 'leave']);
    Route::post('/events/{event}/pay', [EventController::class, 'pay']);

    Route::prefix('admin')->middleware('admin')->group(function () {
        Route::post('/settings', [SettingController::class, 'update']);
        Route::get('/stats', [MemberController::class, 'stats']);
        Route::get('/members', [MemberController::class, 'index']);
        Route::post('/members/{member}/approve', [MemberController::class, 'approve']);
        Route::post('/members/{member}/reject', [MemberController::class, 'reject']);

        Route::get('/events', [AdminEventController::class, 'index']);
        Route::post('/events', [AdminEventController::class, 'store']);
        Route::put('/events/{event}', [AdminEventController::class, 'update']);
        Route::post('/events/{event}/cancel', [AdminEventController::class, 'cancel']);
        Route::get('/events/{event}/registrations', [AdminEventController::class, 'registrations']);
        Route::post('/registrations/{registration}/approve', [RegistrationController::class, 'approve']);
        Route::post('/registrations/{registration}/reject', [RegistrationController::class, 'reject']);
        Route::post('/registrations/{registration}/remove', [RegistrationController::class, 'remove']);
        Route::post('/registrations/{registration}/refunded', [RegistrationController::class, 'refunded']);
    });
});
