-- Migration 003: Row Color Customization Table
-- Stores manual color overrides per order (defaults to status-based colors)

-- Create order_row_colors table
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

-- Enable Row Level Security
ALTER TABLE order_row_colors ENABLE ROW LEVEL SECURITY;

-- Create RLS policies: All authenticated users can read/write (shared across team)
CREATE POLICY "Allow read for authenticated" ON order_row_colors
FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Allow insert for authenticated" ON order_row_colors
FOR INSERT
WITH CHECK (auth.role() = 'authenticated' AND auth.uid() = user_id);

CREATE POLICY "Allow update for authenticated" ON order_row_colors
FOR UPDATE
USING (auth.role() = 'authenticated' AND auth.uid() = user_id)
WITH CHECK (auth.role() = 'authenticated' AND auth.uid() = user_id);

CREATE POLICY "Allow delete for authenticated" ON order_row_colors
FOR DELETE
USING (auth.role() = 'authenticated' AND auth.uid() = user_id);

-- Add to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE order_row_colors;

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_order_row_colors_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER order_row_colors_updated_at
BEFORE UPDATE ON order_row_colors
FOR EACH ROW
EXECUTE FUNCTION update_order_row_colors_updated_at();

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_order_row_colors_order_id ON order_row_colors(order_id);
CREATE INDEX IF NOT EXISTS idx_order_row_colors_user_id ON order_row_colors(user_id);

-- Add comment to document the table
COMMENT ON TABLE order_row_colors IS 'Stores manual color overrides for orders - defaults to automatic status-based colors';
