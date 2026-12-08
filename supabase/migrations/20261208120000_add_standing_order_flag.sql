-- "Standing order" (הוראת קבע) flag, independent of payment_method, so a
-- recurring credit-card charge stays payment_method = 'credit' (and keeps
-- counting in credit totals) while still being marked as a standing order.
-- Rules carry it; expenses classified by a rule inherit it.
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS is_standing_order BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.expense_rules ADD COLUMN IF NOT EXISTS is_standing_order BOOLEAN NOT NULL DEFAULT false;
