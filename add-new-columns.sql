-- ═══════════════════════════════════════════════════════════════
-- ÚJ OSZLOPOK HOZZÁADÁSA AZ ORDERS TÁBLÁHOZ
-- ═══════════════════════════════════════════════════════════════

-- 10 új oszlop hozzáadása
ALTER TABLE orders ADD COLUMN IF NOT EXISTS mechanic_notes TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS ea_note TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS inspector_note TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS qa_note TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_info TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_no TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cost TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS priority TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS remarks TEXT;

-- Új státuszok hozzáadása a constraint-hez
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
CHECK (status IN (
  'PENDING',
  'CONFIRMED',
  'READY_TO_PICKUP',
  'CANCELLED',
  'Stock Deb',
  'Stock Other Branch',
  'In Order',
  'Particular Issue',
  'Ready to Issue',
  'Ready to Pick Up',
  'Issued'
));

-- ✅ KÉSZ!
-- Most már minden új oszlop és státusz elérhető!
