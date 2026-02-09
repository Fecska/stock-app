-- Add order_no column if it doesn't exist
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS order_no TEXT UNIQUE;

-- Create a function to generate order number
CREATE OR REPLACE FUNCTION generate_order_no()
RETURNS TEXT AS $$
DECLARE
  new_order_no TEXT;
  counter INTEGER;
BEGIN
  -- Get the count of existing orders
  SELECT COUNT(*) INTO counter FROM orders;

  -- Generate order number
  new_order_no := 'ORD-' || LPAD((counter + 1)::TEXT, 6, '0');

  -- Make sure it's unique
  WHILE EXISTS (SELECT 1 FROM orders WHERE order_no = new_order_no) LOOP
    counter := counter + 1;
    new_order_no := 'ORD-' || LPAD((counter + 1)::TEXT, 6, '0');
  END LOOP;

  RETURN new_order_no;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-generate order_no
CREATE OR REPLACE FUNCTION set_order_no()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.order_no IS NULL OR NEW.order_no = '' THEN
    NEW.order_no := generate_order_no();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop trigger if exists and create new one
DROP TRIGGER IF EXISTS trigger_set_order_no ON orders;
CREATE TRIGGER trigger_set_order_no
  BEFORE INSERT ON orders
  FOR EACH ROW
  EXECUTE FUNCTION set_order_no();

-- Update existing rows that don't have order_no
WITH numbered_orders AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as rn
  FROM orders
  WHERE order_no IS NULL
)
UPDATE orders
SET order_no = 'ORD-' || LPAD(numbered_orders.rn::TEXT, 6, '0')
FROM numbered_orders
WHERE orders.id = numbered_orders.id;
