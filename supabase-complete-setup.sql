-- ═══════════════════════════════════════════════════════════════════════════════
-- 📦 KÉSZLET & RENDELÉS KEZELŐ RENDSZER - TELJES SQL SETUP
-- ═══════════════════════════════════════════════════════════════════════════════
-- Ez a script mindent beállít amit szükséges a Supabase-ben.
-- Egyszerűen másold be a Supabase SQL Editor-ba és futtasd le (F5 vagy Run gomb).
-- ═══════════════════════════════════════════════════════════════════════════════

-- 🔧 1. TÁBLÁK LÉTREHOZÁSA
-- ═══════════════════════════════════════════════════════════════════════════════

-- 📦 PRODUCTS tábla (Termékek/Készlet)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  stock_qty INTEGER DEFAULT 0,
  min_qty INTEGER DEFAULT 0,
  location TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 📋 ORDERS tábla (Rendelések - Aviation specifikus)
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT UNIQUE NOT NULL,

  -- Aviation-specifikus mezők
  part_no TEXT,
  nrc_number TEXT,
  ordered_by TEXT,
  plane_registration TEXT,
  zone TEXT CHECK (zone IN ('A', 'B', '') OR zone IS NULL),
  note TEXT,
  alt_pn TEXT,
  stock_deb TEXT,
  ordered_date DATE,
  eta DATE,

  -- Általános mezők
  customer_name TEXT,
  status TEXT DEFAULT 'PENDING' CHECK (status IN (
    'PENDING',
    'CONFIRMED',
    'READY_TO_PICKUP',
    'CANCELLED',
    'Stock Deb',
    'Stock Other Branch',
    'In Order'
  )),

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 🛒 ORDER_ITEMS tábla (Rendelési tételek)
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 👤 USER_SETTINGS tábla (Felhasználói beállítások)
CREATE TABLE IF NOT EXISTS user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  setting_name TEXT NOT NULL,
  setting_value JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, setting_name)
);

-- 🎨 ORDER_ROW_COLORS tábla (Egyéni sor színek)
CREATE TABLE IF NOT EXISTS order_row_colors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  background_color TEXT,
  text_color TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(order_id, user_id)
);

-- 👥 ORDER_PRESENCE tábla (Multi-user presence tracking)
CREATE TABLE IF NOT EXISTS order_presence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  last_seen TIMESTAMPTZ DEFAULT now(),
  UNIQUE(order_id, user_id)
);

-- 🔧 2. INDEXEK LÉTREHOZÁSA (Gyors kereséshez)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_orders_part_no ON orders(part_no);
CREATE INDEX IF NOT EXISTS idx_orders_nrc_number ON orders(nrc_number);
CREATE INDEX IF NOT EXISTS idx_orders_ordered_by ON orders(ordered_by);
CREATE INDEX IF NOT EXISTS idx_orders_plane_registration ON orders(plane_registration);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_ordered_date ON orders(ordered_date);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);

CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_products_stock_qty ON products(stock_qty);

CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_order_row_colors_order_id ON order_row_colors(order_id);
CREATE INDEX IF NOT EXISTS idx_order_presence_order_id ON order_presence(order_id);

-- 🔧 3. AUTOMATIKUS TIMESTAMP FRISSÍTÉS
-- ═══════════════════════════════════════════════════════════════════════════════

-- Funkció: updated_at mező automatikus frissítése
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: products tábla
DROP TRIGGER IF EXISTS products_updated_at ON products;
CREATE TRIGGER products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger: orders tábla
DROP TRIGGER IF EXISTS orders_updated_at ON orders;
CREATE TRIGGER orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger: user_settings tábla
DROP TRIGGER IF EXISTS user_settings_updated_at ON user_settings;
CREATE TRIGGER user_settings_updated_at
    BEFORE UPDATE ON user_settings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger: order_row_colors tábla
DROP TRIGGER IF EXISTS order_row_colors_updated_at ON order_row_colors;
CREATE TRIGGER order_row_colors_updated_at
    BEFORE UPDATE ON order_row_colors
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 🔧 4. RENDELÉS CONFIRM FUNKCIÓ (Készlet csökkentés)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION confirm_order(p_order_id UUID)
RETURNS void AS $$
BEGIN
  -- Készlet csökkentése a rendelési tételek alapján
  UPDATE products p
  SET stock_qty = stock_qty - oi.qty
  FROM order_items oi
  WHERE oi.order_id = p_order_id
    AND oi.product_id = p.id
    AND p.stock_qty >= oi.qty; -- Csak ha van elég készlet

  -- Rendelés státusz frissítése
  UPDATE orders
  SET status = 'CONFIRMED', updated_at = now()
  WHERE id = p_order_id;
END;
$$ LANGUAGE plpgsql;

-- 🔧 5. PRESENCE CLEANUP FUNKCIÓ (Régi presence rekordok törlése)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION cleanup_stale_presence()
RETURNS void AS $$
BEGIN
  DELETE FROM order_presence
  WHERE last_seen < now() - interval '5 minutes';
END;
$$ LANGUAGE plpgsql;

-- 🔧 6. VALÓS IDEJŰ FRISSÍTÉSEK ENGEDÉLYEZÉSE
-- ═══════════════════════════════════════════════════════════════════════════════

-- Realtime publication létrehozása ha még nem létezik
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- Táblák hozzáadása a realtime publication-höz
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE products;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE orders;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE order_items;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE user_settings;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE order_row_colors;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE order_presence;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END $$;

-- 🔧 7. ROW LEVEL SECURITY (RLS) BEÁLLÍTÁSOK
-- ═══════════════════════════════════════════════════════════════════════════════

-- RLS engedélyezése minden táblán
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_row_colors ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_presence ENABLE ROW LEVEL SECURITY;

-- 📦 PRODUCTS policies (Mindenki láthatja és módosíthatja)
DROP POLICY IF EXISTS "Allow all for authenticated users" ON products;
CREATE POLICY "Allow all for authenticated users"
  ON products FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 📋 ORDERS policies (Mindenki láthatja és módosíthatja)
DROP POLICY IF EXISTS "Allow all for authenticated users" ON orders;
CREATE POLICY "Allow all for authenticated users"
  ON orders FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 🛒 ORDER_ITEMS policies (Mindenki láthatja és módosíthatja)
DROP POLICY IF EXISTS "Allow all for authenticated users" ON order_items;
CREATE POLICY "Allow all for authenticated users"
  ON order_items FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 👤 USER_SETTINGS policies (Csak saját beállítások)
DROP POLICY IF EXISTS "Users can manage own settings" ON user_settings;
CREATE POLICY "Users can manage own settings"
  ON user_settings FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 🎨 ORDER_ROW_COLORS policies
DROP POLICY IF EXISTS "Allow read for authenticated" ON order_row_colors;
DROP POLICY IF EXISTS "Users manage own colors" ON order_row_colors;
DROP POLICY IF EXISTS "Users update own colors" ON order_row_colors;
DROP POLICY IF EXISTS "Users delete own colors" ON order_row_colors;

CREATE POLICY "Allow read for authenticated"
  ON order_row_colors FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Users manage own colors"
  ON order_row_colors FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own colors"
  ON order_row_colors FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own colors"
  ON order_row_colors FOR DELETE
  USING (auth.uid() = user_id);

-- 👥 ORDER_PRESENCE policies
DROP POLICY IF EXISTS "Allow read presence" ON order_presence;
DROP POLICY IF EXISTS "Users insert own presence" ON order_presence;
DROP POLICY IF EXISTS "Users update own presence" ON order_presence;
DROP POLICY IF EXISTS "Users delete own presence" ON order_presence;

CREATE POLICY "Allow read presence"
  ON order_presence FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Users insert own presence"
  ON order_presence FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own presence"
  ON order_presence FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own presence"
  ON order_presence FOR DELETE
  USING (auth.uid() = user_id);

-- 🔧 8. TESZT ADATOK BESZÚRÁSA
-- ═══════════════════════════════════════════════════════════════════════════════

-- Termékek (csak ha üres a tábla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM products LIMIT 1) THEN
    INSERT INTO products (sku, name, stock_qty, min_qty, location) VALUES
      ('SKU001', 'Laptop Dell XPS 15', 15, 5, 'Raktár A'),
      ('SKU002', 'iPhone 15 Pro 256GB', 25, 10, 'Raktár A'),
      ('SKU003', 'Samsung Monitor 27" 4K', 8, 3, 'Raktár B'),
      ('SKU004', 'Logitech MX Master 3S', 30, 10, 'Raktár A'),
      ('SKU005', 'MacBook Pro M3 14"', 5, 2, 'Raktár C'),
      ('SKU006', 'Sony WH-1000XM5 Headphones', 20, 8, 'Raktár A'),
      ('SKU007', 'Apple Magic Keyboard', 12, 5, 'Raktár B'),
      ('SKU008', 'Dell UltraSharp 32" Monitor', 6, 2, 'Raktár B'),
      ('SKU009', 'Samsung Galaxy Tab S9', 18, 7, 'Raktár A'),
      ('SKU010', 'Lenovo ThinkPad X1 Carbon', 10, 4, 'Raktár C');
  END IF;
END $$;

-- Rendelések (csak ha üres a tábla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM orders LIMIT 1) THEN
    INSERT INTO orders (
      order_no, part_no, nrc_number, ordered_by, plane_registration,
      zone, note, alt_pn, stock_deb, ordered_date, eta, status
    ) VALUES
      ('ORD-001', 'PN1234', 'NRC001A', 'John Doe', 'HA-XYZ', 'A', 'Urgent delivery', 'ALT1234', '-15', '2024-05-01'::DATE, '2024-05-10'::DATE, 'Stock Deb'),
      ('ORD-002', 'PN5678', 'NRC002B', 'ABC Aviation Ltd.', 'LN-12345', 'B', 'High priority', 'ALT5678', '-7', '2024-04-27'::DATE, '2024-05-05'::DATE, 'Stock Deb'),
      ('ORD-003', 'PN9676', 'NRC002C', 'SkyTech Solutions', 'G-BBCC', '', 'Routine check', 'ALT1266', '', '2024-04-23'::DATE, '2024-04-27'::DATE, 'Stock Other Branch'),
      ('ORD-004', 'PN3456', 'NRC005E', 'John Doe', 'HA-XYZ', 'A', '', '', '', '2024-04-27'::DATE, '2024-04-23'::DATE, 'In Order'),
      ('ORD-005', 'PN6789', 'NRC003B', 'ABC Aviation Ltd.', 'LN-12345', '', 'Check inventory', 'ALT5678', '', '2024-04-27'::DATE, NULL, 'PENDING'),
      ('ORD-006', 'PN9676', 'NRC002C', 'SkyTech Solutions', 'G-BBCC', '', '', '', '', '2024-04-27'::DATE, '2024-04-27'::DATE, 'CONFIRMED'),
      ('ORD-007', 'PN3456', 'NRC005E', 'John Doe', 'HA-XYZ', 'A', 'Routine check', '', '', '2024-04-27'::DATE, '2024-04-27'::DATE, 'READY_TO_PICKUP'),
      ('ORD-008', 'PN6789', 'NRC005F', 'ABC Aviation Ltd.', '', '', 'Fast track', '', '', '2024-04-20'::DATE, '2024-04-27'::DATE, 'CONFIRMED'),
      ('ORD-009', 'PN9676', 'NRC002C', 'SkyTech Solutions', 'G-BBCC', '', '', 'ALT1266', '', '2024-04-27'::DATE, '2024-04-27'::DATE, 'Stock Other Branch'),
      ('ORD-010', 'PN3456', 'NRC005E', 'John Doe', 'HA-XYZ', 'A', '', '', '', '2024-04-23'::DATE, '2024-04-23'::DATE, 'Stock Other Branch'),
      ('ORD-011', 'PN6789', 'NRC0091', 'ABC Aviation Ltd.', 'G-BBCC', '', 'Stock up', '', '', '2024-04-27'::DATE, '2024-04-24'::DATE, 'Stock Other Branch'),
      ('ORD-012', 'PN6843', 'NRC0091', 'Maintenance Inc.', 'EI-YIZLS', 'A', 'High priority', '', '', '2024-04-23'::DATE, '2024-04-23'::DATE, 'In Order'),
      ('ORD-013', 'PN7890', 'NRC0091', 'Quantum Air Services', 'HA-LCRO', 'B', 'Parts for next week', '', '', '2024-04-17'::DATE, '2024-06-14'::DATE, 'CONFIRMED'),
      ('ORD-014', 'PN9982', 'NRC0012L', 'SkyTech Solutions', 'G-BBCC', 'B', 'Cabin parts restock', '', '', '2024-04-10'::DATE, '2024-06-30'::DATE, 'CONFIRMED'),
      ('ORD-015', 'PN2100', 'NRC0012L', 'SkyTech Solutions', 'G-BBCC', 'B', 'Engine components', '', '', '2024-04-10'::DATE, '2024-06-30'::DATE, 'PENDING');
  END IF;
END $$;

-- ═══════════════════════════════════════════════════════════════════════════════
-- ✅ KÉSZ!
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Most már minden be van állítva:
-- ✅ Táblák létrehozva (products, orders, order_items, user_settings, stb.)
-- ✅ Indexek létrehozva (gyors kereséshez)
-- ✅ Triggerek beállítva (automatikus timestamp frissítés)
-- ✅ Valós idejű frissítések engedélyezve
-- ✅ Biztonsági szabályok (RLS) beállítva
-- ✅ Teszt adatok beszúrva
--
-- Következő lépések:
-- 1. Ellenőrizd hogy minden tábla létrejött (bal oldali menü: Table Editor)
-- 2. Hozz létre egy felhasználót (Authentication → Users → Add User)
-- 3. Indítsd el az alkalmazást: npm run dev
-- 4. Jelentkezz be és próbáld ki! 🚀
--
-- ═══════════════════════════════════════════════════════════════════════════════
