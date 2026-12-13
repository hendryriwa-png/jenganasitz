-- ============================================================
-- Admin teams, date-range cleanup, payment ledger, user documents
-- Apply after 20261103000000_admin_controls_and_storage.sql and
-- supabase/payments.sql
-- Safe to run more than once.
-- ============================================================

-- ------------------------------------------------------------------
-- 1. Administrator roles
--
-- Existing administrators become main administrators. Any new row
-- defaults to sub_admin so a main administrator must explicitly grant
-- a role when adding a teammate.
-- ------------------------------------------------------------------

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS role TEXT;
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS created_by UUID;

UPDATE public.admins SET role = 'main_admin' WHERE role IS NULL;

ALTER TABLE public.admins ALTER COLUMN role SET DEFAULT 'sub_admin';
ALTER TABLE public.admins ALTER COLUMN role SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admins_role_check'
      AND conrelid = 'public.admins'::regclass
  ) THEN
    ALTER TABLE public.admins
      ADD CONSTRAINT admins_role_check
      CHECK (role IN ('main_admin', 'sub_admin'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_main_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE id = auth.uid() AND role = 'main_admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_main_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_main_admin() TO authenticated, service_role;

-- Administrator registry policies. Main administrators manage the team;
-- every administrator may read their own record so the console can show
-- the correct role. Sub-administrators cannot alter the registry.
DROP POLICY IF EXISTS "Admins can view own record" ON public.admins;
CREATE POLICY "Admins can view own record" ON public.admins
  FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "Main admins can view all admins" ON public.admins;
CREATE POLICY "Main admins can view all admins" ON public.admins
  FOR SELECT TO authenticated
  USING (public.is_main_admin());

DROP POLICY IF EXISTS "Main admins can add sub admins" ON public.admins;
CREATE POLICY "Main admins can add sub admins" ON public.admins
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_main_admin()
    AND role = 'sub_admin'
    AND id <> auth.uid()
  );

DROP POLICY IF EXISTS "Main admins can update sub admins" ON public.admins;
CREATE POLICY "Main admins can update sub admins" ON public.admins
  FOR UPDATE TO authenticated
  USING (public.is_main_admin() AND role = 'sub_admin')
  WITH CHECK (public.is_main_admin() AND role = 'sub_admin');

DROP POLICY IF EXISTS "Main admins can remove sub admins" ON public.admins;
CREATE POLICY "Main admins can remove sub admins" ON public.admins
  FOR DELETE TO authenticated
  USING (public.is_main_admin() AND role = 'sub_admin' AND id <> auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admins TO authenticated;
GRANT ALL ON public.admins TO service_role;

-- ------------------------------------------------------------------
-- 2. Customer identity documents
-- ------------------------------------------------------------------

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS national_id_image TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS tin_image TEXT;

-- Users may read their own profile and save the private document paths
-- after uploading files. Admins keep their broader policies as well.
DROP POLICY IF EXISTS "Customers can view own profile" ON public.customers;
CREATE POLICY "Customers can view own profile" ON public.customers
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Customers can update own profile" ON public.customers;
CREATE POLICY "Customers can update own profile" ON public.customers
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Vendors can view own profile" ON public.vendors;
CREATE POLICY "Vendors can view own profile" ON public.vendors
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Vendors can update own profile" ON public.vendors;
CREATE POLICY "Vendors can update own profile" ON public.vendors
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE INDEX IF NOT EXISTS customers_joined_at_idx ON public.customers (joined_at);
CREATE INDEX IF NOT EXISTS vendors_joined_at_idx ON public.vendors (joined_at);

-- ------------------------------------------------------------------
-- 3. Payment record ledger
--
-- Payments are snapshots of orders.payment. Keeping them in their own
-- table lets an administrator clear a date range of payment records
-- without destroying orders, payouts, or commission state.
-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.payment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE REFERENCES public.orders(id) ON DELETE SET NULL,
  group_id TEXT,
  vendor_email TEXT,
  customer_email TEXT,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  commission NUMERIC(14, 2) NOT NULL DEFAULT 0,
  method TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  reference TEXT,
  payer_phone TEXT,
  paid_at TIMESTAMPTZ,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_records_order_id_key
  ON public.payment_records (order_id);
CREATE INDEX IF NOT EXISTS payment_records_paid_at_idx
  ON public.payment_records (paid_at);
CREATE INDEX IF NOT EXISTS payment_records_recorded_at_idx
  ON public.payment_records (recorded_at);
CREATE INDEX IF NOT EXISTS payment_records_vendor_email_idx
  ON public.payment_records (lower(vendor_email));

ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view payment records" ON public.payment_records;
CREATE POLICY "Admins can view payment records" ON public.payment_records
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Main admins can delete payment records" ON public.payment_records;
CREATE POLICY "Main admins can delete payment records" ON public.payment_records
  FOR DELETE TO authenticated
  USING (public.is_main_admin());

GRANT SELECT, DELETE ON public.payment_records TO authenticated;
GRANT ALL ON public.payment_records TO service_role;

-- Timestamps inside order payment JSON are normally ISO strings, but a
-- malformed legacy value must never break an order update or the migration.
CREATE OR REPLACE FUNCTION public.jn_safe_timestamptz(p_value TEXT)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) = '' THEN
    RETURN NULL;
  END IF;
  RETURN p_value::timestamptz;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.jn_safe_timestamptz(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_order_payment_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment JSONB;
  v_paid_at TIMESTAMPTZ;
BEGIN
  IF NEW.payment IS NULL OR jsonb_typeof(NEW.payment) <> 'object' THEN
    RETURN NEW;
  END IF;

  v_payment := NEW.payment;
  IF v_payment = '{}'::jsonb THEN
    RETURN NEW;
  END IF;

  v_paid_at := coalesce(
    public.jn_safe_timestamptz(v_payment->>'paid_at'),
    public.jn_safe_timestamptz(v_payment->>'verified_at'),
    public.jn_safe_timestamptz(v_payment->>'submitted_at'),
    NEW.date,
    now()
  );

  INSERT INTO public.payment_records (
    order_id, group_id, vendor_email, customer_email, amount, commission,
    method, status, reference, payer_phone, paid_at, recorded_at
  ) VALUES (
    NEW.id, NEW.group_id, NEW.vendor_email, NEW.customer_email,
    coalesce(NEW.total, 0), coalesce(NEW.commission_amount, 0),
    nullif(v_payment->>'method', ''),
    coalesce(nullif(v_payment->>'status', ''), 'pending'),
    coalesce(
      nullif(v_payment->>'customer_reference', ''),
      nullif(v_payment->>'reference', '')
    ),
    nullif(v_payment->>'payer_phone', ''),
    v_paid_at,
    coalesce(NEW.date, now())
  )
  ON CONFLICT (order_id) DO UPDATE SET
    group_id = EXCLUDED.group_id,
    vendor_email = EXCLUDED.vendor_email,
    customer_email = EXCLUDED.customer_email,
    amount = EXCLUDED.amount,
    commission = EXCLUDED.commission,
    method = EXCLUDED.method,
    status = EXCLUDED.status,
    reference = EXCLUDED.reference,
    payer_phone = EXCLUDED.payer_phone,
    paid_at = EXCLUDED.paid_at,
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_sync_payment_record ON public.orders;
CREATE TRIGGER orders_sync_payment_record
  AFTER INSERT OR UPDATE OF payment ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.sync_order_payment_record();

-- Backfill existing payment snapshots.
INSERT INTO public.payment_records (
  order_id, group_id, vendor_email, customer_email, amount, commission,
  method, status, reference, payer_phone, paid_at, recorded_at, updated_at
)
SELECT
  o.id,
  o.group_id,
  o.vendor_email,
  o.customer_email,
  coalesce(o.total, 0),
  coalesce(o.commission_amount, 0),
  nullif(o.payment->>'method', ''),
  coalesce(nullif(o.payment->>'status', ''), 'pending'),
  coalesce(
    nullif(o.payment->>'customer_reference', ''),
    nullif(o.payment->>'reference', '')
  ),
  nullif(o.payment->>'payer_phone', ''),
  coalesce(
    public.jn_safe_timestamptz(o.payment->>'paid_at'),
    public.jn_safe_timestamptz(o.payment->>'verified_at'),
    public.jn_safe_timestamptz(o.payment->>'submitted_at'),
    o.date,
    now()
  ),
  coalesce(o.date, now()),
  now()
FROM public.orders o
WHERE o.payment IS NOT NULL
  AND jsonb_typeof(o.payment) = 'object'
  AND o.payment <> '{}'::jsonb
ON CONFLICT (order_id) DO UPDATE SET
  group_id = EXCLUDED.group_id,
  vendor_email = EXCLUDED.vendor_email,
  customer_email = EXCLUDED.customer_email,
  amount = EXCLUDED.amount,
  commission = EXCLUDED.commission,
  method = EXCLUDED.method,
  status = EXCLUDED.status,
  reference = EXCLUDED.reference,
  payer_phone = EXCLUDED.payer_phone,
  paid_at = EXCLUDED.paid_at,
  updated_at = now();

-- ------------------------------------------------------------------
-- 4. Sub-administrators are read-only for orders and payments
-- ------------------------------------------------------------------

DROP POLICY IF EXISTS "Admins can update orders" ON public.orders;
DROP POLICY IF EXISTS "Main admins can update orders" ON public.orders;
CREATE POLICY "Main admins can update orders" ON public.orders
  FOR UPDATE TO authenticated
  USING (public.is_main_admin())
  WITH CHECK (public.is_main_admin());

DROP POLICY IF EXISTS "Admins can add payment methods" ON public.payment_accounts;
DROP POLICY IF EXISTS "Main admins can add payment methods" ON public.payment_accounts;
CREATE POLICY "Main admins can add payment methods" ON public.payment_accounts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_main_admin());

DROP POLICY IF EXISTS "Admins can update payment methods" ON public.payment_accounts;
DROP POLICY IF EXISTS "Main admins can update payment methods" ON public.payment_accounts;
CREATE POLICY "Main admins can update payment methods" ON public.payment_accounts
  FOR UPDATE TO authenticated
  USING (public.is_main_admin())
  WITH CHECK (public.is_main_admin());

DROP POLICY IF EXISTS "Admins can delete payment methods" ON public.payment_accounts;
DROP POLICY IF EXISTS "Main admins can delete payment methods" ON public.payment_accounts;
CREATE POLICY "Main admins can delete payment methods" ON public.payment_accounts
  FOR DELETE TO authenticated
  USING (public.is_main_admin());

-- The payment RPCs keep their existing bodies. Rename them to internal
-- helpers and expose wrappers that require a main administrator. This
-- keeps the money logic in one place while closing the sub-admin path.
DO $$
BEGIN
  IF to_regprocedure('public.review_order_payment_internal(text,boolean,text)') IS NULL
     AND to_regprocedure('public.review_order_payment(text,boolean,text)') IS NOT NULL THEN
    ALTER FUNCTION public.review_order_payment(text, boolean, text)
      RENAME TO review_order_payment_internal;
  END IF;

  IF to_regprocedure('public.record_vendor_payout_internal(text,text,text)') IS NULL
     AND to_regprocedure('public.record_vendor_payout(text,text,text)') IS NOT NULL THEN
    ALTER FUNCTION public.record_vendor_payout(text, text, text)
      RENAME TO record_vendor_payout_internal;
  END IF;

  IF to_regprocedure('public.settle_cod_commission_internal(text,text,text)') IS NULL
     AND to_regprocedure('public.settle_cod_commission(text,text,text)') IS NOT NULL THEN
    ALTER FUNCTION public.settle_cod_commission(text, text, text)
      RENAME TO settle_cod_commission_internal;
  END IF;

  IF to_regprocedure('public.confirm_cod_payment_internal(uuid)') IS NULL
     AND to_regprocedure('public.confirm_cod_payment(uuid)') IS NOT NULL THEN
    ALTER FUNCTION public.confirm_cod_payment(uuid)
      RENAME TO confirm_cod_payment_internal;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.review_order_payment(
  p_group_id TEXT,
  p_approve BOOLEAN,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_main_admin() THEN
    RAISE EXCEPTION 'Only a main administrator can change payments.' USING ERRCODE = '42501';
  END IF;
  RETURN public.review_order_payment_internal(p_group_id, p_approve, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_vendor_payout(
  p_vendor_email TEXT,
  p_reference TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_main_admin() THEN
    RAISE EXCEPTION 'Only a main administrator can record payouts.' USING ERRCODE = '42501';
  END IF;
  RETURN public.record_vendor_payout_internal(p_vendor_email, p_reference, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION public.settle_cod_commission(
  p_vendor_email TEXT,
  p_reference TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_main_admin() THEN
    RAISE EXCEPTION 'Only a main administrator can settle commission.' USING ERRCODE = '42501';
  END IF;
  RETURN public.settle_cod_commission_internal(p_vendor_email, p_reference, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_cod_payment(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_admin() AND NOT public.is_main_admin() THEN
    RAISE EXCEPTION 'Sub-administrators cannot change payments.' USING ERRCODE = '42501';
  END IF;
  RETURN public.confirm_cod_payment_internal(p_order_id);
END;
$$;

DO $$
BEGIN
  IF to_regprocedure('public.review_order_payment_internal(text,boolean,text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.review_order_payment_internal(text, boolean, text) FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.record_vendor_payout_internal(text,text,text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.record_vendor_payout_internal(text, text, text) FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.settle_cod_commission_internal(text,text,text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.settle_cod_commission_internal(text, text, text) FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.confirm_cod_payment_internal(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.confirm_cod_payment_internal(uuid) FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.review_order_payment(text, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_vendor_payout(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.settle_cod_commission(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_cod_payment(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.review_order_payment(text, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_vendor_payout(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_cod_commission(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_cod_payment(uuid) TO authenticated;

-- ------------------------------------------------------------------
-- 5. Date-range cleanup
--
-- Products and user accounts may be cleared by any administrator.
-- Orders and payment records are main-administrator only.
-- Orders and user accounts are never deleted as a side effect of each
-- other. Deleting vendors also removes their product listings because
-- products reference the vendor email.
-- ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_cleanup_counts(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_products INT := 0;
  v_users INT := 0;
  v_orders INT := 0;
  v_payments INT := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL THEN
    RAISE EXCEPTION 'Choose a start and end date.';
  END IF;

  IF p_to < p_from THEN
    RAISE EXCEPTION 'The end date must be on or after the start date.';
  END IF;

  SELECT count(*) INTO v_products
  FROM public.products
  WHERE created_at >= p_from
    AND created_at < (p_to + 1)::timestamptz;

  SELECT
    (SELECT count(*) FROM public.customers c
      WHERE c.joined_at >= p_from AND c.joined_at < (p_to + 1)::timestamptz
        AND c.id <> auth.uid()
        AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = c.id))
    + (SELECT count(*) FROM public.vendors v
      WHERE v.joined_at >= p_from AND v.joined_at < (p_to + 1)::timestamptz
        AND v.id <> auth.uid()
        AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = v.id))
  INTO v_users;

  SELECT count(*) INTO v_orders
  FROM public.orders
  WHERE date >= p_from
    AND date < (p_to + 1)::timestamptz;

  SELECT count(*) INTO v_payments
  FROM public.payment_records
  WHERE coalesce(paid_at, recorded_at) >= p_from
    AND coalesce(paid_at, recorded_at) < (p_to + 1)::timestamptz;

  RETURN jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'products', v_products,
    'users', v_users,
    'orders', v_orders,
    'payments', v_payments,
    'is_main_admin', public.is_main_admin()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_products_by_date(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN
    RAISE EXCEPTION 'Choose a valid date range.';
  END IF;

  DELETE FROM public.products
  WHERE created_at >= p_from
    AND created_at < (p_to + 1)::timestamptz;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('kind', 'products', 'deleted', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_users_by_date(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_ids UUID[];
  v_vendor_ids UUID[];
  v_vendor_emails TEXT[];
  v_ids UUID[];
  v_products INT := 0;
  v_customers INT := 0;
  v_vendors INT := 0;
  v_auth_users INT := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN
    RAISE EXCEPTION 'Choose a valid date range.';
  END IF;

  SELECT array_agg(c.id) INTO v_customer_ids
  FROM public.customers c
  WHERE c.joined_at >= p_from
    AND c.joined_at < (p_to + 1)::timestamptz
    AND c.id <> auth.uid()
    AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = c.id);

  SELECT array_agg(v.id), array_agg(v.email) INTO v_vendor_ids, v_vendor_emails
  FROM public.vendors v
  WHERE v.joined_at >= p_from
    AND v.joined_at < (p_to + 1)::timestamptz
    AND v.id <> auth.uid()
    AND NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = v.id);

  v_ids := coalesce(v_customer_ids, '{}'::uuid[]) || coalesce(v_vendor_ids, '{}'::uuid[]);

  IF array_length(v_ids, 1) IS NULL THEN
    RETURN jsonb_build_object(
      'kind', 'users',
      'deleted', 0,
      'customers', 0,
      'vendors', 0,
      'products', 0,
      'auth_users', 0
    );
  END IF;

  IF v_vendor_emails IS NOT NULL THEN
    DELETE FROM public.products p
    WHERE lower(p.vendor_email) IN (
      SELECT lower(email) FROM unnest(v_vendor_emails) AS email
    );
    GET DIAGNOSTICS v_products = ROW_COUNT;
  END IF;

  DELETE FROM public.customers WHERE id = ANY(v_ids);
  GET DIAGNOSTICS v_customers = ROW_COUNT;

  DELETE FROM public.vendors WHERE id = ANY(v_ids);
  GET DIAGNOSTICS v_vendors = ROW_COUNT;

  -- Private registration documents live under <user id>/documents/.
  -- Remove them with the account so deleted users leave no files behind.
  BEGIN
    DELETE FROM storage.objects
    WHERE bucket_id = 'user-documents'
      AND (storage.foldername(name))[1] = ANY (v_ids::text[]);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- Removing the auth identity also prevents a deleted account from
  -- signing in again. Profiles are already gone, and orders are kept.
  BEGIN
    DELETE FROM auth.users WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_auth_users = ROW_COUNT;
  EXCEPTION WHEN OTHERS THEN
    v_auth_users := 0;
    -- If another reference blocks the delete, at least block sign-in.
    BEGIN
      UPDATE auth.users SET banned_until = 'infinity' WHERE id = ANY(v_ids);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END;

  RETURN jsonb_build_object(
    'kind', 'users',
    'deleted', v_customers + v_vendors,
    'customers', v_customers,
    'vendors', v_vendors,
    'products', v_products,
    'auth_users', v_auth_users
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_orders_by_date(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT := 0;
BEGIN
  IF NOT public.is_main_admin() THEN
    RAISE EXCEPTION 'Only a main administrator can delete orders.' USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN
    RAISE EXCEPTION 'Choose a valid date range.';
  END IF;

  DELETE FROM public.orders
  WHERE date >= p_from
    AND date < (p_to + 1)::timestamptz;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('kind', 'orders', 'deleted', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_payments_by_date(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT := 0;
BEGIN
  IF NOT public.is_main_admin() THEN
    RAISE EXCEPTION 'Only a main administrator can delete payment records.' USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN
    RAISE EXCEPTION 'Choose a valid date range.';
  END IF;

  DELETE FROM public.payment_records
  WHERE coalesce(paid_at, recorded_at) >= p_from
    AND coalesce(paid_at, recorded_at) < (p_to + 1)::timestamptz;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('kind', 'payments', 'deleted', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_cleanup_counts(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_products_by_date(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_users_by_date(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_orders_by_date(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_payments_by_date(date, date) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_cleanup_counts(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_products_by_date(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_users_by_date(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_orders_by_date(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_payments_by_date(date, date) TO authenticated;

-- ------------------------------------------------------------------
-- 6. Private user document storage
--
-- Files are namespaced as <auth uid>/documents/<file>. Owners may read
-- and write their own folder; administrators may read every document
-- and issue short-lived signed URLs from the console.
-- ------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'user-documents',
  'user-documents',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users can read own documents" ON storage.objects;
CREATE POLICY "Users can read own documents" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'user-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Users can upload own documents" ON storage.objects;
CREATE POLICY "Users can upload own documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can update own documents" ON storage.objects;
CREATE POLICY "Users can update own documents" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can delete own documents" ON storage.objects;
CREATE POLICY "Users can delete own documents" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'user-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ------------------------------------------------------------------
-- 7. Create customer/vendor profiles when an auth user is created
--
-- The browser also inserts a profile after sign-up. This trigger covers
-- the case where sign-up returns before a session exists (for example a
-- confirmation email) so an account is never left without a profile.
-- Sub-administrator sign-ups use role 'admin' and are skipped.
-- ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.jenganasi_handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_meta JSONB := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  v_role TEXT := lower(coalesce(v_meta->>'role', ''));
  v_name TEXT := nullif(btrim(coalesce(v_meta->>'name', '')), '');
  v_store TEXT := nullif(btrim(coalesce(v_meta->>'storeName', '')), '');
  v_phone TEXT := btrim(coalesce(v_meta->>'phone', ''));
BEGIN
  IF v_role = 'admin' THEN
    RETURN NEW;
  END IF;

  -- Profile creation must never block auth sign-up. The app also creates
  -- the profile after sign-up, so a failure here is recoverable.
  BEGIN
    IF v_role = 'vendor' THEN
      INSERT INTO public.vendors (
        id, email, name, store_name, phone, brela, licence, business_license,
        national_id, tin, bank_account, photo, region, vendor_type, role
      ) VALUES (
        NEW.id,
        NEW.email,
        coalesce(v_name, split_part(NEW.email, '@', 1)),
        coalesce(v_store, v_name, split_part(NEW.email, '@', 1)),
        v_phone,
        nullif(btrim(coalesce(v_meta->>'brela', '')), ''),
        nullif(btrim(coalesce(v_meta->>'licence', '')), ''),
        nullif(btrim(coalesce(v_meta->>'businessLicense', '')), ''),
        nullif(btrim(coalesce(v_meta->>'nationalId', '')), ''),
        nullif(btrim(coalesce(v_meta->>'tin', '')), ''),
        nullif(btrim(coalesce(v_meta->>'bankAccount', '')), ''),
        nullif(btrim(coalesce(v_meta->>'photo', '')), ''),
        btrim(coalesce(v_meta->>'region', '')),
        btrim(coalesce(v_meta->>'vendorType', '')),
        'vendor'
      )
      ON CONFLICT (id) DO NOTHING;
    ELSIF v_role = 'customer' THEN
      INSERT INTO public.customers (
        id, email, name, phone, national_id, tin, payment_account, role
      ) VALUES (
        NEW.id,
        NEW.email,
        coalesce(v_name, split_part(NEW.email, '@', 1)),
        v_phone,
        btrim(coalesce(v_meta->>'nationalId', '')),
        btrim(coalesce(v_meta->>'tin', '')),
        btrim(coalesce(v_meta->>'paymentAccount', '')),
        'customer'
      )
      ON CONFLICT (id) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS jenganasi_create_profile ON auth.users;
CREATE TRIGGER jenganasi_create_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.jenganasi_handle_new_user();
