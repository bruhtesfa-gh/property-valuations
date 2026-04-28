
-- Enums
CREATE TYPE public.property_type_enum AS ENUM ('RESIDENTIAL', 'ORGANIZATIONAL');
CREATE TYPE public.transfer_type_enum AS ENUM ('REGULAR', 'AUCTION', 'THIRD_PARTY', 'LOAN');
CREATE TYPE public.currency_enum AS ENUM ('ETB', 'USD');

-- property_types
CREATE TABLE public.property_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type property_type_enum NOT NULL,
  is_diplomatic BOOLEAN NOT NULL DEFAULT false,
  is_commercial BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT no_commercial_residential CHECK (NOT (type = 'RESIDENTIAL' AND is_commercial = true))
);

-- base_prices
CREATE TABLE public.base_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_type_id UUID NOT NULL REFERENCES public.property_types(id) ON DELETE CASCADE,
  type_of_transfer transfer_type_enum NOT NULL,
  price DOUBLE PRECISION NOT NULL,
  currency currency_enum NOT NULL DEFAULT 'ETB',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- calculation_rules
CREATE TABLE public.calculation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_price_id UUID NOT NULL REFERENCES public.base_prices(id) ON DELETE CASCADE,
  min_area INT NOT NULL,
  max_area INT NOT NULL,
  calculation_rule JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_area_range CHECK (max_area >= min_area)
);

-- RLS: open policies (admin app, no auth)
ALTER TABLE public.property_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.base_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calculation_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public all" ON public.property_types FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public all" ON public.base_prices FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "public all" ON public.calculation_rules FOR ALL USING (true) WITH CHECK (true);
