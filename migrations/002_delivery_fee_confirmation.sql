ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_fee_pending boolean NOT NULL DEFAULT false;
