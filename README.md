# SSVC: Shrimp Spikers Volleyball Club

- `api/`: Laravel 13 REST API (Sanctum tokens). Members, payments, events, notifications.
- `web/`: React + Vite + Tailwind. Member site at `/`, admin console at `/admin`.

## Run locally

```powershell
# API (terminal 1)
cd api
copy .env.example .env      # skip if .env already exists
php artisan key:generate
php artisan migrate --seed  # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
php artisan storage:link    # receipt and QR uploads
php artisan serve           # http://localhost:8000

# Web (terminal 2)
cd web
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :8000)
```

Dev admin login: `admin@spikeclub.my` / `admin12345` at `/admin/login`. Change `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `api/.env` before seeding anywhere real.

Tests: `cd api && php artisan test`

## Membership

- One membership: **yearly**. The price starts at RM50 (`api/config/plans.php`); the admin changes it any time under **Payment settings**. New payments use the new price, past payments keep theirs.
- **Registration form** (3 steps, mirrors the club's Google Form): *Maklumat Peribadi* (email, full name in capitals, IC number, date of birth, phone / WhatsApp, gender), *Maklumat Sukan* (played before, preferred positions, tournaments, other clubs) and *Maklumat Keahlian* (reason for joining, ready for training and tournaments, agree to club rules, password). The IC number must be unique, and the member must agree to the club rules. Admins see every answer under **All members → Details**. Members registered before this form existed have no IC number or answers.
- Signing up does **not** force payment. A new member is *Unpaid* and can pay now or later from their status page. Until the admin approves their payment, the member cannot see or join events.
- To pay, the member scans the bank QR, then **sends the receipt to the club on WhatsApp** (there is no receipt upload on the site) and taps "I have paid and sent my receipt". The admin checks the WhatsApp message, then approves. The admin can also approve any unpaid member directly from **All members**.
- The 12 months run **from the day the member paid**, so each member has their own expiry date. After that date the member shows as **Expired** and can renew from their status page.
- Admin sets the QR image, bank name, account name, a note, the price and **two WhatsApp links** (label + wa.me / wa.link / chat.whatsapp.com URL) under **Payment settings**. The links appear on the registration payment page and on event payment cards.

## Events

Admin creates an event (name, date and time, venue, number of places, fee, details). **Every registered member gets a notification** (bell in the site, plus an email).

Member rules:

- Only members with an active membership on the event day can join.
- Each member chooses **"I'm joining"** or **"Not joining"**.
- Joining takes a place if one is free (status *reserved*). If the event is full they join the **waiting list**.
- A reserved member must pay by **5PM the day before the event**, send the receipt on WhatsApp and tap the button. The admin then checks it and confirms it. Free events are confirmed straight away.
- **Not paid by the deadline:** the place goes to the waiting list and the member goes to the **back of the list**, behind everyone who was waiting and behind people who join later. The next person on the list is offered the place.
- After the deadline, a freed place is held for the next person for `promotion_window_hours` (default 3, never past the event start). Change it in `api/config/club.php`.
- A member who leaves after paying is flagged for a **refund**; the admin marks it as refunded after paying them back. Cancelling an event notifies everyone who signed up.
- Admin can edit an event (date and fee are locked once members have signed up), raise the number of places (the waiting list moves up), remove a participant, and approve or reject event payments.

### Needed in production

| What | Why |
| --- | --- |
| Run the scheduler every minute: `* * * * * cd /path/to/api && php artisan schedule:run` | Applies deadlines and moves the waiting list (`events:sync` runs every 5 minutes). The site also applies the rules whenever someone opens or acts on an event. |
| Real mail settings (`MAIL_*` in `api/.env`) | Emails are written to `storage/logs/laravel.log` until you set SMTP. |
| `APP_URL` and `FRONTEND_URL` | `APP_URL` is the public API address (QR and receipt links). `FRONTEND_URL` is where the links in emails point. |
| `APP_TIMEZONE=Asia/Kuala_Lumpur` (already set) | The 5PM deadline is club time. |
| Queue worker for big member lists | `QUEUE_CONNECTION=sync` sends emails during the request. For hundreds of members set it to `database` and run `php artisan queue:work`. |

## MySQL (XAMPP)

Create a database (e.g. `ssvc`), then in `api/.env` set `DB_CONNECTION=mysql`, `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE=ssvc`, `DB_USERNAME=root`, `DB_PASSWORD=` and run `php artisan migrate --seed`.
