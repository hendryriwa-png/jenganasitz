-- ============================================================
-- Profile primary keys
--
-- The profile tables were recreated over time and ended up with no
-- PRIMARY KEY on id. That makes INSERT ... ON CONFLICT (id) fail at
-- plan time, which silently broke the signup trigger (its exception
-- handler swallows the error). Give vendors and customers a real id
-- key, and repair the legacy composite key on admins.
-- ============================================================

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
     AND tc.table_name = 'vendors'
     AND tc.constraint_type = 'PRIMARY KEY'
   GROUP BY tc.constraint_name;

  IF pk_name IS NOT NULL AND pk_cols <> ARRAY['id'] THEN
    EXECUTE format('ALTER TABLE public.vendors DROP CONSTRAINT %I', pk_name);
    pk_name := NULL;
  END IF;
  IF pk_name IS NULL THEN
    ALTER TABLE public.vendors ADD CONSTRAINT vendors_pkey PRIMARY KEY (id);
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
     AND tc.table_name = 'customers'
     AND tc.constraint_type = 'PRIMARY KEY'
   GROUP BY tc.constraint_name;

  IF pk_name IS NOT NULL AND pk_cols <> ARRAY['id'] THEN
    EXECUTE format('ALTER TABLE public.customers DROP CONSTRAINT %I', pk_name);
    pk_name := NULL;
  END IF;
  IF pk_name IS NULL THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_pkey PRIMARY KEY (id);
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
     AND tc.table_name = 'admins'
     AND tc.constraint_type = 'PRIMARY KEY'
   GROUP BY tc.constraint_name;

  IF pk_name IS NOT NULL AND pk_cols <> ARRAY['id'] THEN
    EXECUTE format('ALTER TABLE public.admins DROP CONSTRAINT %I', pk_name);
    pk_name := NULL;
  END IF;
  IF pk_name IS NULL THEN
    ALTER TABLE public.admins ADD CONSTRAINT admins_pkey PRIMARY KEY (id);
  END IF;
END $$;
