-- ═══════════════════════════════════════════════════════════════════════════════
-- FIX: Allow anonymous (non-authenticated) users to read orders
-- ═══════════════════════════════════════════════════════════════════════════════
-- Ez lehetővé teszi hogy bejelentkezés nélkül is látszódjanak a rendelések

-- ORDERS táblához hozzáadjuk az anonymous read policy-t
DROP POLICY IF EXISTS "Allow read for anonymous users" ON orders;
CREATE POLICY "Allow read for anonymous users"
  ON orders FOR SELECT
  TO anon
  USING (true);

-- ORDERS táblához hozzáadjuk az anonymous insert/update/delete policy-t (opcionális)
-- Ha azt szeretnéd hogy bejelentkezés nélkül is lehessen rendelést létrehozni/módosítani:
DROP POLICY IF EXISTS "Allow all for anonymous users" ON orders;
CREATE POLICY "Allow all for anonymous users"
  ON orders FOR ALL
  TO anon
  USING (true)
  WITH CHECK (true);

-- ═══════════════════════════════════════════════════════════════════════════════
-- ✅ KÉSZ!
-- ═══════════════════════════════════════════════════════════════════════════════
-- Most már minden számítógépen látszódnak a rendelések, bejelentkezés nélkül is!
