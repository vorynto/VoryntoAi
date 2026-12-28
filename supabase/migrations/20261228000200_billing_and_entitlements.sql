-- Plans, subscriptions, orders, invoices, usage. Money is integer minor units (paise/cents) throughout.

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9_-]{1,40}$'),
  name text not null check (length(trim(name)) between 2 and 60),
  description text not null default '',
  status text not null default 'active' check (status in ('active','archived')),
  visibility text not null default 'public' check (visibility in ('public','private')),
  is_recommended boolean not null default false,
  is_contact_sales boolean not null default false,
  trial_days int not null default 0 check (trial_days between 0 and 90),
  display_order int not null default 0,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger plans_touch before update on public.plans for each row execute function app.touch_updated_at();

-- A version is what a customer agreed to. Never edited after creation; changing a plan publishes a new one.
create table public.plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete restrict,
  version int not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (plan_id, version), unique (plan_id, id)
);
alter table public.plans add foreign key (id, current_version_id) references public.plan_versions (plan_id, id);
create table public.plan_prices (
  plan_version_id uuid not null references public.plan_versions (id) on delete restrict,
  billing_interval text not null check (billing_interval in ('monthly','quarterly','annual')),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor >= 0),
  primary key (plan_version_id, billing_interval, currency)
);
create table public.plan_entitlements (
  plan_version_id uuid not null references public.plan_versions (id) on delete restrict,
  feature_key text not null references public.features (key),
  is_unlimited boolean not null default false,
  limit_value bigint check (limit_value >= 0),
  primary key (plan_version_id, feature_key)
);
create trigger plan_versions_immutable before update or delete on public.plan_versions for each row execute function app.deny_mutation();
create trigger plan_prices_immutable before update or delete on public.plan_prices for each row execute function app.deny_mutation();
create trigger plan_entitlements_immutable before update or delete on public.plan_entitlements for each row execute function app.deny_mutation();

create table public.addons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  feature_key text not null references public.features (key),
  units bigint not null default 1 check (units > 0),       -- quota added per quantity (ignored for boolean features)
  billing text not null check (billing in ('recurring','one_time')),
  currency text not null default 'INR',
  amount_minor bigint not null check (amount_minor > 0),   -- per month if recurring, per pack if one_time
  status text not null default 'active' check (status in ('active','archived')),
  display_order int not null default 0
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  plan_version_id uuid not null references public.plan_versions (id),
  status text not null check (status in ('pending','trialing','active','past_due','grace_period','paused','suspended','cancelled','expired')),
  origin text not null check (origin in ('trial','purchase','assigned','complimentary')),
  billing_interval text not null check (billing_interval in ('monthly','quarterly','annual')),
  currency text not null default 'INR',
  amount_minor bigint not null check (amount_minor >= 0),  -- agreed plan price per interval, before add-ons and tax
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  trial_ends_at timestamptz,
  grace_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  scheduled_plan_version_id uuid references public.plan_versions (id),
  scheduled_interval text check (scheduled_interval in ('monthly','quarterly','annual')),
  scheduled_amount_minor bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (current_period_end > current_period_start)
);
-- One subscription row per tenant, ever; history is in subscription_events.
create unique index subscriptions_one_per_tenant on public.subscriptions (tenant_id);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function app.touch_updated_at();

create table public.subscription_events (
  id bigint generated always as identity primary key,
  tenant_id uuid not null, subscription_id uuid not null,
  event text not null, from_status text, to_status text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index subscription_events_tenant_idx on public.subscription_events (tenant_id, id desc);
create trigger subscription_events_immutable before update or delete on public.subscription_events for each row execute function app.deny_mutation();

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$'),
  percent_off int check (percent_off between 1 and 100),
  amount_off_minor bigint check (amount_off_minor > 0),
  currency text not null default 'INR',
  max_redemptions int check (max_redemptions > 0),
  valid_until timestamptz,
  plan_codes text[],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (num_nonnulls(percent_off, amount_off_minor) = 1)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  tenant_id uuid references public.tenants (id) on delete restrict,
  kind text not null check (kind in ('new','activate','renewal','change','addon')),
  status text not null default 'created' check (status in ('created','failed','paid','fulfilled','expired')),
  plan_version_id uuid references public.plan_versions (id),
  billing_interval text check (billing_interval in ('monthly','quarterly','annual')),
  addon_id uuid references public.addons (id),
  quantity int not null default 1 check (quantity between 1 and 1000),
  currency text not null,
  plan_amount_minor bigint,              -- recurring plan price being agreed to
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null check (total_minor >= 0),
  tax_breakdown jsonb not null default '{}',
  lines jsonb not null default '[]',
  coupon_id uuid references public.coupons (id),
  company jsonb not null default '{}',
  billing_details jsonb not null default '{}',
  provider text not null,
  provider_order_id text,
  paid_at timestamptz, fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, provider_order_id),
  check (total_minor = subtotal_minor - discount_minor + tax_minor),
  check (kind = 'new' or tenant_id is not null)
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_tenant_idx on public.orders (tenant_id, created_at desc);

create table public.coupon_redemptions (
  order_id uuid primary key references public.orders (id),
  coupon_id uuid not null references public.coupons (id),
  tenant_id uuid not null references public.tenants (id),
  created_at timestamptz not null default now()
);
create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  provider text not null,
  provider_payment_id text not null,
  status text not null check (status in ('captured','failed','amount_mismatch','duplicate')),
  amount_minor bigint not null, currency text not null,
  method text, failure_reason text,
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_id, status)
);
create index payments_order_idx on public.payments (order_id);

create table public.subscription_addons (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  addon_id uuid not null references public.addons (id),
  order_id uuid unique references public.orders (id),
  quantity int not null check (quantity > 0),
  billing text not null check (billing in ('recurring','one_time')),
  unit_amount_minor bigint not null,
  expires_at timestamptz,                -- one-time packs end when the quota window they top up ends
  cancelled_at timestamptz,              -- recurring: not renewed; stays effective until expires_at
  created_at timestamptz not null default now()
);
create index subscription_addons_tenant_idx on public.subscription_addons (tenant_id);

create table app.invoice_counters (series text primary key, last_number int not null);
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  order_id uuid not null unique references public.orders (id) on delete restrict,
  currency text not null,
  subtotal_minor bigint not null, discount_minor bigint not null, tax_minor bigint not null, total_minor bigint not null,
  tax_breakdown jsonb not null default '{}',
  lines jsonb not null,
  seller jsonb not null, buyer jsonb not null,
  issued_at timestamptz not null default now()
);
create index invoices_tenant_idx on public.invoices (tenant_id, issued_at desc);
create trigger invoices_immutable before update or delete on public.invoices for each row execute function app.deny_mutation();

create table public.billing_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null, event_id text not null, event_type text not null,
  payload jsonb not null,
  status text not null default 'received' check (status in ('received','processed','ignored','failed')),
  attempts int not null default 0, error text,
  received_at timestamptz not null default now(), processed_at timestamptz,
  unique (provider, event_id)
);

create table public.tenant_provisioning_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  tenant_id uuid references public.tenants (id),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','needs_attention')),
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(), completed_at timestamptz
);
create index provisioning_jobs_due on public.tenant_provisioning_jobs (next_attempt_at) where status in ('pending','failed');

-- ---------------------------------------------------------------- entitlement overrides (enterprise / goodwill)
create table public.entitlement_overrides (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  feature_key text not null references public.features (key),
  is_enabled boolean not null default true,
  is_unlimited boolean not null default false,
  limit_value bigint check (limit_value >= 0),
  reason text not null,
  expires_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, feature_key)
);

-- ---------------------------------------------------------------- usage
create table public.usage_counters (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  feature_key text not null references public.features (key),
  period_start timestamptz not null,
  consumed bigint not null default 0 check (consumed >= 0),
  reserved bigint not null default 0 check (reserved >= 0),
  primary key (tenant_id, feature_key, period_start)
);
create table public.usage_reservations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  feature_key text not null references public.features (key),
  period_start timestamptz not null,
  amount bigint not null check (amount > 0),
  consumed_amount bigint,
  status text not null default 'reserved' check (status in ('reserved','consumed','released','expired')),
  idempotency_key text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(), settled_at timestamptz,
  unique (tenant_id, idempotency_key)
);
create index usage_reservations_open on public.usage_reservations (expires_at) where status = 'reserved';
create table public.usage_ledger (
  id bigint generated always as identity primary key,
  tenant_id uuid not null, feature_key text not null, reservation_id uuid,
  event text not null check (event in ('reserved','consumed','released','expired')),
  amount bigint not null, period_start timestamptz not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index usage_ledger_tenant_idx on public.usage_ledger (tenant_id, id desc);
create trigger usage_ledger_immutable before update or delete on public.usage_ledger for each row execute function app.deny_mutation();
