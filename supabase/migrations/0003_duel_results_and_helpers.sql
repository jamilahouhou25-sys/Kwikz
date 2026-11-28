-- Kwikz — Migration 0003 : Lien game_results <-> duels, slugs quiz, flou léger médias et statistiques atomiques

ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS blur_light_path text,
  ADD COLUMN IF NOT EXISTS opaque_hash text;

ALTER TABLE public.quiz_questions
  ADD COLUMN IF NOT EXISTS slug text UNIQUE;

ALTER TABLE public.game_results
  ALTER COLUMN session_id DROP NOT NULL;

ALTER TABLE public.game_results
  ADD COLUMN IF NOT EXISTS duel_room_id uuid REFERENCES public.duel_rooms(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS outcome text CHECK (outcome IN ('win', 'loss', 'draw') OR outcome IS NULL);

CREATE UNIQUE INDEX IF NOT EXISTS game_results_duel_room_user_idx
  ON public.game_results (duel_room_id, user_id)
  WHERE duel_room_id IS NOT NULL;

ALTER TABLE public.game_results
  DROP CONSTRAINT IF EXISTS game_results_source_check;

ALTER TABLE public.game_results
  ADD CONSTRAINT game_results_source_check
  CHECK (
    (session_id IS NOT NULL AND duel_room_id IS NULL)
    OR (session_id IS NULL AND duel_room_id IS NOT NULL)
  );

DROP VIEW IF EXISTS public.public_leaderboard_entries;
CREATE VIEW public.public_leaderboard_entries AS
SELECT
  gr.id AS result_id,
  gr.user_id,
  p.username_display,
  p.avatar_id,
  p.public_draft_opt_in,
  gr.mode,
  gr.submode,
  gr.league_filter,
  gr.theme_filter,
  gr.question_count,
  gr.score_numeric,
  gr.max_score,
  gr.outcome,
  CASE
    WHEN gr.mode = 'draft' AND p.public_draft_opt_in = true THEN gr.metadata_json
    WHEN gr.mode = 'draft' THEN jsonb_build_object('formationCode', gr.metadata_json->>'formationCode')
    ELSE '{}'::jsonb
  END AS public_metadata,
  gr.completed_at
FROM public.game_results gr
JOIN public.profiles p ON p.id = gr.user_id
WHERE gr.is_invalidated = false
  AND p.status = 'active';

GRANT SELECT ON public.public_leaderboard_entries TO anon, authenticated;

-- Incrément atomique sécurisé des compteurs quotidiens (appelé uniquement côté serveur)
CREATE OR REPLACE FUNCTION public.increment_analytics_daily(p_metric text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  INSERT INTO public.analytics_daily (day)
  VALUES (v_today)
  ON CONFLICT (day) DO NOTHING;

  IF p_metric = 'new_accounts' THEN
    UPDATE public.analytics_daily SET new_accounts = new_accounts + 1, updated_at = now() WHERE day = v_today;
  ELSIF p_metric = 'completed_guess' THEN
    UPDATE public.analytics_daily SET completed_guess = completed_guess + 1, updated_at = now() WHERE day = v_today;
  ELSIF p_metric = 'completed_draft' THEN
    UPDATE public.analytics_daily SET completed_draft = completed_draft + 1, updated_at = now() WHERE day = v_today;
  ELSIF p_metric = 'completed_quiz' THEN
    UPDATE public.analytics_daily SET completed_quiz = completed_quiz + 1, updated_at = now() WHERE day = v_today;
  ELSIF p_metric = 'completed_duels' THEN
    UPDATE public.analytics_daily SET completed_duels = completed_duels + 1, updated_at = now() WHERE day = v_today;
  END IF;
END;
$$;
