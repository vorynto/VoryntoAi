-- Refunds and credit notes. A refund is asked for by staff, sent to the payment gateway by the website, and finished only when the gateway says so.
insert into public.platform_role_permissions (role, permission) values ('finance_admin', 'finance.refund') on conflict do nothing;

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  tenant_id uuid references public.tenants (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null,
  reason text not null default '' check (length(reason) <= 300),
  status text not null default 'requested' check (status in ('requested', 'processing', 'done', 'failed')),
  provider text not null,
  provider_refund_id text,
  failure text check (length(failure) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (provider, provider_refund_id)
);
create index refunds_payment_idx on public.refunds (payment_id);
create index refunds_order_idx on public.refunds (order_id);
create index refunds_tenant_idx on public.refunds (tenant_id, created_at desc);
create index refunds_created_by_idx on public.refunds (created_by);
alter table public.refunds enable row level security;
revoke all on public.refunds from anon, authenticated;
grant select on public.refunds to authenticated;
create policy refunds_read on public.refunds for select to authenticated using ((select app.platform_can('finance.view')));

create table public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  refund_id uuid not null unique references public.refunds (id) on delete restrict,
  invoice_number text not null,
  invoice_date timestamptz not null,
  currency text not null,
  taxable_minor bigint not null,
  tax_minor bigint not null,
  total_minor bigint not null,
  tax_breakdown jsonb not null default '{}',
  seller jsonb not null,
  buyer jsonb not null,
  issued_at timestamptz not null default now()
);
create index credit_notes_tenant_idx on public.credit_notes (tenant_id, issued_at desc);
create index credit_notes_invoice_idx on public.credit_notes (invoice_id);
alter table public.credit_notes enable row level security;
revoke all on public.credit_notes from anon, authenticated;
grant select on public.credit_notes to authenticated;
create policy credit_notes_read on public.credit_notes for select to authenticated using (app.can(tenant_id, 'billing.view') or (select app.platform_can('finance.view')));
create trigger credit_notes_immutable before update or delete on public.credit_notes for each row execute function app.deny_mutation();

-- Reverses part of an invoice. The last refund takes whatever is left, so the parts always add up to the invoice.
create function app.issue_credit_note(r public.refunds) returns void language plpgsql security definer set search_path = '' as $$
declare i public.invoices; v_ist timestamp := now() at time zone 'Asia/Kolkata'; v_fy int; v_series text; v_n int; v_total bigint; v_tax bigint; v_before bigint; v_half bigint; b jsonb;
begin
  select * into i from public.invoices where order_id = r.order_id for share;
  if not found or exists (select 1 from public.credit_notes where refund_id = r.id) then return; end if;
  select coalesce(sum(total_minor), 0), coalesce(sum(tax_minor), 0) into v_total, v_before from public.credit_notes where invoice_id = i.id;
  if v_total + r.amount_minor > i.total_minor then return; end if;
  v_tax := case when v_total + r.amount_minor = i.total_minor then i.tax_minor - v_before else round(r.amount_minor::numeric * i.tax_minor / i.total_minor)::bigint end;
  if i.tax_breakdown ? 'cgst_minor' then v_tax := round(v_tax / 2.0)::bigint * 2; end if; -- both halves are always equal
  v_half := v_tax / 2;
  b := jsonb_build_object('rate_bps', i.tax_breakdown -> 'rate_bps') || case when i.tax_breakdown ? 'igst_minor' then jsonb_build_object('igst_minor', v_tax)
    when i.tax_breakdown ? 'cgst_minor' then jsonb_build_object('cgst_minor', v_half, 'sgst_minor', v_tax - v_half) else '{}' end;
  v_fy := extract(year from v_ist)::int - case when extract(month from v_ist) < 4 then 1 else 0 end;
  -- "CN" keeps these in a series of their own. At most 16 characters, which is the limit for GST documents.
  v_series := 'CN/' || lpad((v_fy % 100)::text, 2, '0') || lpad(((v_fy + 1) % 100)::text, 2, '0');
  insert into app.invoice_counters as c (series, last_number) values (v_series, 1)
    on conflict (series) do update set last_number = c.last_number + 1 returning last_number into v_n;
  insert into public.credit_notes (number, tenant_id, invoice_id, refund_id, invoice_number, invoice_date, currency, taxable_minor, tax_minor, total_minor, tax_breakdown, seller, buyer)
    values (v_series || '/' || lpad(v_n::text, 5, '0'), i.tenant_id, i.id, r.id, i.number, i.issued_at, i.currency, r.amount_minor - v_tax, v_tax, r.amount_minor, b, i.seller, i.buyer);
end $$;

-- p_refund is made by the page, so pressing the button twice asks for one refund.
create function public.admin_request_refund(p_refund uuid, p_payment uuid, p_amount bigint, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.payments; o public.orders; v_gone bigint; v_id uuid;
begin
  perform app.require_platform('finance.refund');
  select * into p from public.payments where id = p_payment for update;
  if not found or p_refund is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select id into v_id from public.refunds where id = p_refund and payment_id = p.id;
  if found then return v_id; end if;
  if length(trim(coalesce(p_reason, ''))) not between 3 and 300 then raise exception 'REASON_REQUIRED'; end if;
  if p.status = 'failed' then raise exception 'NOT_REFUNDABLE'; end if;
  select coalesce(sum(amount_minor), 0) into v_gone from public.refunds where payment_id = p.id and status <> 'failed';
  if p_amount is null or p_amount <= 0 or v_gone + p_amount > p.amount_minor then raise exception 'REFUND_TOO_MUCH'; end if;
  select * into o from public.orders where id = p.order_id;
  insert into public.refunds (id, payment_id, order_id, tenant_id, amount_minor, currency, reason, provider, created_by)
    values (p_refund, p.id, p.order_id, coalesce(o.tenant_id, (select tenant_id from public.invoices where order_id = o.id)), p_amount, p.currency, trim(p_reason), p.provider, auth.uid());
  perform app.audit(o.tenant_id, 'refund.requested', 'refund', p_refund::text, jsonb_build_object('payment', p.provider_payment_id, 'amount_minor', p_amount, 'reason', trim(p_reason)), 'platform_staff');
  return p_refund;
end $$;

-- What the gateway says about a refund. Safe to repeat. p_refund is empty for a refund made in the gateway's own dashboard.
create function public.record_refund(p_provider text, p_provider_payment_id text, p_provider_refund_id text, p_refund uuid, p_amount bigint, p_currency text, p_status text, p_failure text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.payments; r public.refunds; o public.orders; v_to text;
begin
  if p_status not in ('processing', 'done', 'failed') then raise exception 'INVALID_STATUS'; end if;
  select * into p from public.payments where provider = p_provider and provider_payment_id = p_provider_payment_id and status <> 'failed' limit 1 for update;
  if not found then return 'unknown_payment'; end if;
  select * into r from public.refunds where provider = p_provider and provider_refund_id = p_provider_refund_id for update;
  if not found and p_refund is not null then select * into r from public.refunds where id = p_refund and payment_id = p.id and provider_refund_id is null for update; end if;
  select * into o from public.orders where id = p.order_id;
  if r.id is null then
    if p_provider_refund_id is null or p_status = 'failed' then return 'ignored'; end if;
    insert into public.refunds (payment_id, order_id, tenant_id, amount_minor, currency, reason, provider, provider_refund_id, status)
      values (p.id, p.order_id, coalesce(o.tenant_id, (select tenant_id from public.invoices where order_id = o.id)), p_amount, upper(p_currency), 'Made in the payment gateway', p_provider, p_provider_refund_id, 'processing') returning * into r;
  end if;
  if r.status in ('done', 'failed') then return 'already_recorded'; end if;
  if p_status <> 'failed' and (p_amount <> r.amount_minor or upper(p_currency) <> r.currency) then
    update public.refunds set failure = 'The gateway reported a different amount. Check its dashboard.' where id = r.id;
    perform app.audit(o.tenant_id, 'refund.amount_mismatch', 'refund', r.id::text, jsonb_build_object('asked', r.amount_minor, 'reported', p_amount)); return 'amount_mismatch';
  end if;
  update public.refunds set status = p_status, provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id), failure = left(p_failure, 500), done_at = case when p_status = 'done' then now() end where id = r.id returning * into r;
  if p_status = 'processing' then return 'recorded'; end if;
  perform app.audit(o.tenant_id, 'refund.' || p_status, 'refund', r.id::text, jsonb_build_object('amount_minor', r.amount_minor));
  if p_status = 'done' then
    if p.status = 'captured' then perform app.issue_credit_note(r); end if;
    select email into v_to from auth.users where id = o.user_id;
    if v_to is not null then perform app.enqueue_email('refund:' || r.id, v_to, 'refund_done', jsonb_build_object('amount_minor', r.amount_minor, 'currency', r.currency,
      'number', (select number from public.credit_notes where refund_id = r.id), 'slug', (select slug from public.tenants where id = r.tenant_id))); end if;
  end if;
  return 'recorded';
end $$;

do $do$
declare f text := 'public.admin_dashboard()'; v text := replace(pg_get_functiondef(f::regprocedure), chr(13), ''); a text := $x$(select count(*) from public.payments where status in ('duplicate','amount_mismatch'))$x$;
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then raise exception 'unexpected %', f; end if;
  execute replace(v, a, $x$(select count(*) from public.payments p where p.status in ('duplicate','amount_mismatch') and p.amount_minor > (select coalesce(sum(r.amount_minor), 0) from public.refunds r where r.payment_id = p.id and r.status <> 'failed')),
    'refunded_30d_minor', (select coalesce(sum(amount_minor), 0) from public.refunds where status = 'done' and currency = 'INR' and done_at > now() - interval '30 days')$x$);
end $do$;

revoke all on function app.issue_credit_note(public.refunds), public.admin_request_refund(uuid, uuid, bigint, text), public.record_refund(text, text, text, uuid, bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_request_refund(uuid, uuid, bigint, text) to authenticated;
grant execute on function public.record_refund(text, text, text, uuid, bigint, text, text, text) to service_role;
