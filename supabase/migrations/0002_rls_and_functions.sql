-- Kwikz — Migration 0002 : Sécurité RLS, fonctions atomiques et vues publiques sûres
-- Principes :
-- 1. RLS activée sur TOUTES les tables.
-- 2. Refus par défaut.
-- 3. Aucune fuite de réponses cachées, alias, indices futurs, emails ou secrets vers le navigateur.
-- 4. Aucun utilisateur ne peut modifier ses scores officiels, ses rôles ou les résultats d'un autre joueur.

-- Helper : vérifie si l'utilisateur courant est administrateur actif
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = check_user_id
      AND ur.role = 'admin'
      AND p.status = 'active'
  );
$$;

-- Helper : vérifie si un utilisateur est membre d'une salle de duel
CREATE OR REPLACE FUNCTION public.is_duel_member(check_room_id uuid, check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.duel_members dm
    WHERE dm.room_id = check_room_id
      AND dm.user_id = check_user_id
  );
$$;

-- Rate limiting distribué persistant (atomique)
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket_key text,
  p_max_requests int,
  p_window_seconds int
)
RETURNS TABLE(allowed boolean, remaining int, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_reset timestamptz := v_now + make_interval(secs => p_window_seconds);
  v_count int;
  v_current_reset timestamptz;
BEGIN
  INSERT INTO public.rate_limit_buckets (bucket_key, count, reset_at)
  VALUES (p_bucket_key, 1, v_reset)
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    count = CASE
      WHEN public.rate_limit_buckets.reset_at <= v_now THEN 1
      ELSE public.rate_limit_buckets.count + 1
    END,
    reset_at = CASE
      WHEN public.rate_limit_buckets.reset_at <= v_now THEN v_reset
      ELSE public.rate_limit_buckets.reset_at
    END
  RETURNING public.rate_limit_buckets.count, public.rate_limit_buckets.reset_at
  INTO v_count, v_current_reset;

  RETURN QUERY SELECT
    (v_count <= p_max_requests),
    GREATEST(0, p_max_requests - v_count),
    v_current_reset;
END;
$$;

-- Trigger updated_at automatique
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_media_assets_updated_at ON public.media_assets;
CREATE TRIGGER trg_media_assets_updated_at BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_clubs_updated_at ON public.clubs;
CREATE TRIGGER trg_clubs_updated_at BEFORE UPDATE ON public.clubs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_players_updated_at ON public.players;
CREATE TRIGGER trg_players_updated_at BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_player_cards_updated_at ON public.player_cards;
CREATE TRIGGER trg_player_cards_updated_at BEFORE UPDATE ON public.player_cards
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_quiz_questions_updated_at ON public.quiz_questions;
CREATE TRIGGER trg_quiz_questions_updated_at BEFORE UPDATE ON public.quiz_questions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_game_sessions_updated_at ON public.game_sessions;
CREATE TRIGGER trg_game_sessions_updated_at BEFORE UPDATE ON public.game_sessions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Activation RLS sur TOUTES les tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_club_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_clues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.formations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.formation_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_question_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_option_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draft_selections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

-- POLITIQUES RLS
-- Profiles : chaque utilisateur lit/met à jour son propre profil (sauf status/suspension), lecture publique du pseudo via vue dédiée
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (
    auth.uid() = id
    AND status = 'active'
    AND suspension_reason IS NULL
  );

CREATE POLICY "profiles_update_own_safe" ON public.profiles
  FOR UPDATE USING (auth.uid() = id AND status = 'active')
  WITH CHECK (
    auth.uid() = id
    AND status = 'active'
    AND suspension_reason IS NULL
  );

-- user_roles : lecture de son propre rôle ou admin, JAMAIS d'écriture client
CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

-- Contenus publics publiés uniquement (les champs sensibles restent en tables privées sans politique SELECT publique)
CREATE POLICY "leagues_public_read" ON public.leagues
  FOR SELECT USING (status = 'published' OR public.is_admin());

CREATE POLICY "media_assets_public_read" ON public.media_assets
  FOR SELECT USING (
    (status = 'published' AND asset_kind IN ('club_crest', 'brand'))
    OR public.is_admin()
  );

CREATE POLICY "clubs_public_read" ON public.clubs
  FOR SELECT USING (status = 'published' OR public.is_admin());

CREATE POLICY "formations_public_read" ON public.formations
  FOR SELECT USING (is_active = true OR public.is_admin());

CREATE POLICY "formation_slots_public_read" ON public.formation_slots
  FOR SELECT USING (true);

-- Players / Cards : lecture publique limitée aux cartes de draft publiées (les indices, alias et photos mystère restent protégés serveur)
CREATE POLICY "players_admin_or_draft_read" ON public.players
  FOR SELECT USING (status = 'published' OR public.is_admin());

CREATE POLICY "player_cards_published_read" ON public.player_cards
  FOR SELECT USING ((status = 'published' AND is_draft_eligible = true) OR public.is_admin());

-- Tables strictement privées serveur (admin uniquement si besoin via console, jamais de lecture joueur directe)
CREATE POLICY "player_aliases_admin_only" ON public.player_aliases
  FOR SELECT USING (public.is_admin());

CREATE POLICY "player_clues_admin_only" ON public.player_clues
  FOR SELECT USING (public.is_admin());

CREATE POLICY "player_club_history_admin_only" ON public.player_club_history
  FOR SELECT USING (public.is_admin());

CREATE POLICY "quiz_questions_admin_only" ON public.quiz_questions
  FOR SELECT USING (public.is_admin());

CREATE POLICY "quiz_question_translations_admin_only" ON public.quiz_question_translations
  FOR SELECT USING (public.is_admin());

CREATE POLICY "quiz_options_admin_only" ON public.quiz_options
  FOR SELECT USING (public.is_admin());

CREATE POLICY "quiz_option_translations_admin_only" ON public.quiz_option_translations
  FOR SELECT USING (public.is_admin());

-- Sessions, résultats et records : lecture par le propriétaire ou admin ; écriture exclusivement via serveur
CREATE POLICY "game_sessions_select_own" ON public.game_sessions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "game_rounds_select_own" ON public.game_rounds
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.game_sessions gs
      WHERE gs.id = game_rounds.session_id AND (gs.user_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "game_actions_select_own" ON public.game_actions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "draft_selections_select_own" ON public.draft_selections
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.game_sessions gs
      WHERE gs.id = draft_selections.session_id AND (gs.user_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "game_results_select_own_or_admin" ON public.game_results
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "personal_records_select_own" ON public.personal_records
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

-- Duels : lecture strictement limitée aux 2 membres de la salle (et sans révéler les réponses adverses non révélées !)
CREATE POLICY "duel_rooms_member_select" ON public.duel_rooms
  FOR SELECT USING (public.is_duel_member(id) OR public.is_admin());

CREATE POLICY "duel_members_member_select" ON public.duel_members
  FOR SELECT USING (public.is_duel_member(room_id) OR public.is_admin());

CREATE POLICY "duel_rounds_member_select" ON public.duel_rounds
  FOR SELECT USING (public.is_duel_member(room_id) OR public.is_admin());

CREATE POLICY "duel_answers_safe_select" ON public.duel_answers
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR (
      public.is_duel_member(room_id)
      AND EXISTS (
        SELECT 1 FROM public.duel_rounds dr
        WHERE dr.id = duel_answers.round_id
          AND dr.revealed_at IS NOT NULL
      )
    )
  );

-- Audit, analytics et rate limit : admin ou serveur uniquement
CREATE POLICY "admin_audit_logs_admin_only" ON public.admin_audit_logs
  FOR SELECT USING (public.is_admin());

CREATE POLICY "analytics_daily_admin_only" ON public.analytics_daily
  FOR SELECT USING (public.is_admin());

-- Vue publique sûre des classements (aucun email, aucun compte suspendu, aucun résultat invalidé)
CREATE OR REPLACE VIEW public.public_leaderboard_entries AS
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

-- Publication Realtime pour les duels (lecture contrôlée par RLS ci-dessus)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.duel_rooms;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.duel_members;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.duel_rounds;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
