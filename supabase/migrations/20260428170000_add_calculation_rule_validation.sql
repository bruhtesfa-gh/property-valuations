-- Treat max_area >= 999999 as an unlimited range sentinel.
ALTER TABLE public.calculation_rules
  ADD CONSTRAINT calculation_rules_min_area_non_negative CHECK (min_area >= 0);

CREATE OR REPLACE FUNCTION public.validate_calculation_rule()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  rule_entry RECORD;
  threshold_value DOUBLE PRECISION;
  discount_value DOUBLE PRECISION;
BEGIN
  IF NEW.min_area < 0 THEN
    RAISE EXCEPTION 'minArea must be greater than or equal to 0';
  END IF;

  IF NEW.max_area < NEW.min_area THEN
    RAISE EXCEPTION 'maxArea must be greater than minArea';
  END IF;

  IF jsonb_typeof(NEW.calculation_rule) <> 'object' THEN
    RAISE EXCEPTION 'calculationRule must be a JSON object';
  END IF;

  FOR rule_entry IN SELECT key, value FROM jsonb_each_text(NEW.calculation_rule)
  LOOP
    IF rule_entry.key !~ '^[0-9]+(\.[0-9]+)?$' THEN
      RAISE EXCEPTION 'calculationRule threshold "%" must be numeric', rule_entry.key;
    END IF;

    IF rule_entry.value !~ '^[0-9]+(\.[0-9]+)?$' THEN
      RAISE EXCEPTION 'calculationRule discount for threshold "%" must be numeric', rule_entry.key;
    END IF;

    threshold_value := rule_entry.key::DOUBLE PRECISION;
    discount_value := rule_entry.value::DOUBLE PRECISION;

    IF threshold_value <= 0 THEN
      RAISE EXCEPTION 'calculationRule thresholds must be greater than 0';
    END IF;

    IF NEW.max_area < 999999 AND threshold_value > NEW.max_area THEN
      RAISE EXCEPTION 'calculationRule thresholds must not exceed maxArea';
    END IF;

    IF discount_value < 0 OR discount_value > 1 THEN
      RAISE EXCEPTION 'calculationRule discount rates must be between 0 and 1';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_calculation_rule_trigger ON public.calculation_rules;

CREATE TRIGGER validate_calculation_rule_trigger
BEFORE INSERT OR UPDATE ON public.calculation_rules
FOR EACH ROW
EXECUTE FUNCTION public.validate_calculation_rule();
