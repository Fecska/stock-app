# 📦 Készlet & Rendelés Kezelő Rendszer - Teljes Útmutató

Gratulálok! A teljes rendszer készen van! Ez az útmutató lépésről-lépésre megmutatja, hogyan kell beállítani és használni.

---

## 🎯 Mit tud a rendszer?

### Alapvető funkciók
✅ **Készlet kezelés** - Termékek hozzáadása, készlet módosítása (+/-), alacsony készlet riasztás
✅ **Rendelések** - Új rendelés létrehozása aviation-specifikus mezőkkel
✅ **Valós idejű frissítés** - Ha egy kolléga módosít valamit, azonnal látod (multi-user)
✅ **Státusz kezelés** - 7 különböző státusz színkódolással
✅ **Nyomtatás** - Egy vagy több rendelés egyszerre nyomtatható
✅ **Automatikus készlet csökkentés** - CONFIRM gombra automatikusan csökken a stock

### Haladó funkciók
✅ **Keresés és szűrés** - Keresés part number, NRC, plane registration, stb. alapján
✅ **Dátum szűrés** - Rendelések szűrése dátum tartomány szerint
✅ **Státusz szűrés** - Csak bizonyos státuszú rendelések megjelenítése
✅ **Lapozás** - 12 rendelés oldalanként
✅ **Beállítások mentése** - Font méret, színek, szűrők mentése felhasználónként
✅ **Egyéni sor színek** - Kézi színek alkalmazása kiválasztott sorokra
✅ **Excel import** - Készlet ellenőrzés Excel adatok beillesztésével
✅ **Presence indicator** - Látod, hogy más felhasználók melyik rendelésen dolgoznak
✅ **Per-row printing** - Minden sornak saját nyomtatás gombja

---

## 🚀 LÉPÉS 1: Supabase beállítás

### 1.1. Menj a Supabase-be
1. Nyisd meg: [https://supabase.com](https://supabase.com)
2. Jelentkezz be (vagy regisztrálj ha nincs még fiókod)
3. Kattints a **"New Project"** gombra
4. Add meg a projekt nevét (pl. "stock-app")
5. Válassz jelszót az adatbázishoz (ÍRD FEL!)
6. Válaszd ki a régiót (Europe West ajánlott)

### 1.2. Futtasd le az SQL kódot

**FONTOS:** A migrations mappában található SQL fájlokat sorrendben kell futtatni!

#### Migration 001 - Orders table bővítés

1. A Supabase dashboard bal oldalán kattints a **"SQL Editor"** menüre
2. Kattints a **"New Query"** gombra
3. Másold be a `migrations/001_extend_orders_table.sql` tartalmát, vagy használd az alábbi összevont SQL kódot:

```sql
-- 1️⃣ TERMÉKEK tábla (products)
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  stock_qty INTEGER DEFAULT 0,
  min_qty INTEGER DEFAULT 0,
  location TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2️⃣ RENDELÉSEK tábla (orders) - KIBŐVÍTETT VERZIÓ
CREATE TABLE orders (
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

  -- Eredeti mezők
  customer_name TEXT,
  status TEXT DEFAULT 'PENDING',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexek a gyors kereséshez
CREATE INDEX idx_orders_part_no ON orders(part_no);
CREATE INDEX idx_orders_plane_registration ON orders(plane_registration);
CREATE INDEX idx_orders_nrc_number ON orders(nrc_number);
CREATE INDEX idx_orders_ordered_date ON orders(ordered_date);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_ordered_by ON orders(ordered_by);

-- 3️⃣ RENDELÉSI TÉTELEK tábla (order_items)
CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id),
  qty INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4️⃣ VALÓS IDEJŰ FRISSÍTÉSEK engedélyezése (MINDEN TÁBLÁHOZ)
ALTER PUBLICATION supabase_realtime ADD TABLE products;
ALTER PUBLICATION supabase_realtime ADD TABLE orders;
ALTER PUBLICATION supabase_realtime ADD TABLE order_items;
ALTER PUBLICATION supabase_realtime ADD TABLE user_settings;
ALTER PUBLICATION supabase_realtime ADD TABLE order_row_colors;
ALTER PUBLICATION supabase_realtime ADD TABLE order_presence;

-- 5️⃣ AUTOMATIKUS updated_at frissítés
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER orders_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

-- 6️⃣ CONFIRM funkció (készlet csökkentés)
CREATE OR REPLACE FUNCTION confirm_order(p_order_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE products p
  SET stock_qty = stock_qty - oi.qty
  FROM order_items oi
  WHERE oi.order_id = p_order_id AND oi.product_id = p.id;

  UPDATE orders SET status = 'CONFIRMED' WHERE id = p_order_id;
END;
$$ LANGUAGE plpgsql;

-- 7️⃣ ÚJ TÁBLÁK (user_settings, order_row_colors, order_presence)

-- User settings tábla (beállítások mentése)
CREATE TABLE user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  setting_name TEXT NOT NULL,
  setting_value JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, setting_name)
);

-- Order row colors tábla (egyéni sor színek)
CREATE TABLE order_row_colors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  background_color TEXT,
  text_color TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(order_id, user_id)
);

-- Order presence tábla (multi-user presence tracking)
CREATE TABLE order_presence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  last_seen TIMESTAMPTZ DEFAULT now(),
  UNIQUE(order_id, user_id)
);

-- Cleanup function régi presence rekordokhoz
CREATE OR REPLACE FUNCTION cleanup_stale_presence()
RETURNS void AS $$
BEGIN
  DELETE FROM order_presence
  WHERE last_seen < now() - interval '5 minutes';
END;
$$ LANGUAGE plpgsql;

-- 8️⃣ BIZTONSÁGI SZABÁLYOK (RLS)
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_row_colors ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_presence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON products FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow all for authenticated users" ON orders FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow all for authenticated users" ON order_items FOR ALL TO authenticated USING (true);

-- User settings: csak saját beállítások
CREATE POLICY "Users can manage own settings" ON user_settings FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Order row colors: mindenki olvashat, de csak saját színeket módosíthat
CREATE POLICY "Allow read for authenticated" ON order_row_colors FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Users manage own colors" ON order_row_colors FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own colors" ON order_row_colors FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own colors" ON order_row_colors FOR DELETE USING (auth.uid() = user_id);

-- Order presence: mindenki látja ki van online, de csak saját presence-t módosít
CREATE POLICY "Allow read presence" ON order_presence FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Users insert own presence" ON order_presence FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own presence" ON order_presence FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own presence" ON order_presence FOR DELETE USING (auth.uid() = user_id);

-- 9️⃣ STÁTUSZ CONSTRAINT frissítés (7 új státusz)
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
CHECK (status IN (
  'PENDING',
  'CONFIRMED',
  'READY_TO_PICKUP',
  'CANCELLED',
  'Stock Deb',
  'Stock Other Branch',
  'In Order'
));

-- 🔟 TESZT ADATOK
INSERT INTO products (sku, name, stock_qty, min_qty) VALUES
  ('SKU001', 'Laptop Dell XPS', 15, 5),
  ('SKU002', 'iPhone 15 Pro', 25, 10),
  ('SKU003', 'Samsung Monitor 27"', 8, 3),
  ('SKU004', 'Logitech MX Master', 30, 10),
  ('SKU005', 'MacBook Pro M3', 5, 2);
```

4. Kattints a **"Run"** gombra (vagy nyomj F5-öt)
5. Ha minden jól megy, zöld pipa jelenik meg ✅

### 1.3. Hozz létre egy felhasználót
1. Bal oldali menüben kattints: **"Authentication"** → **"Users"**
2. Kattints: **"Add User"** → **"Create new user"**
3. Adj meg egy email címet (pl. `admin@example.com`)
4. Adj meg egy jelszót (pl. `password123`)
5. Kattints **"Create user"**

### 1.4. Másold ki az API kulcsokat
1. Bal oldali menüben kattints: **"Settings"** (fogaskerék ikon)
2. Kattints: **"API"**
3. Másold ki ezeket:
   - **Project URL** (pl. `https://xxxxx.supabase.co`)
   - **anon public** kulcs (hosszú szöveg)

---

## 🔧 LÉPÉS 2: Környezeti változók beállítása

1. A projekt mappádban másold át a `.env.local.example` fájlt `.env.local` néven:
   ```bash
   copy .env.local.example .env.local
   ```

2. Nyisd meg a `.env.local` fájlt VS Code-ban

3. Cseréld ki az értékeket a Supabase-ből kimásoltakra:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   ```

4. Mentsd el (Ctrl+S)

---

## ▶️ LÉPÉS 3: Alkalmazás indítása

1. Nyisd meg a terminált VS Code-ban (Ctrl+ö vagy Terminal → New Terminal)

2. Futtasd le ezeket a parancsokat:
   ```bash
   npm install
   npm run dev
   ```

3. Várj pár másodpercet, amíg elindul

4. Nyisd meg a böngészőt: **http://localhost:3000**

---

## 🎮 Használat

### Első bejelentkezés
1. Menj a login oldalra: `http://localhost:3000/login`
2. Jelentkezz be a Supabase-ben létrehozott felhasználóval
3. Automatikusan átirányít a **Készlet** oldalra

### Készlet kezelés (`/products`)
- **Új termék**: Kattints az "Új termék" gombra
- **Készlet növelés/csökkentés**: Használd a `+` és `−` gombokat
- **Valós idejű**: Ha egy másik ablakban is be vagy lépve, látni fogod a változásokat

### Rendelések (`/orders`)
- **Új rendelés**: Kattints az "Új rendelés" gombra
- **Rendelés megnyitása**: Kattints egy sorra
- **Többes kijelölés**: Pipáld ki a rendeléseket
- **Nyomtatás**: Kattints a "Nyomtatás" gombra

### Rendelés részletek (`/orders/[id]`)
- **Tétel hozzáadása**: Válassz terméket és add meg a mennyiséget
- **Tétel törlése**: Kattints a "Törlés" gombra (csak PENDING állapotban)
- **CONFIRM**: Csökkenti a készletet és CONFIRMED állapotra vált
- **READY TO PICKUP**: Átállítja készre (csak CONFIRMED után)
- **CANCEL**: Törli a rendelést (bármikor)
- **Nyomtatás**: Kattints a "Nyomtatás" gombra

---

## 🔄 Valós idejű működés

A rendszer automatikusan frissít, ha:
- Egy másik felhasználó módosít egy terméket
- Valaki új rendelést hoz létre
- Valaki tételt ad hozzá egy rendeléshez
- Státusz változik

**Tipp:** Nyisd meg két böngésző ablakban és próbáld ki!

---

## 📊 Adatbázis struktúra

### `products` tábla
- `id`: UUID (egyedi azonosító)
- `sku`: Termék kód (egyedi)
- `name`: Termék név
- `stock_qty`: Készlet mennyiség
- `min_qty`: Minimum készlet (alacsony készlet figyelmeztetéshez)
- `location`: Raktári helyszín (opcionális)

### `orders` tábla (KIBŐVÍTETT)
- `id`: UUID
- `order_no`: Rendelésszám (pl. ORD-1234567890)
- **`part_no`**: Alkatrész szám (PN1234, PN9676)
- **`nrc_number`**: NRC tracking szám (NRC001A, NRC002B)
- **`ordered_by`**: Rendelő neve/cég (John Doe, ABC Aviation)
- **`plane_registration`**: Repülőgép azonosító (HA-XYZ, LN-12345)
- **`zone`**: Zóna (A, B, vagy üres)
- **`note`**: Megjegyzés (Urgen, Routine check, stb.)
- **`alt_pn`**: Alternatív alkatrész szám (ALT1234)
- **`stock_deb`**: Stock debit info (dátum, szám, vagy üres)
- **`ordered_date`**: Rendelés dátuma
- **`eta`**: Becsült érkezési idő
- `customer_name`: Vevő neve (opcionális, régi mező)
- `status`: PENDING / CONFIRMED / READY_TO_PICKUP / CANCELLED / **Stock Deb** / **Stock Other Branch** / **In Order**

### `user_settings` tábla (ÚJ)
- Felhasználói beállítások tárolása (fontSize, fontColor, rowColor, szűrők)
- JSONB formátumban rugalmas tárolás

### `order_row_colors` tábla (ÚJ)
- Egyéni sor színek tárolása rendelésenként
- Automatikus státusz színek felülírása

### `order_presence` tábla (ÚJ)
- Multi-user presence tracking
- Látható, hogy ki dolgozik melyik rendelésen

### `order_items` tábla
- `id`: UUID
- `order_id`: Kapcsolódó rendelés
- `product_id`: Kapcsolódó termék
- `qty`: Mennyiség

---

## 🐛 Gyakori problémák

### "Cannot connect to Supabase"
- Ellenőrizd a `.env.local` fájlt
- Bizonyosodj meg róla, hogy a Supabase projekt fut
- Próbáld újraindítani: `npm run dev`

### "Authentication failed"
- Ellenőrizd, hogy létrehoztad-e a felhasználót a Supabase-ben
- Próbáld meg újra regisztrálni: **Authentication → Users → Add User**

### "Table does not exist"
- Ellenőrizd, hogy lefutott-e az SQL script
- Menj a **SQL Editor**-be és futtasd újra

### Nem frissül valós időben
- Ellenőrizd, hogy lefutott-e ez a sor:
  ```sql
  ALTER PUBLICATION supabase_realtime ADD TABLE products;
  ```
- Próbáld újra futtatni az SQL scriptet

---

## 🎉 Készen vagy!

Most már van egy teljes, működő készlet és rendelés kezelő rendszered!

**Következő lépések:**
1. Próbáld ki minden funkciót
2. Adj hozzá több terméket
3. Hozz létre rendeléseket
4. Nyisd meg két ablakban és nézd meg a valós idejű frissítést!

---

**Kérdésed van?** Írj nyugodtan! 🚀
