-- SSVC database (Neon Postgres). The API also runs this automatically (see server/db.js), so it is safe to re-run.
create table if not exists users (
  id serial primary key,
  clerk_id text unique not null,
  name text not null,
  email text unique not null,
  phone text,
  gender text,
  birthday date,
  role text not null default 'member',
  plan text,
  status text not null default 'pending_payment',
  membership_starts_at date,
  membership_ends_at date,
  ic_number text unique,
  has_played boolean,
  positions jsonb not null default '[]',
  played_tournament boolean,
  other_club_experience text,
  join_reason text,
  ready_training boolean,
  ready_tournament boolean,
  agreed_rules boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists payments (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  plan text not null default 'yearly',
  amount numeric(10,2) not null,
  status text not null default 'pending',
  note text,
  reviewed_by int,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists settings (key text primary key, value text);
create table if not exists events (
  id serial primary key,
  title text not null,
  description text,
  venue text not null,
  starts_at timestamptz not null,
  payment_deadline timestamptz not null,
  capacity int not null,
  fee numeric(10,2) not null default 0,
  status text not null default 'published',
  created_by int,
  created_at timestamptz not null default now()
);
create table if not exists event_registrations (
  id serial primary key,
  event_id int not null references events(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  status text not null,
  amount numeric(10,2) not null default 0,
  pay_by timestamptz,
  waitlisted_at timestamptz,
  lapsed boolean not null default false,
  reference text,
  note text,
  refund_needed boolean not null default false,
  refunded_at timestamptz,
  reviewed_by int,
  reviewed_at timestamptz,
  unique (event_id, user_id)
);
create table if not exists notifications (
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  event_id int,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on notifications (user_id, id desc);

create table if not exists push_subscriptions (
  id bigserial primary key,
  user_id int not null references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on push_subscriptions (user_id);

alter table event_registrations add column if not exists reminded_at timestamptz;

-- Membership numbers: SSVC0001, SSVC0002, ... given when the admin approves a member (kept for life, even on renewal).
create sequence if not exists member_no_seq;
alter table users add column if not exists member_no int unique;
update users u set member_no = (select coalesce(max(member_no), 0) from users) + s.rn
  from (select id, row_number() over (order by id) rn from users where role = 'member' and status = 'active' and member_no is null) s
  where u.id = s.id;
select setval('member_no_seq', (select coalesce(max(member_no), 0) from users) + 1, false);

create table if not exists admins (
  email text primary key,
  added_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Who approved the membership (name kept as text so the record survives if that admin is later removed).
alter table users add column if not exists approved_by int;
alter table users add column if not exists approved_by_name text;
alter table users add column if not exists approved_by_email text;
alter table users add column if not exists approved_at timestamptz;
update users u set approved_by = p.reviewed_by, approved_at = p.reviewed_at, approved_by_name = a.name, approved_by_email = a.email
  from (select distinct on (user_id) user_id, reviewed_by, reviewed_at from payments where status = 'approved' and reviewed_by is not null order by user_id, id desc) p
  join users a on a.id = p.reviewed_by
  where u.id = p.user_id and u.status = 'active' and u.approved_by is null;

-- Attendance: null = not marked yet, true = came, false = did not come (only for confirmed places, marked by an admin).
alter table event_registrations add column if not exists attended boolean;

-- Renewal reminders: remember which membership end date each notice was sent for, so every notice goes out once.
alter table users add column if not exists renewal_notice_for date;
alter table users add column if not exists expired_notice_for date;

-- Announcements an admin sent to members (also stored as a notification for each member).
create table if not exists announcements (
  id serial primary key,
  title text not null,
  body text not null,
  audience text not null default 'all',
  sent_by_name text,
  sent_by_email text,
  recipients int not null default 0,
  devices int not null default 0,
  created_at timestamptz not null default now()
);

-- Activity log: what each admin did. Names are copied in so the record survives if an admin is removed.
create table if not exists admin_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  admin_id int,
  admin_name text,
  admin_email text not null,
  action text not null,
  target text,
  detail text
);
create index if not exists admin_log_at_idx on admin_log (id desc);

-- Club money that does not come from members: sponsorship received and money spent on things the club needs.
create table if not exists ledger (
  id serial primary key,
  kind text not null check (kind in ('sponsorship', 'expense')),
  entry_date date not null,
  title text not null,
  category text,
  amount numeric(12,2) not null check (amount > 0),
  note text,
  created_by_name text,
  created_by_email text,
  created_at timestamptz not null default now()
);
create index if not exists ledger_date_idx on ledger (entry_date desc, id desc);

-- PDPA consent: which version of the Privacy Policy / Terms the member agreed to, and when.
alter table users add column if not exists consent_version text;
alter table users add column if not exists consent_at timestamptz;

-- Defence in depth: row level security is on for every table with no policies, so any database role other than the app's own
-- owner role (for example a read-only role or a database "Data API") can read and change nothing. The app itself connects
-- from the server only, as the owner role, and enforces who may see what in its API.
alter table users enable row level security;
alter table payments enable row level security;
alter table settings enable row level security;
alter table events enable row level security;
alter table event_registrations enable row level security;
alter table notifications enable row level security;
alter table push_subscriptions enable row level security;
alter table admins enable row level security;
alter table announcements enable row level security;
alter table admin_log enable row level security;
alter table ledger enable row level security;

-- Rate limiting: one counter per (who, kind of request, minute).
create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);
alter table rate_limits enable row level security;
