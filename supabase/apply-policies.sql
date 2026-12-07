-- ============================================================
-- JengaNasi: one-time production policy repair
--
-- Run this in the Supabase SQL editor for project
-- wpspoxilxzdjbjdzzici. It is safe to run more than once.
-- It fixes:
--   1. Authenticated image uploads to the site-media bucket.
--   2. Admin moderation updates for vendors, customers, products,
--      and orders.
-- ============================================================

-- ------------------------------------------------------------
-- Admin registry and helper
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view own record" ON public.admins;
CREATE POLICY "Admins can view own record" ON public.admins
  FOR SELECT TO authenticated USING (auth.uid() = id);

REVOKE ALL ON public.admins FROM anon;
GRANT SELECT ON public.admins TO authenticated;
GRANT ALL ON public.admins TO service_role;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admins WHERE id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- ------------------------------------------------------------
-- Legacy composite primary key repair (products, orders)
--
-- These tables were originally keyed by every column, so image data
-- and order JSON became part of the btree key. Large real-world
-- values then fail with "index row requires ... maximum size is
-- 8191". Every id is a unique UUID, so id becomes the key.
-- ------------------------------------------------------------
DO $$
DECLARE
  pk_name text;
  pk_cols text[];
BEGIN
  SELECT tc.constraint_name,
         array_agg(kcu.column_name::text ORDER BY kcu.ordinal_position)
    INTO pk_name, pk_cols
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_name = tc.constraint_name
     AND kcu.constraint_schema = tc.constraint_schema
     AND kcu.table_name = tc.table_name
   WHERE tc.table_schema = 'public'
     AND tc.table_name = 'products'
     AND tc.constraint_type = 'PRIMARY KEY'
   GROUP BY tc.constraint_name;

  IF pk_name IS NOT NULL AND pk_cols <> ARRAY['id'] THEN
    EXECUTE format('ALTER TABLE public.products DROP CONSTRAINT %I', pk_name);
    pk_name := NULL;
  END IF;
  IF pk_name IS NULL THEN
    ALTER TABLE public.products ADD CONSTRAINT products_pkey PRIMARY KEY (id);
  END IF;
END $$;

DO $$
DECLARE
  pk_name text;
  pk_cols text[];
BEGIN
  SELECT tc.constraint_name,
         array_agg(kcu.column_name::text ORDER BY kcu.ordinal_position)
    INTO pk_name, pk_cols
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_name = tc.constraint_name
     AND kcu.constraint_schema = tc.constraint_schema
     AND kcu.table_name = tc.table_name
   WHERE tc.table_schema = 'public'
     AND tc.table_name = 'orders'
     AND tc.constraint_type = 'PRIMARY KEY'
   GROUP BY tc.constraint_name;

  IF pk_name IS NOT NULL AND pk_cols <> ARRAY['id'] THEN
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', pk_name);
    pk_name := NULL;
  END IF;
  IF pk_name IS NULL THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_pkey PRIMARY KEY (id);
  END IF;
END $$;

-- ------------------------------------------------------------
-- Admin moderation policies
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can update vendors" ON public.vendors;
CREATE POLICY "Admins can update vendors" ON public.vendors
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update customers" ON public.customers;
CREATE POLICY "Admins can update customers" ON public.customers
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update products" ON public.products;
CREATE POLICY "Admins can update products" ON public.products
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update orders" ON public.orders;
CREATE POLICY "Admins can update orders" ON public.orders
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete products" ON public.products;
CREATE POLICY "Admins can delete products" ON public.products
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- ------------------------------------------------------------
-- Public site-media bucket
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'site-media',
  'site-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Site media is publicly readable" ON storage.objects;
CREATE POLICY "Site media is publicly readable"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-media');

DROP POLICY IF EXISTS "Users can upload their own site media" ON storage.objects;
CREATE POLICY "Users can upload their own site media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'site-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Users can update their own site media" ON storage.objects;
CREATE POLICY "Users can update their own site media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'site-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'site-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Users can delete their own site media" ON storage.objects;
CREATE POLICY "Users can delete their own site media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'site-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ------------------------------------------------------------
-- Replica identity for tables with realtime publishes
--
-- The original tables were created without a replica identity.
-- Deleting a row (for example after removing a vendor account)
-- then fails with "cannot delete from table ... because it does
-- not have a replica identity and publishes deletes".
-- ------------------------------------------------------------
ALTER TABLE public.vendors REPLICA IDENTITY FULL;
ALTER TABLE public.customers REPLICA IDENTITY FULL;
ALTER TABLE public.products REPLICA IDENTITY FULL;
ALTER TABLE public.orders REPLICA IDENTITY FULL;
