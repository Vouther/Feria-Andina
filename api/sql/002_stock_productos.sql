ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS stock integer CHECK (stock >= 0);
