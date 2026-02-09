-- Migration 001: Extend Orders Table
-- Adds aviation-specific fields for comprehensive order tracking

-- Add new columns to orders table
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS part_no TEXT,
ADD COLUMN IF NOT EXISTS nrc_number TEXT,
ADD COLUMN IF NOT EXISTS ordered_by TEXT,
ADD COLUMN IF NOT EXISTS plane_registration TEXT,
ADD COLUMN IF NOT EXISTS zone TEXT,
ADD COLUMN IF NOT EXISTS note TEXT,
ADD COLUMN IF NOT EXISTS alt_pn TEXT,
ADD COLUMN IF NOT EXISTS stock_deb TEXT,
ADD COLUMN IF NOT EXISTS ordered_date DATE,
ADD COLUMN IF NOT EXISTS eta DATE;

-- Add constraint for zone (must be A, B, or blank/null)
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_zone_check;
ALTER TABLE orders ADD CONSTRAINT orders_zone_check
CHECK (zone IN ('A', 'B', '') OR zone IS NULL);

-- Update status constraint to include new statuses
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

-- Create indexes for better search performance
CREATE INDEX IF NOT EXISTS idx_orders_part_no ON orders(part_no);
CREATE INDEX IF NOT EXISTS idx_orders_plane_registration ON orders(plane_registration);
CREATE INDEX IF NOT EXISTS idx_orders_nrc_number ON orders(nrc_number);
CREATE INDEX IF NOT EXISTS idx_orders_ordered_date ON orders(ordered_date);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_ordered_by ON orders(ordered_by);

-- Ensure realtime publication includes orders table (should already be enabled)
ALTER PUBLICATION supabase_realtime ADD TABLE orders;

-- Add comment to document the migration
COMMENT ON TABLE orders IS 'Orders table with extended fields for aviation parts tracking';
