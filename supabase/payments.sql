-- ============================================================
-- JengaNasi platform payments, commission, and vendor settlements
--
-- Money model:
--   Customers pay the platform's receiving account (M-Pesa, Mixx,
--   Airtel Money, HaloPesa, or bank). The platform keeps the vendor's
--   commission and pays the vendor the net amount after delivery.
--   Cash on delivery remains available; the vendor collects the cash
--   and owes the platform its commission.
--
-- This file is safe to run more than once in the Supabase SQL editor.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Receiving accounts managed by the administrator
-- ------------------------------------------------------------
create table if not exists public.payment_accounts (
  id uuid primary key default gen_random_uuid(),
  method text not null unique,
  label text not null,
  account_name text,
  account_number text,
  instructions text,
  active boolean not null default false,
  collects_to_platform boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.payment_accounts add column if not exists method text;
alter table public.payment_accounts add column if not exists label text;
alter table public.payment_accounts add column if not exists account_name text;
alter table public.payment_accounts add column if not exists account_number text;
alter table public.payment_accounts add column if not exists instructions text;
alter table public.payment_accounts add column if not exists active boolean not null default false;
alter table public.payment_accounts add column if not exists collects_to_platform boolean not null default true;
alter table public.payment_accounts add column if not exists sort_order integer not null default 0;
alter table public.payment_accounts add column if not exists updated_at timestamptz not null default now();

create unique index if not exists payment_accounts_method_key
  on public.payment_accounts (method);

alter table public.payment_accounts enable row level security;

drop policy if exists "Active payment methods are public" on public.payment_accounts;
create policy "Active payment methods are public"
  on public.payment_accounts for select
  to anon, authenticated
  using (active = true);

drop policy if exists "Admins can view all payment methods" on public.payment_accounts;
create policy "Admins can view all payment methods"
  on public.payment_accounts for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can add payment methods" on public.payment_accounts;
create policy "Admins can add payment methods"
  on public.payment_accounts for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update payment methods" on public.payment_accounts;
create policy "Admins can update payment methods"
  on public.payment_accounts for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete payment methods" on public.payment_accounts;
create policy "Admins can delete payment methods"
  on public.payment_accounts for delete
  to authenticated
  using (public.is_admin());

revoke all on public.payment_accounts from anon;
grant select on public.payment_accounts to anon, authenticated;
grant insert, update, delete on public.payment_accounts to authenticated;
grant all on public.payment_accounts to service_role;

-- Seed the methods once. Existing rows are never overwritten, so an
-- administrator's account numbers survive future runs of this file.
insert into public.payment_accounts
  (method, label, account_name, account_number, instructions, active, collects_to_platform, sort_order)
values
  ('cash_on_delivery', 'Cash on delivery', null, null,
   'Pay the vendor in cash when your order is delivered. JengaNasi commission is settled separately.',
   true, false, 0),
  ('mpesa', 'M-Pesa', null, null,
   'Send the order total to the JengaNasi M-Pesa number shown at checkout, then submit the transaction reference in My Account.',
   false, true, 10),
  ('tigopesa', 'Mixx by Yas (Tigo Pesa)', null, null,
   'Send the order total to the JengaNasi Mixx number shown at checkout, then submit the transaction reference in My Account.',
   false, true, 20),
  ('airtel', 'Airtel Money', null, null,
   'Send the order total to the JengaNasi Airtel Money number shown at checkout, then submit the transaction reference in My Account.',
   false, true, 30),
  ('halopesa', 'HaloPesa', null, null,
   'Send the order total to the JengaNasi HaloPesa number shown at checkout, then submit the transaction reference in My Account.',
   false, true, 40),
  ('bank_transfer', 'Bank transfer', null, null,
   'Transfer the order total to the JengaNasi bank account shown at checkout, then submit the transfer reference in My Account.',
   false, true, 50)
on conflict (method) do nothing;

-- ------------------------------------------------------------
-- 2. Vendor payout details
-- ------------------------------------------------------------
alter table public.vendors add column if not exists payout_method text;
alter table public.vendors add column if not exists payout_account_name text;
alter table public.vendors add column if not exists payout_account_number text;
alter table public.vendors add column if not exists payout_bank text;
alter table public.vendors add column if not exists payout_updated_at timestamptz;

update public.vendors
set commission_rate = greatest(0, least(100, coalesce(commission_rate, 10)))
where commission_rate is null or commission_rate < 0 or commission_rate > 100;

alter table public.vendors alter column commission_rate set default 10;

-- ------------------------------------------------------------
-- 3. Order commission and payout snapshots
-- ------------------------------------------------------------
alter table public.orders add column if not exists commission_rate numeric not null default 10;
alter table public.orders add column if not exists commission_amount numeric not null default 0;
alter table public.orders add column if not exists vendor_payable numeric not null default 0;
alter table public.orders add column if not exists payout jsonb not null default '{"status":"unpaid"}'::jsonb;
alter table public.orders add column if not exists commission_settled boolean not null default false;
alter table public.orders add column if not exists commission_settlement jsonb;

alter table public.orders alter column commission_rate set default 10;
alter table public.orders alter column commission_amount set default 0;
alter table public.orders alter column vendor_payable set default 0;
alter table public.orders alter column payout set default '{"status":"unpaid"}'::jsonb;
alter table public.orders alter column commission_settled set default false;

-- Backfill orders created before commission snapshots existed.
update public.orders o
set commission_rate = r.rate,
    commission_amount = round(coalesce(o.total, 0) * r.rate / 100, 2),
    vendor_payable = round(coalesce(o.total, 0) - (coalesce(o.total, 0) * r.rate / 100), 2),
    payout = case
      when o.payment->>'method' in ('cash_on_delivery', 'mpesa_on_delivery') then
        jsonb_build_object('status', 'direct')
      else
        coalesce(nullif(o.payout, '{}'::jsonb), '{"status":"unpaid"}'::jsonb)
    end
from (
  select o2.id,
         coalesce((
           select greatest(0, least(100, coalesce(v.commission_rate, 10)))
           from public.vendors v
           where lower(v.email) = lower(o2.vendor_email)
           order by v.joined_at desc nulls last
           limit 1
         ), 10) as rate
  from public.orders o2
  where coalesce(o2.commission_amount, 0) = 0
    and coalesce(o2.total, 0) > 0
) r
where o.id = r.id;

-- Existing cash orders are paid directly to the vendor, never through a
-- platform payout. Mark their historical payment snapshot accordingly.
update public.orders
set payment = coalesce(payment, '{}'::jsonb) || jsonb_build_object(
  'collects_to_platform', false,
  'label', coalesce(nullif(payment->>'label', ''), 'Cash on delivery')
)
where payment->>'method' in ('cash_on_delivery', 'mpesa_on_delivery')
  and not (payment ? 'collects_to_platform');

create index if not exists orders_payment_status_idx
  on public.orders ((payment->>'status'));
create index if not exists orders_payout_status_idx
  on public.orders ((payout->>'status'));
create index if not exists orders_vendor_email_lower_idx
  on public.orders (lower(vendor_email));

-- ------------------------------------------------------------
-- 4. Checkout: validate the method, snapshot the account, and
--    calculate each vendor's commission on the server.
-- ------------------------------------------------------------
create or replace function public.place_marketplace_order(
  p_items jsonb,
  p_address text,
  p_phone text,
  p_region text default null,
  p_payment_method text default 'cash_on_delivery'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
  v_group_id text;
  v_order_id uuid;
  v_order_ids uuid[] := '{}';
  v_total numeric := 0;
  v_vendor_count int;
  v_row record;
  v_account public.payment_accounts%rowtype;
  v_rate numeric;
  v_commission numeric;
  v_payable numeric;
  v_payment jsonb;
begin
  if v_uid is null then
    raise exception 'Please sign in to place an order.' using errcode = '28000';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;

  if jsonb_array_length(p_items) > 50 then
    raise exception 'An order can contain at most 50 items.';
  end if;

  if coalesce(trim(p_address), '') = '' then
    raise exception 'Please enter a delivery address.';
  end if;

  if coalesce(trim(p_phone), '') = '' then
    raise exception 'Please enter a phone number for delivery.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) item
    where (item->>'quantity') is null or (item->>'quantity') !~ '^[0-9]+$'
  ) then
    raise exception 'One or more quantities are invalid.';
  end if;

  select c.email, c.name into v_email, v_name
  from public.customers c
  where c.id = v_uid;

  if v_email is null then
    select u.email, coalesce(nullif(u.raw_user_meta_data->>'name', ''), split_part(u.email, '@', 1))
    into v_email, v_name
    from auth.users u
    where u.id = v_uid;
  end if;

  if v_email is null then
    raise exception 'Your account is missing an email address. Please sign in again.';
  end if;

  drop table if exists pg_temp._jn_cart;
  create temp table _jn_cart (
    product_id uuid,
    vendor_email text,
    vendor text,
    name text,
    price numeric,
    unit text,
    quantity int,
    stock int
  ) on commit drop;

  insert into pg_temp._jn_cart (product_id, vendor_email, vendor, name, price, unit, quantity, stock)
  select
    p.id,
    p.vendor_email,
    coalesce(nullif(trim(p.vendor), ''), 'Verified vendor'),
    p.name,
    p.price,
    coalesce(nullif(trim(p.unit), ''), 'unit'),
    sum((item->>'quantity')::int),
    max(p.stock)
  from jsonb_array_elements(p_items) item
  join public.products p on p.id::text = item->>'product_id'
  where p.status = 'active'
    and p.deleted = false
    and p.vendor_email is not null
  group by p.id, p.vendor_email, p.vendor, p.name, p.price, p.unit;

  if (select count(*) from pg_temp._jn_cart) = 0 then
    raise exception 'None of these products are available right now.';
  end if;

  if (select count(*) from pg_temp._jn_cart) <> jsonb_array_length(p_items) then
    raise exception 'One or more products are no longer available. Please refresh your cart.';
  end if;

  if exists (select 1 from pg_temp._jn_cart where quantity < 1) then
    raise exception 'Quantities must be at least 1.';
  end if;

  if exists (select 1 from pg_temp._jn_cart where quantity > stock) then
    raise exception 'One or more products do not have enough stock. Please reduce the quantity.';
  end if;

  p_payment_method := coalesce(nullif(trim(p_payment_method), ''), 'cash_on_delivery');
  -- Older cached clients still send this legacy value.
  if p_payment_method = 'mpesa_on_delivery' then
    p_payment_method := 'cash_on_delivery';
  end if;

  select * into v_account
  from public.payment_accounts pa
  where pa.method = p_payment_method
    and pa.active = true;

  if not found then
    raise exception 'That payment method is not available. Please choose another.';
  end if;

  select count(distinct vendor_email) into v_vendor_count from pg_temp._jn_cart;
  v_group_id := 'JN-' || to_char(now(), 'YYMMDD') || '-' ||
    upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));

  v_payment := jsonb_strip_nulls(jsonb_build_object(
    'method', v_account.method,
    'label', v_account.label,
    'status', 'pending',
    'collects_to_platform', v_account.collects_to_platform,
    'account_name', v_account.account_name,
    'account_number', v_account.account_number,
    'instructions', v_account.instructions,
    'reference', v_group_id
  ));

  for v_row in
    select
      vendor_email,
      jsonb_agg(
        jsonb_build_object(
          'product_id', product_id,
          'name', name,
          'price', price,
          'unit', unit,
          'quantity', quantity,
          'line_total', round(price * quantity, 2)
        ) order by name
      ) as items,
      sum(round(price * quantity, 2)) as total
    from pg_temp._jn_cart
    group by vendor_email
  loop
    select greatest(0, least(100, coalesce(v.commission_rate, 10)))
    into v_rate
    from public.vendors v
    where lower(v.email) = lower(v_row.vendor_email)
    order by v.joined_at desc nulls last
    limit 1;

    if v_rate is null then
      v_rate := 10;
    end if;

    v_commission := round(v_row.total * v_rate / 100, 2);
    v_payable := round(v_row.total - v_commission, 2);

    insert into public.orders (
      group_id, vendor_count, customer, items, total, status, delivery, payment,
      tracking, date, vendor_email, customer_id, customer_email,
      commission_rate, commission_amount, vendor_payable, payout, commission_settled
    ) values (
      v_group_id,
      v_vendor_count,
      jsonb_build_object('name', v_name, 'email', v_email, 'phone', left(trim(p_phone), 40)),
      v_row.items,
      v_row.total,
      'pending',
      jsonb_build_object(
        'address', left(trim(p_address), 500),
        'phone', left(trim(p_phone), 40),
        'region', left(coalesce(trim(p_region), ''), 80),
        'status', 'pending'
      ),
      v_payment,
      '[]'::jsonb,
      now(),
      v_row.vendor_email,
      v_uid,
      v_email,
      v_rate,
      v_commission,
      v_payable,
      case when v_account.collects_to_platform
        then jsonb_build_object('status', 'unpaid')
        else jsonb_build_object('status', 'direct')
      end,
      false
    )
    returning id into v_order_id;

    v_order_ids := v_order_ids || v_order_id;
    v_total := v_total + v_row.total;

    update public.products p
    set stock = greatest(0, p.stock - c.quantity)
    from pg_temp._jn_cart c
    where p.id = c.product_id and c.vendor_email = v_row.vendor_email;
  end loop;

  return jsonb_build_object(
    'group_id', v_group_id,
    'order_ids', to_jsonb(v_order_ids),
    'vendor_count', v_vendor_count,
    'total', v_total,
    'payment', v_payment
  );
end;
$$;

revoke all on function public.place_marketplace_order(jsonb, text, text, text, text) from public, anon;
grant execute on function public.place_marketplace_order(jsonb, text, text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 5. Customer submits a payment reference
-- ------------------------------------------------------------
create or replace function public.submit_order_payment(
  p_group_id text,
  p_reference text,
  p_payer_phone text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_group text := trim(coalesce(p_group_id, ''));
  v_reference text := trim(coalesce(p_reference, ''));
  v_count int;
begin
  if v_uid is null then
    raise exception 'Please sign in to confirm your payment.' using errcode = '28000';
  end if;

  if v_group = '' then
    raise exception 'The order reference is missing.';
  end if;

  if length(v_reference) < 4 then
    raise exception 'Enter the transaction reference from your payment.';
  end if;

  select count(*) into v_count
  from public.orders o
  where o.group_id = v_group
    and o.customer_id = v_uid
    and coalesce((o.payment->>'collects_to_platform')::boolean, false) = true;

  if v_count = 0 then
    raise exception 'Order not found, or this order is paid directly to the vendor.';
  end if;

  if exists (
    select 1 from public.orders o
    where o.group_id = v_group
      and o.customer_id = v_uid
      and o.payment->>'status' = 'paid'
  ) then
    raise exception 'This order has already been marked paid.';
  end if;

  update public.orders o
  set payment = coalesce(o.payment, '{}'::jsonb) || jsonb_build_object(
    'status', 'submitted',
    'customer_reference', left(v_reference, 80),
    'payer_phone', left(trim(coalesce(p_payer_phone, '')), 40),
    'customer_note', left(trim(coalesce(p_note, '')), 300),
    'submitted_at', now()
  )
  where o.group_id = v_group
    and o.customer_id = v_uid
    and coalesce((o.payment->>'collects_to_platform')::boolean, false) = true;

  return jsonb_build_object(
    'group_id', v_group,
    'status', 'submitted',
    'orders', v_count
  );
end;
$$;

revoke all on function public.submit_order_payment(text, text, text, text) from public, anon;
grant execute on function public.submit_order_payment(text, text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 6. Administrator verifies or rejects a payment
-- ------------------------------------------------------------
create or replace function public.review_order_payment(
  p_group_id text,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group text := trim(coalesce(p_group_id, ''));
  v_approve boolean := coalesce(p_approve, false);
  v_count int;
  v_total numeric := 0;
  v_commission numeric := 0;
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;

  if v_group = '' then
    raise exception 'The order reference is missing.';
  end if;

  select count(*), coalesce(sum(total), 0), coalesce(sum(commission_amount), 0)
  into v_count, v_total, v_commission
  from public.orders o
  where o.group_id = v_group;

  if v_count = 0 then
    raise exception 'Order group not found.';
  end if;

  if exists (
    select 1 from public.orders o
    where o.group_id = v_group and o.payment->>'status' = 'paid'
  ) then
    return jsonb_build_object('group_id', v_group, 'status', 'paid', 'already_paid', true);
  end if;

  v_status := case when v_approve then 'paid' else 'rejected' end;

  update public.orders o
  set payment = coalesce(o.payment, '{}'::jsonb) || jsonb_build_object(
        'status', v_status,
        'verified_at', now(),
        'verified_by', auth.uid(),
        'verification_note', left(trim(coalesce(p_note, '')), 300)
      ),
      status = case
        when v_approve and lower(o.status) = 'pending' then 'confirmed'
        else o.status
      end
  where o.group_id = v_group;

  return jsonb_build_object(
    'group_id', v_group,
    'status', v_status,
    'orders', v_count,
    'total', v_total,
    'commission', v_commission
  );
end;
$$;

revoke all on function public.review_order_payment(text, boolean, text) from public, anon;
grant execute on function public.review_order_payment(text, boolean, text) to authenticated;

-- ------------------------------------------------------------
-- 7. Vendor confirms cash received for a cash-on-delivery order
-- ------------------------------------------------------------
create or replace function public.confirm_cod_payment(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_vendor_email text;
  v_is_cod boolean;
begin
  if v_uid is null then
    raise exception 'Please sign in to confirm this payment.' using errcode = '28000';
  end if;

  select * into v_order from public.orders o where o.id = p_order_id;

  if not found then
    raise exception 'Order not found.';
  end if;

  v_is_cod := coalesce(v_order.payment->>'method', '') in ('cash_on_delivery', 'mpesa_on_delivery')
    or coalesce((v_order.payment->>'collects_to_platform')::boolean, true) = false;

  if not v_is_cod then
    raise exception 'This order is paid through the platform, not cash on delivery.';
  end if;

  if not public.is_admin() then
    select v.email into v_vendor_email
    from public.vendors v
    where v.id = v_uid;

    if v_vendor_email is null or lower(v_vendor_email) <> lower(v_order.vendor_email) then
      raise exception 'Only the vendor for this order can confirm cash received.' using errcode = '42501';
    end if;
  end if;

  if v_order.payment->>'status' = 'paid' then
    return jsonb_build_object('order_id', v_order.id, 'status', 'paid', 'already_paid', true);
  end if;

  update public.orders o
  set payment = coalesce(o.payment, '{}'::jsonb) || jsonb_build_object(
    'status', 'paid',
    'paid_at', now(),
    'confirmed_by', v_uid
  )
  where o.id = p_order_id;

  return jsonb_build_object('order_id', p_order_id, 'status', 'paid');
end;
$$;

revoke all on function public.confirm_cod_payment(uuid) from public, anon;
grant execute on function public.confirm_cod_payment(uuid) to authenticated;

-- ------------------------------------------------------------
-- 8. Administrator records a vendor payout
-- ------------------------------------------------------------
create or replace function public.record_vendor_payout(
  p_vendor_email text,
  p_reference text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_vendor_email, '')));
  v_reference text := trim(coalesce(p_reference, ''));
  v_count int;
  v_amount numeric;
  v_payout_id text;
  v_method text;
  v_account_name text;
  v_account_number text;
  v_bank text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;

  if v_email = '' then
    raise exception 'Choose a vendor to pay.';
  end if;

  if length(v_reference) < 3 then
    raise exception 'Enter the payout transaction reference.';
  end if;

  select count(*), coalesce(sum(o.vendor_payable), 0)
  into v_count, v_amount
  from public.orders o
  where lower(o.vendor_email) = v_email
    and o.payment->>'status' = 'paid'
    and coalesce((o.payment->>'collects_to_platform')::boolean, false) = true
    and lower(o.status) in ('delivered', 'completed')
    and coalesce(o.payout->>'status', 'unpaid') = 'unpaid';

  if v_count = 0 or v_amount <= 0 then
    raise exception 'No delivered, paid orders are awaiting payout for this vendor.';
  end if;

  select v.payout_method, v.payout_account_name, v.payout_account_number, v.payout_bank
  into v_method, v_account_name, v_account_number, v_bank
  from public.vendors v
  where lower(v.email) = v_email
  order by v.joined_at desc nulls last
  limit 1;

  v_payout_id := 'PO-' || to_char(now(), 'YYMMDD') || '-' ||
    upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));

  update public.orders o
  set payout = jsonb_strip_nulls(jsonb_build_object(
    'status', 'paid',
    'payout_id', v_payout_id,
    'reference', left(v_reference, 80),
    'note', left(trim(coalesce(p_note, '')), 300),
    'amount', o.vendor_payable,
    'paid_at', now(),
    'paid_by', auth.uid(),
    'method', v_method,
    'account_name', v_account_name,
    'account_number', v_account_number,
    'bank', v_bank
  ))
  where lower(o.vendor_email) = v_email
    and o.payment->>'status' = 'paid'
    and coalesce((o.payment->>'collects_to_platform')::boolean, false) = true
    and lower(o.status) in ('delivered', 'completed')
    and coalesce(o.payout->>'status', 'unpaid') = 'unpaid';

  return jsonb_build_object(
    'payout_id', v_payout_id,
    'vendor_email', v_email,
    'amount', v_amount,
    'order_count', v_count
  );
end;
$$;

revoke all on function public.record_vendor_payout(text, text, text) from public, anon;
grant execute on function public.record_vendor_payout(text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 9. Administrator records commission received from a cash vendor
-- ------------------------------------------------------------
create or replace function public.settle_cod_commission(
  p_vendor_email text,
  p_reference text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_vendor_email, '')));
  v_reference text := trim(coalesce(p_reference, ''));
  v_count int;
  v_amount numeric;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;

  if v_email = '' then
    raise exception 'Choose a vendor.';
  end if;

  if length(v_reference) < 3 then
    raise exception 'Enter the commission transaction reference.';
  end if;

  select count(*), coalesce(sum(o.commission_amount), 0)
  into v_count, v_amount
  from public.orders o
  where lower(o.vendor_email) = v_email
    and o.payment->>'status' = 'paid'
    and (
      coalesce(o.payment->>'method', '') in ('cash_on_delivery', 'mpesa_on_delivery')
      or coalesce((o.payment->>'collects_to_platform')::boolean, true) = false
    )
    and coalesce(o.commission_settled, false) = false
    and lower(o.status) in ('delivered', 'completed');

  if v_count = 0 or v_amount <= 0 then
    raise exception 'No delivered cash orders have commission due for this vendor.';
  end if;

  update public.orders o
  set commission_settled = true,
      commission_settlement = jsonb_build_object(
        'reference', left(v_reference, 80),
        'note', left(trim(coalesce(p_note, '')), 300),
        'amount', o.commission_amount,
        'settled_at', now(),
        'settled_by', auth.uid()
      )
  where lower(o.vendor_email) = v_email
    and o.payment->>'status' = 'paid'
    and (
      coalesce(o.payment->>'method', '') in ('cash_on_delivery', 'mpesa_on_delivery')
      or coalesce((o.payment->>'collects_to_platform')::boolean, true) = false
    )
    and coalesce(o.commission_settled, false) = false
    and lower(o.status) in ('delivered', 'completed');

  return jsonb_build_object(
    'vendor_email', v_email,
    'commission', v_amount,
    'order_count', v_count
  );
end;
$$;

revoke all on function public.settle_cod_commission(text, text, text) from public, anon;
grant execute on function public.settle_cod_commission(text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 10. Protect administrator-only vendor fields
-- Vendors may edit their profile and payout details, but the
-- commission rate and verification state are admin-controlled.
-- ------------------------------------------------------------
create or replace function public.protect_vendor_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- SQL editor, migrations, and service-role jobs may change any field.
  if coalesce(auth.role(), '') in ('', 'service_role') then
    return new;
  end if;

  if not public.is_admin() then
    new.commission_rate := old.commission_rate;
    new.verified := old.verified;
    new.suspended := old.suspended;
  end if;
  return new;
end;
$$;

drop trigger if exists vendors_protect_admin_fields on public.vendors;
create trigger vendors_protect_admin_fields
  before update on public.vendors
  for each row execute function public.protect_vendor_admin_fields();

-- Keep the API surface predictable.
grant execute on function public.is_admin() to authenticated, service_role;
