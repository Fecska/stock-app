-- Migration 004: Presence Tracking System
-- Tracks which users are viewing/editing which orders for real-time collaboration

-- Create order_presence table
CREATE TABLE IF NOT EXISTS order_presence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  last_seen TIMESTAMPTZ DEFAULT now(),
  UNIQUE(order_id, user_id)
);

-- Enable Row Level Security
ALTER TABLE order_presence ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Allow read for authenticated" ON order_presence
FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Users can insert own presence" ON order_presence
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own presence" ON order_presence
FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own presence" ON order_presence
FOR DELETE
USING (auth.uid() = user_id);

-- Add to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE order_presence;

-- Auto-cleanup function for stale presence records (older than 5 minutes)
CREATE OR REPLACE FUNCTION cleanup_stale_presence()
RETURNS void AS $$
BEGIN
  DELETE FROM order_presence
  WHERE last_seen < now() - interval '5 minutes';
END;
$$ LANGUAGE plpgsql;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_order_presence_order_id ON order_presence(order_id);
CREATE INDEX IF NOT EXISTS idx_order_presence_user_id ON order_presence(user_id);
CREATE INDEX IF NOT EXISTS idx_order_presence_last_seen ON order_presence(last_seen);

-- Add comment to document the table
COMMENT ON TABLE order_presence IS 'Tracks user presence on orders for multi-user collaboration - auto-cleanup after 5 minutes';

-- Note: To run cleanup periodically, you can use pg_cron or manually trigger:
-- SELECT cleanup_stale_presence();
