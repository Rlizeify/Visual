-- profile_signal_colors — per-user positive / negative "signal" colors that
-- pair with the accent (src/app/accent.ts SIGNALS). 'auto' = the accent's
-- default pair; NULL = never set (the device value gets pushed up, like
-- accent_color). Additive: two nullable columns, checks, column grants
-- matching accent_color (profiles uses column-level grants).

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS signal_pos text,
  ADD COLUMN IF NOT EXISTS signal_neg text;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_signal_pos_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_signal_pos_check
  CHECK (signal_pos IN ('auto', 'green', 'gold', 'amber', 'orange', 'coral', 'sky'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_signal_neg_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_signal_neg_check
  CHECK (signal_neg IN ('auto', 'green', 'gold', 'amber', 'orange', 'coral', 'sky'));

GRANT SELECT (signal_pos, signal_neg), UPDATE (signal_pos, signal_neg) ON public.profiles TO authenticated;

-- Verify:
--   SELECT column_name, privilege_type FROM information_schema.column_privileges
--   WHERE table_name = 'profiles' AND grantee = 'authenticated' AND column_name LIKE 'signal_%';
