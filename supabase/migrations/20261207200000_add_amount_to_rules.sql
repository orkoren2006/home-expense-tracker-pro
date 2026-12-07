-- Optional amount condition on expense and income rules.
-- amount NULL = match by name only (every existing rule, unchanged behavior).
-- amount set  = match only a transaction with that name AND that amount, so one
-- generic name (e.g. "שיק") can carry several rules, one per recurring amount.
ALTER TABLE public.expense_rules ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2);
ALTER TABLE public.income_rules ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2);

-- Replace the name-only uniqueness with name + amount. NULLS NOT DISTINCT keeps
-- the old guarantee for name-only rules: still at most one per name.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname, conrelid::regclass AS tbl
    FROM pg_constraint
    WHERE contype = 'u'
      AND conrelid IN ('public.expense_rules'::regclass, 'public.income_rules'::regclass)
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
  END LOOP;
END $$;

ALTER TABLE public.expense_rules
  ADD CONSTRAINT expense_rules_household_name_amount_key
  UNIQUE NULLS NOT DISTINCT (household_id, expense_name, amount);

ALTER TABLE public.income_rules
  ADD CONSTRAINT income_rules_household_name_amount_key
  UNIQUE NULLS NOT DISTINCT (household_id, income_name, amount);
