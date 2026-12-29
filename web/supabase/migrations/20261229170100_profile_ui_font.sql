-- profile_ui_font — display font per user (src/app/font.ts FONTS).
-- NULL = never set (the device value gets pushed up, like signal_pos).

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ui_font text;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_ui_font_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_ui_font_check CHECK (ui_font IN ('gothic', 'hitmarker'));
GRANT SELECT (ui_font), UPDATE (ui_font) ON public.profiles TO authenticated;
