-- ============================================================
-- Site settings, realtime site sync, customer wishlists,
-- delivery region, and multi-select admin delete.
--
-- Apply after 20261213000000_profile_primary_keys.sql.
-- Safe to run more than once.
-- ============================================================

-- ------------------------------------------------------------------
-- 1. Site-wide settings (single row)
-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.site_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  site_name TEXT NOT NULL DEFAULT 'JengaNasi',
  tagline TEXT NOT NULL DEFAULT 'Build smarter. Buy better.',
  support_email TEXT NOT NULL DEFAULT 'info@jenganasi.co.tz',
  support_phone TEXT NOT NULL DEFAULT '+255 684 595 822',
  default_location TEXT NOT NULL DEFAULT 'Dar es Salaam',
  announcement_active BOOLEAN NOT NULL DEFAULT false,
  announcement_text TEXT NOT NULL DEFAULT '',
  customer_registration_enabled BOOLEAN NOT NULL DEFAULT true,
  vendor_registration_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Site settings are public" ON public.site_settings;
CREATE POLICY "Site settings are public" ON public.site_settings
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can add site settings" ON public.site_settings;
CREATE POLICY "Admins can add site settings" ON public.site_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update site settings" ON public.site_settings;
CREATE POLICY "Admins can update site settings" ON public.site_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE ALL ON TABLE public.site_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.site_settings TO authenticated;
GRANT ALL ON TABLE public.site_settings TO service_role;

INSERT INTO public.site_settings (
  id, site_name, tagline, support_email, support_phone, default_location,
  announcement_active, announcement_text,
  customer_registration_enabled, vendor_registration_enabled
) VALUES (
  1, 'JengaNasi', 'Build smarter. Buy better.', 'info@jenganasi.co.tz',
  '+255 684 595 822', 'Dar es Salaam', false, '', true, true
)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------
-- 2. Customer wishlists
-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.wishlists (
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (customer_id, product_id)
);

CREATE INDEX IF NOT EXISTS wishlists_product_id_idx
  ON public.wishlists (product_id);

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own wishlist" ON public.wishlists;
CREATE POLICY "Customers manage own wishlist" ON public.wishlists
  FOR ALL TO authenticated
  USING (customer_id = auth.uid())
  WITH CHECK (customer_id = auth.uid());

REVOKE ALL ON TABLE public.wishlists FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wishlists TO authenticated;
GRANT ALL ON TABLE public.wishlists TO service_role;

-- ------------------------------------------------------------------
-- 3. Customer delivery region
-- ------------------------------------------------------------------

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS delivery_region TEXT;

-- ------------------------------------------------------------------
-- 4. Site sync heartbeat
--
-- One row whose version advances whenever marketplace data changes.
-- Storefront and dashboards subscribe to this row over Realtime and
-- refresh their data immediately when any client edits something.
-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.site_sync (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.site_sync ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Site sync is public" ON public.site_sync;
CREATE POLICY "Site sync is public" ON public.site_sync
  FOR SELECT TO anon, authenticated
  USING (true);

REVOKE ALL ON TABLE public.site_sync FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.site_sync TO anon, authenticated;
GRANT ALL ON TABLE public.site_sync TO service_role;

INSERT INTO public.site_sync (id, version, updated_at)
VALUES (1, 1, NOW())
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.bump_site_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.site_sync
     SET version = version + 1,
         updated_at = NOW()
   WHERE id = 1;

  IF NOT FOUND THEN
    INSERT INTO public.site_sync (id, version, updated_at)
    VALUES (1, 1, NOW())
    ON CONFLICT (id) DO UPDATE
      SET version = public.site_sync.version + 1,
          updated_at = NOW();
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_site_sync() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_site_sync() TO service_role;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'products', 'vendors', 'customers', 'orders', 'payment_accounts',
    'payment_records', 'admins', 'site_settings', 'wishlists'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS jn_bump_site_sync ON public.%I', tbl);
      EXECUTE format(
        'CREATE TRIGGER jn_bump_site_sync AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.bump_site_sync()',
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------
-- 5. Public catalogue visibility
--
-- Only active, non-deleted products from verified, non-suspended
-- vendors are visible publicly. A SECURITY DEFINER helper keeps the
-- vendors lookup working for anonymous shoppers (vendors has RLS and
-- no public SELECT policy).
-- ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.vendor_is_public(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.vendors v
     WHERE lower(v.email) = lower(p_email)
       AND v.verified = true
       AND coalesce(v.suspended, false) = false
  );
$$;

REVOKE ALL ON FUNCTION public.vendor_is_public(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vendor_is_public(TEXT) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can view active products" ON public.products;
CREATE POLICY "Anyone can view active products" ON public.products
  FOR SELECT
  USING (
    status = 'active'
    AND deleted = false
    AND public.vendor_is_public(vendor_email)
  );

-- ------------------------------------------------------------------
-- 6. Realtime publication + replica identity
-- ------------------------------------------------------------------

ALTER TABLE public.site_settings REPLICA IDENTITY FULL;
ALTER TABLE public.site_sync REPLICA IDENTITY FULL;
ALTER TABLE public.wishlists REPLICA IDENTITY FULL;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RETURN;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'site_settings', 'wishlists', 'site_sync', 'payment_accounts', 'payment_records'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------
-- 7. Private document removal helper + multi-select admin delete
--
-- Storage blocks direct SQL deletes unless the transaction-local
-- storage.allow_delete_query flag is enabled. This helper turns the
-- flag on just for the delete of a caller-approved id set.
-- ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.jn_delete_user_documents(p_ids UUID[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT := 0;
BEGIN
  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN 0;
  END IF;

  BEGIN
    PERFORM set_config('storage.allow_delete_query', 'true', true);
    DELETE FROM storage.objects
     WHERE bucket_id = 'user-documents'
       AND (storage.foldername(name))[1] = ANY (p_ids::text[]);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    PERFORM set_config('storage.allow_delete_query', 'false', true);
  EXCEPTION WHEN OTHERS THEN
    -- Never let a storage hiccup block profile/identity cleanup.
    BEGIN
      PERFORM set_config('storage.allow_delete_query', 'false', true);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    v_count := 0;
  END;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.jn_delete_user_documents(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jn_delete_user_documents(uuid[]) TO service_role;

-- The date-range user cleanup predates the helper and swallowed the
-- protected-delete error. Recreate it so it removes documents too.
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
  PERFORM public.jn_delete_user_documents(v_ids);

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

REVOKE ALL ON FUNCTION public.admin_delete_users_by_date(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_users_by_date(date, date) TO authenticated, service_role;

-- ------------------------------------------------------------------
-- 8. Multi-select admin delete
--
-- Deletes an explicit list of records chosen in the admin console.
--   [{"kind":"customer","id":"<uuid>"}, ...]
-- Kinds: customer, vendor, product, order, payment.
--   * Main administrators only for orders and payments; those items
--     are skipped for sub-administrators.
--   * Self and other administrator accounts are skipped.
--   * Deleting a vendor removes their product listings first.
--   * Deleting orders keeps the payment ledger (order_id becomes NULL).
--   * Deleting users removes their private user-documents files and
--     their auth identity (or at least bans sign-in if that fails).
-- ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_delete_selected(p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_kind TEXT;
  v_id_text TEXT;
  v_id UUID;
  v_main BOOLEAN := public.is_main_admin();
  v_customer_ids UUID[] := '{}'::uuid[];
  v_vendor_ids UUID[] := '{}'::uuid[];
  v_vendor_emails TEXT[] := '{}'::text[];
  v_product_ids UUID[] := '{}'::uuid[];
  v_order_ids UUID[] := '{}'::uuid[];
  v_payment_ids UUID[] := '{}'::uuid[];
  v_ids UUID[];
  v_skipped INT := 0;
  v_direct_products INT := 0;
  v_cascade_products INT := 0;
  v_customers INT := 0;
  v_vendors INT := 0;
  v_products INT := 0;
  v_orders INT := 0;
  v_payments INT := 0;
  v_auth_users INT := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Provide a list of items to delete.';
  END IF;

  IF jsonb_array_length(p_items) > 500 THEN
    RAISE EXCEPTION 'Select no more than 500 items at once.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF v_item IS NULL OR jsonb_typeof(v_item) <> 'object' THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    v_kind := lower(btrim(coalesce(v_item->>'kind', '')));
    v_id_text := btrim(coalesce(v_item->>'id', ''));

    IF v_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    v_id := v_id_text::uuid;

    IF v_kind = 'customer' THEN
      IF v_id = ANY(v_customer_ids) THEN
        CONTINUE;
      END IF;
      IF v_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.admins a WHERE a.id = v_id)
         OR NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.id = v_id) THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_customer_ids := array_append(v_customer_ids, v_id);
      END IF;

    ELSIF v_kind = 'vendor' THEN
      IF v_id = ANY(v_vendor_ids) THEN
        CONTINUE;
      END IF;
      IF v_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.admins a WHERE a.id = v_id)
         OR NOT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = v_id) THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_vendor_ids := array_append(v_vendor_ids, v_id);
      END IF;

    ELSIF v_kind = 'product' THEN
      IF v_id = ANY(v_product_ids) THEN
        CONTINUE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_id) THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_product_ids := array_append(v_product_ids, v_id);
      END IF;

    ELSIF v_kind = 'order' THEN
      IF NOT v_main THEN
        v_skipped := v_skipped + 1;
      ELSIF v_id = ANY(v_order_ids) THEN
        CONTINUE;
      ELSIF NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.id = v_id) THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_order_ids := array_append(v_order_ids, v_id);
      END IF;

    ELSIF v_kind = 'payment' THEN
      IF NOT v_main THEN
        v_skipped := v_skipped + 1;
      ELSIF v_id = ANY(v_payment_ids) THEN
        CONTINUE;
      ELSIF NOT EXISTS (SELECT 1 FROM public.payment_records pr WHERE pr.id = v_id) THEN
        v_skipped := v_skipped + 1;
      ELSE
        v_payment_ids := array_append(v_payment_ids, v_id);
      END IF;

    ELSE
      v_skipped := v_skipped + 1;
    END IF;
  END LOOP;

  IF cardinality(v_vendor_ids) > 0 THEN
    SELECT coalesce(array_agg(v.email), '{}'::text[])
      INTO v_vendor_emails
      FROM public.vendors v
     WHERE v.id = ANY(v_vendor_ids);
  END IF;

  -- Selected products first, then everything else belonging to the
  -- selected vendors.
  IF cardinality(v_product_ids) > 0 THEN
    DELETE FROM public.products p
     WHERE p.id = ANY(v_product_ids);
    GET DIAGNOSTICS v_direct_products = ROW_COUNT;
  END IF;

  IF cardinality(v_vendor_emails) > 0 THEN
    DELETE FROM public.products p
     WHERE lower(p.vendor_email) IN (
       SELECT lower(e) FROM unnest(v_vendor_emails) AS e
     );
    GET DIAGNOSTICS v_cascade_products = ROW_COUNT;
  END IF;
  v_products := v_direct_products + v_cascade_products;

  IF cardinality(v_customer_ids) > 0 THEN
    DELETE FROM public.customers c WHERE c.id = ANY(v_customer_ids);
    GET DIAGNOSTICS v_customers = ROW_COUNT;
  END IF;

  IF cardinality(v_vendor_ids) > 0 THEN
    DELETE FROM public.vendors v WHERE v.id = ANY(v_vendor_ids);
    GET DIAGNOSTICS v_vendors = ROW_COUNT;
  END IF;

  IF cardinality(v_order_ids) > 0 THEN
    DELETE FROM public.orders o WHERE o.id = ANY(v_order_ids);
    GET DIAGNOSTICS v_orders = ROW_COUNT;
  END IF;

  IF cardinality(v_payment_ids) > 0 THEN
    DELETE FROM public.payment_records pr WHERE pr.id = ANY(v_payment_ids);
    GET DIAGNOSTICS v_payments = ROW_COUNT;
  END IF;

  v_ids := v_customer_ids || v_vendor_ids;

  IF cardinality(v_ids) > 0 THEN
    -- Private registration documents live under <user id>/documents/.
    PERFORM public.jn_delete_user_documents(v_ids);

    -- Removing the auth identity also prevents a deleted account from
    -- signing in again. Profiles are already gone, and orders are kept.
    BEGIN
      DELETE FROM auth.users WHERE id = ANY(v_ids);
      GET DIAGNOSTICS v_auth_users = ROW_COUNT;
    EXCEPTION WHEN OTHERS THEN
      v_auth_users := 0;
      -- If another reference blocks the delete, at least block sign-in.
      BEGIN
        UPDATE auth.users
           SET banned_until = 'infinity'
         WHERE id = ANY(v_ids);
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END;
  END IF;

  RETURN jsonb_build_object(
    'deleted', v_customers + v_vendors + v_direct_products + v_orders + v_payments,
    'customers', v_customers,
    'vendors', v_vendors,
    'products', v_products,
    'orders', v_orders,
    'payments', v_payments,
    'auth_users', v_auth_users,
    'skipped', v_skipped
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_selected(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_selected(jsonb) TO authenticated, service_role;
