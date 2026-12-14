BEGIN;
CREATE TABLE IF NOT EXISTS products (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id smallint NOT NULL,
  name varchar(120) NOT NULL CHECK (btrim(name) <> ''),
  brand varchar(80) CHECK (btrim(brand) <> ''),
  category varchar(80) NOT NULL CHECK (btrim(category) <> ''),
  presentation varchar(120) NOT NULL CHECK (btrim(presentation) <> ''),
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 1 AND 999999999),
  observed_on date NOT NULL CHECK (observed_on <= (now() AT TIME ZONE 'America/Guatemala')::date),
  UNIQUE NULLS NOT DISTINCT (store_id, name, brand, category, presentation, observed_on, price_cents)
);
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_store_id_check;
ALTER TABLE products ADD CONSTRAINT products_store_id_check CHECK (store_id BETWEEN 1 AND 4);
COMMIT;
