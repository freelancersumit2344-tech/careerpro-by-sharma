-- Keep payment amount validation compatible with the current database-driven
-- CareerPro plan catalogue. Amounts are stored in paise; catalog prices may change.
alter table public.careerpro_payments
  drop constraint if exists careerpro_payments_amount_check;

alter table public.careerpro_payments
  add constraint careerpro_payments_amount_check
  check (amount >= 0);
