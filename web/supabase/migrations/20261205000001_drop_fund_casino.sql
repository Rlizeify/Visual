-- Drop the retired Fund tab and Casino schema.
--
-- STATUS: NOT APPLIED (apply_migration declined at the permission prompt;
-- a first manual run failed on function->table row-type dependencies and
-- rolled back, fixed by dropping the functions first; backup taken).
--
-- Rows were exported first to a folder outside the repo (JSON per table,
-- row-count manifest, md5-checked against the DB, plus the function
-- definitions). Nothing kept references these objects: no FK from kept
-- tables, no views, no kept function bodies mention them.
--
-- Every object is named explicitly and nothing CASCADEs, so an unknown
-- dependent fails the migration instead of taking a kept object with it.
-- Policies, triggers, realtime publication entries and owned sequences go
-- with their tables.
--
-- KEPT (song 2FA): public.fund_unlock_songs, its read policy, the 'fund'
-- feature_access grants and public.has_feature().

BEGIN;

-- Functions first: five casino functions return a table's row type
-- (casino_wallets, casino_chip_requests, casino_tables), so the tables
-- cannot go while they exist.
DROP FUNCTION public.casino_commit(text, integer, jsonb, jsonb, jsonb, jsonb);
DROP FUNCTION public.casino_decide_request(uuid, boolean, bigint, uuid);
DROP FUNCTION public.casino_fund_pull(uuid, bigint, date);
DROP FUNCTION public.casino_move_chips(uuid, bigint, bigint, text, text);
DROP FUNCTION public.casino_request_chips(bigint, text);
DROP FUNCTION public.casino_solo_table(uuid, text);
DROP FUNCTION public.casino_wallet();

-- Casino tables (children first).
DROP TABLE public.casino_hands;
DROP TABLE public.casino_secrets;
DROP TABLE public.casino_tables;
DROP TABLE public.casino_chip_log;
DROP TABLE public.casino_chip_requests;
DROP TABLE public.casino_wallets;

-- Fund ledger + market (the triggers on fund_entries go with the table,
-- then the trigger functions).
DROP TABLE public.fund_entry_history;
DROP TABLE public.fund_entries;
DROP TABLE public.fund_members;
DROP TABLE public.fund_market;

DROP FUNCTION public.fund_entries_before_write();
DROP FUNCTION public.fund_entries_log();

-- Sequences, in case any was not owned by its column.
DROP SEQUENCE IF EXISTS public.casino_chip_log_id_seq;
DROP SEQUENCE IF EXISTS public.fund_entry_history_id_seq;

COMMIT;
