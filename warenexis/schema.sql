-- ═══════════════════════════════════════════════════════════
--  WARENEXIS — Complete Supabase Database Schema (Fixed)
--  Run this in: Supabase Dashboard → SQL Editor
-- ═══════════════════════════════════════════════════════════

-- ── Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ══════════════════════════════════════════════════
--  PROFILES TABLE (extends Supabase auth.users)
-- ══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.profiles (
  id             UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email          TEXT NOT NULL,
  name           TEXT NOT NULL DEFAULT '',
  role           TEXT NOT NULL DEFAULT 'stakeholder' CHECK (role IN ('manager', 'stakeholder', 'admin')),
  company_name   TEXT,
  warehouse_name TEXT,
  warehouse_id   TEXT,
  avatar_url     TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ══════════════════════════════════════════════════
--  WAREHOUSES TABLE
-- ══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.warehouses (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  location    TEXT,
  capacity    INTEGER DEFAULT 10000,
  manager_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status      TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ══════════════════════════════════════════════════
--  PRODUCTS TABLE
-- ══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.products (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                TEXT NOT NULL,
  sku                 TEXT UNIQUE,
  category            TEXT DEFAULT 'General',
  quantity            INTEGER NOT NULL DEFAULT 0,
  unit                TEXT DEFAULT 'units',
  price               NUMERIC(12,2) DEFAULT 0,
  low_stock_threshold INTEGER DEFAULT 10,
  warehouse_id        UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  description         TEXT,
  image_url           TEXT,
  barcode             TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ══════════════════════════════════════════════════
--  TRANSACTIONS TABLE
-- ══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.transactions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('in', 'out', 'adjust', 'transfer_in', 'transfer_out')),
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  note         TEXT DEFAULT '',
  user_id      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name    TEXT,
  timestamp    TIMESTAMPTZ DEFAULT NOW()
);

-- ══════════════════════════════════════════════════
--  ALERTS TABLE
-- ══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.alerts (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id   UUID REFERENCES public.products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('low_stock', 'out_of_stock', 'overstock', 'expiry', 'system')),
  message      TEXT NOT NULL,
  severity     TEXT DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  resolved     BOOLEAN DEFAULT FALSE,
  resolved_at  TIMESTAMPTZ,
  resolved_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ══════════════════════════════════════════════════
--  INDEXES
-- ══════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_products_warehouse     ON public.products(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_products_sku           ON public.products(sku);
CREATE INDEX IF NOT EXISTS idx_transactions_warehouse ON public.transactions(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_transactions_product   ON public.transactions(product_id);
CREATE INDEX IF NOT EXISTS idx_transactions_timestamp ON public.transactions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_warehouse       ON public.alerts(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_alerts_resolved        ON public.alerts(resolved);

-- ══════════════════════════════════════════════════
--  ROW LEVEL SECURITY (RLS)
-- ══════════════════════════════════════════════════

ALTER TABLE public.profiles     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts       ENABLE ROW LEVEL SECURITY;

-- ── Profiles
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT USING (true);

CREATE POLICY "profiles_insert" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- ── Warehouses
CREATE POLICY "warehouses_select" ON public.warehouses
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "warehouses_insert" ON public.warehouses
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('manager', 'admin')
    )
  );

CREATE POLICY "warehouses_update" ON public.warehouses
  FOR UPDATE USING (
    manager_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ── Products (use table-qualified warehouse_id to avoid ambiguity)
CREATE POLICY "products_select" ON public.products
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "products_insert" ON public.products
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      INNER JOIN public.warehouses w ON w.id = products.warehouse_id
      WHERE p.id = auth.uid()
        AND (w.manager_id = auth.uid() OR p.role = 'admin')
    )
  );

CREATE POLICY "products_update" ON public.products
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      INNER JOIN public.warehouses w ON w.id = products.warehouse_id
      WHERE p.id = auth.uid()
        AND (w.manager_id = auth.uid() OR p.role = 'admin')
    )
  );

CREATE POLICY "products_delete" ON public.products
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      INNER JOIN public.warehouses w ON w.id = products.warehouse_id
      WHERE p.id = auth.uid()
        AND (w.manager_id = auth.uid() OR p.role = 'admin')
    )
  );

-- ── Transactions
CREATE POLICY "transactions_select" ON public.transactions
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "transactions_insert" ON public.transactions
  FOR INSERT WITH CHECK (
    auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('manager', 'admin')
    )
  );

-- ── Alerts
CREATE POLICY "alerts_select" ON public.alerts
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "alerts_insert" ON public.alerts
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "alerts_update" ON public.alerts
  FOR UPDATE USING (auth.role() = 'authenticated');

-- ══════════════════════════════════════════════════
--  FUNCTIONS & TRIGGERS
-- ══════════════════════════════════════════════════

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_warehouses_updated_at
  BEFORE UPDATE ON public.warehouses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-create profile row on user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'stakeholder')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ══════════════════════════════════════════════════
--  SEED DATA
--  Explicit ::uuid casts prevent "operator does not
--  exist: uuid = text" errors
-- ══════════════════════════════════════════════════

INSERT INTO public.warehouses (id, name, location, capacity, status) VALUES
  ('11111111-0000-0000-0000-000000000001'::uuid, 'Chennai Central Hub', 'Chennai, Tamil Nadu',   15000, 'active'),
  ('11111111-0000-0000-0000-000000000002'::uuid, 'Bangalore South Hub', 'Bangalore, Karnataka',  12000, 'active'),
  ('11111111-0000-0000-0000-000000000003'::uuid, 'Mumbai West Depot',   'Mumbai, Maharashtra',   18000, 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.products (name, sku, category, quantity, unit, price, low_stock_threshold, warehouse_id) VALUES
  ('Industrial Bearings 6204', 'SKU-0001', 'Mechanical',  450,  'units',   12.50,  50, '11111111-0000-0000-0000-000000000001'::uuid),
  ('Hydraulic Hose 10mm',      'SKU-0002', 'Hydraulics',  320,  'meters',   8.75,  30, '11111111-0000-0000-0000-000000000001'::uuid),
  ('Safety Gloves (L)',        'SKU-0003', 'Safety',     1200,  'pairs',    3.20, 100, '11111111-0000-0000-0000-000000000001'::uuid),
  ('LED Floodlight 100W',      'SKU-0004', 'Electrical',   87,  'units',   45.00,  20, '11111111-0000-0000-0000-000000000001'::uuid),
  ('Steel Bolts M12',          'SKU-0005', 'Fasteners',  8500,  'units',    0.15, 500, '11111111-0000-0000-0000-000000000001'::uuid),
  ('Packing Tape 48mm',        'SKU-0006', 'Packaging',    45,  'rolls',    2.80,  50, '11111111-0000-0000-0000-000000000001'::uuid),
  ('Electric Motor 2HP',       'SKU-0007', 'Electrical',   12,  'units',  280.00,  10, '11111111-0000-0000-0000-000000000002'::uuid),
  ('Conveyor Belt 500mm',      'SKU-0008', 'Mechanical',   28,  'meters',  95.00,   5, '11111111-0000-0000-0000-000000000002'::uuid),
  ('Air Filter HEPA',          'SKU-0009', 'Filtration',  650,  'units',   18.90,  60, '11111111-0000-0000-0000-000000000002'::uuid),
  ('Forklift Battery 48V',     'SKU-0010', 'Power',         4,  'units', 1250.00,   3, '11111111-0000-0000-0000-000000000002'::uuid),
  ('Wooden Pallet Euro',       'SKU-0011', 'Logistics',   380,  'units',   22.00,  50, '11111111-0000-0000-0000-000000000003'::uuid),
  ('Stretch Wrap Film',        'SKU-0012', 'Packaging',   210,  'rolls',   14.50,  25, '11111111-0000-0000-0000-000000000003'::uuid)
ON CONFLICT (sku) DO NOTHING;
