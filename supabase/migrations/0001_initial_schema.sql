-- Kwikz — Migration 0001 : Schéma PostgreSQL complet, normalisé et contraint
-- Toutes les dates sont en UTC (timestamptz).
-- Aucune suppression destructrice sur les contenus référencés : utiliser status = 'archived'.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. PROFILS UTILISATEURS & RÔLES
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username_display text NOT NULL,
  username_normalized text NOT NULL UNIQUE,
  avatar_id text NOT NULL DEFAULT 'shield-mint',
  preferred_locale text NOT NULL DEFAULT 'fr' CHECK (preferred_locale IN ('fr', 'en', 'ar')),
  reduced_motion_pref boolean NOT NULL DEFAULT false,
  public_draft_opt_in boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  suspension_reason text,
  username_changed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_len CHECK (char_length(username_display) BETWEEN 3 AND 24),
  CONSTRAINT profiles_username_format CHECK (username_normalized ~ '^[a-z0-9][a-z0-9_-]{1,22}[a-z0-9]$')
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. MÉDIAS & ATTRIBUTIONS
CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  asset_kind text NOT NULL CHECK (asset_kind IN ('player_photo', 'club_crest', 'brand')),
  public_path text,
  blur_heavy_path text,
  blur_medium_path text,
  clear_path text,
  source_url text NOT NULL,
  author text NOT NULL,
  license_code text NOT NULL,
  license_url text NOT NULL,
  attribution_text text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml')),
  width int NOT NULL CHECK (width > 0),
  height int NOT NULL CHECK (height > 0),
  byte_size int NOT NULL CHECK (byte_size > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. LIGUES, CLUBS, JOUEURS & CARTES
CREATE TABLE IF NOT EXISTS public.leagues (
  id text PRIMARY KEY CHECK (id IN ('ligue-1', 'premier-league', 'la-liga', 'serie-a', 'bundesliga')),
  slug text NOT NULL UNIQUE,
  country text NOT NULL,
  name_fr text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  sort_order int NOT NULL CHECK (sort_order BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.clubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name_fr text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  league_id text REFERENCES public.leagues(id) ON DELETE RESTRICT,
  country text NOT NULL,
  period_label text NOT NULL,
  crest_asset_id uuid REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  source_ref text NOT NULL,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  canonical_name_fr text NOT NULL,
  canonical_name_en text NOT NULL,
  canonical_name_ar text NOT NULL,
  nationality_fr text NOT NULL,
  nationality_en text NOT NULL,
  nationality_ar text NOT NULL,
  is_legend boolean NOT NULL DEFAULT false,
  guess_difficulty int NOT NULL CHECK (guess_difficulty BETWEEN 1 AND 5),
  primary_position text NOT NULL CHECK (primary_position IN ('GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST')),
  reference_note text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  content_version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.player_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  alias_raw text NOT NULL,
  alias_normalized text NOT NULL,
  locale text NOT NULL DEFAULT 'all' CHECK (locale IN ('all', 'fr', 'en', 'ar')),
  UNIQUE (player_id, alias_normalized)
);

CREATE TABLE IF NOT EXISTS public.player_club_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  club_id uuid REFERENCES public.clubs(id) ON DELETE RESTRICT,
  club_name_fr text NOT NULL,
  club_name_en text NOT NULL,
  club_name_ar text NOT NULL,
  sort_order int NOT NULL CHECK (sort_order >= 1),
  period_label text NOT NULL,
  spell_type text NOT NULL CHECK (spell_type IN ('permanent', 'loan', 'youth', 'transfer')),
  UNIQUE (player_id, sort_order)
);

CREATE TABLE IF NOT EXISTS public.player_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE RESTRICT,
  photo_asset_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  season_label text NOT NULL,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 99),
  rating_source text NOT NULL,
  rating_method text NOT NULL CHECK (rating_method IN ('official_reference', 'documented_estimate')),
  rating_notes text NOT NULL,
  compatible_positions text[] NOT NULL CHECK (array_length(compatible_positions, 1) >= 1),
  is_mystery_eligible boolean NOT NULL DEFAULT false,
  is_draft_eligible boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  content_version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.player_clues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  clue_order int NOT NULL CHECK (clue_order BETWEEN 1 AND 3),
  difficulty int NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 5),
  text_fr text NOT NULL,
  text_en text NOT NULL,
  text_ar text NOT NULL,
  UNIQUE (player_id, clue_order)
);

-- 4. FORMATIONS & POSTES TACTIQUES
CREATE TABLE IF NOT EXISTS public.formations (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name_fr text NOT NULL,
  name_en text NOT NULL,
  name_ar text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL
);

CREATE TABLE IF NOT EXISTS public.formation_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id text NOT NULL REFERENCES public.formations(id) ON DELETE CASCADE,
  slot_index int NOT NULL CHECK (slot_index BETWEEN 1 AND 11),
  slot_code text NOT NULL,
  label_fr text NOT NULL,
  label_en text NOT NULL,
  label_ar text NOT NULL,
  x_percent numeric(5,2) NOT NULL CHECK (x_percent BETWEEN 5 AND 95),
  y_percent numeric(5,2) NOT NULL CHECK (y_percent BETWEEN 5 AND 95),
  compatible_positions text[] NOT NULL CHECK (array_length(compatible_positions, 1) >= 1),
  UNIQUE (formation_id, slot_index)
);

-- 5. QUIZ DES CINQ GRANDS CHAMPIONNATS
CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id text NOT NULL REFERENCES public.leagues(id) ON DELETE RESTRICT,
  theme text NOT NULL CHECK (theme IN ('recent', 'history')),
  difficulty int NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
  source_ref text NOT NULL,
  version int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quiz_question_translations (
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  locale text NOT NULL CHECK (locale IN ('fr', 'en', 'ar')),
  prompt_text text NOT NULL,
  explanation_text text NOT NULL,
  PRIMARY KEY (question_id, locale)
);

CREATE TABLE IF NOT EXISTS public.quiz_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  option_order int NOT NULL CHECK (option_order BETWEEN 1 AND 4),
  is_correct boolean NOT NULL DEFAULT false,
  UNIQUE (question_id, option_order)
);

CREATE UNIQUE INDEX IF NOT EXISTS quiz_options_one_correct_idx
  ON public.quiz_options (question_id)
  WHERE is_correct = true;

CREATE TABLE IF NOT EXISTS public.quiz_option_translations (
  option_id uuid NOT NULL REFERENCES public.quiz_options(id) ON DELETE CASCADE,
  locale text NOT NULL CHECK (locale IN ('fr', 'en', 'ar')),
  option_text text NOT NULL,
  PRIMARY KEY (option_id, locale)
);

-- 6. SESSIONS DE JEU, MANCHES, ACTIONS, DRAFT, RÉSULTATS & RECORDS
CREATE TABLE IF NOT EXISTS public.game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('guess', 'draft', 'quiz')),
  submode text CHECK (submode IN ('clues', 'clubs', 'photo') OR submode IS NULL),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  session_version int NOT NULL DEFAULT 1,
  current_index int NOT NULL DEFAULT 0 CHECK (current_index >= 0),
  score numeric(8,4) NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  round_index int NOT NULL CHECK (round_index >= 0),
  private_target_json jsonb NOT NULL,
  public_state_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts_used int NOT NULL DEFAULT 0 CHECK (attempts_used BETWEEN 0 AND 3),
  points_earned int NOT NULL DEFAULT 0 CHECK (points_earned BETWEEN 0 AND 3),
  started_at timestamptz,
  expires_at timestamptz,
  resolved_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'correct', 'incorrect', 'expired')),
  UNIQUE (session_id, round_index)
);

CREATE TABLE IF NOT EXISTS public.game_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  idempotency_key text NOT NULL,
  sequence_num int NOT NULL,
  response_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.draft_selections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  slot_index int NOT NULL CHECK (slot_index BETWEEN 1 AND 11),
  slot_code text NOT NULL,
  offered_card_ids uuid[] NOT NULL CHECK (array_length(offered_card_ids, 1) = 5),
  special_roll_triggered boolean NOT NULL,
  chosen_card_id uuid REFERENCES public.player_cards(id) ON DELETE RESTRICT,
  chosen_player_id uuid REFERENCES public.players(id) ON DELETE RESTRICT,
  chosen_rating int CHECK (chosen_rating BETWEEN 1 AND 99 OR chosen_rating IS NULL),
  card_snapshot_json jsonb,
  is_captain boolean NOT NULL DEFAULT false,
  locked_at timestamptz,
  UNIQUE (session_id, slot_index),
  UNIQUE (session_id, chosen_player_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS draft_one_captain_idx
  ON public.draft_selections (session_id)
  WHERE is_captain = true;

CREATE TABLE IF NOT EXISTS public.game_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('guess', 'draft', 'quiz', 'duel')),
  submode text,
  league_filter text,
  theme_filter text,
  question_count int,
  score_numeric numeric(8,4) NOT NULL CHECK (score_numeric >= 0),
  max_score numeric(8,4) NOT NULL CHECK (max_score > 0),
  duration_seconds int CHECK (duration_seconds >= 0 OR duration_seconds IS NULL),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_invalidated boolean NOT NULL DEFAULT false,
  invalidation_reason text,
  completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.personal_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_key text NOT NULL,
  best_score numeric(8,4) NOT NULL,
  best_result_id uuid NOT NULL REFERENCES public.game_results(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, category_key)
);

-- 7. DUELS TEMPS RÉEL
CREATE TABLE IF NOT EXISTS public.duel_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code text NOT NULL UNIQUE,
  host_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  league_filter text NOT NULL,
  theme_filter text NOT NULL CHECK (theme_filter IN ('recent', 'history', 'mixed')),
  question_count int NOT NULL CHECK (question_count IN (5, 10, 20)),
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'in_progress', 'completed', 'abandoned', 'expired')),
  current_round_index int NOT NULL DEFAULT 0 CHECK (current_round_index >= 0),
  grace_seconds int NOT NULL DEFAULT 60 CHECK (grace_seconds BETWEEN 15 AND 300),
  winner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_draw boolean NOT NULL DEFAULT false,
  counts_for_leaderboard boolean NOT NULL DEFAULT true,
  rematch_room_id uuid REFERENCES public.duel_rooms(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.duel_members (
  room_id uuid NOT NULL REFERENCES public.duel_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seat_number int NOT NULL CHECK (seat_number IN (1, 2)),
  is_ready boolean NOT NULL DEFAULT false,
  score int NOT NULL DEFAULT 0 CHECK (score >= 0),
  connection_state text NOT NULL DEFAULT 'connected' CHECK (connection_state IN ('connected', 'reconnecting', 'disconnected')),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  disconnected_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  UNIQUE (room_id, seat_number)
);

CREATE TABLE IF NOT EXISTS public.duel_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.duel_rooms(id) ON DELETE CASCADE,
  round_index int NOT NULL CHECK (round_index >= 0),
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE RESTRICT,
  option_order uuid[] NOT NULL CHECK (array_length(option_order, 1) = 4),
  started_at timestamptz,
  expires_at timestamptz,
  revealed_at timestamptz,
  next_round_at timestamptz,
  UNIQUE (room_id, round_index)
);

CREATE TABLE IF NOT EXISTS public.duel_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES public.duel_rounds(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.duel_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  selected_option_id uuid REFERENCES public.quiz_options(id) ON DELETE RESTRICT,
  is_correct boolean NOT NULL DEFAULT false,
  answered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, user_id)
);

-- 8. JOURNAL D'AUDIT ADMIN, STATISTIQUES & RATE LIMITING PERSISTANT
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success', 'rejected', 'error')),
  details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.analytics_daily (
  day date PRIMARY KEY,
  new_accounts int NOT NULL DEFAULT 0,
  completed_guess int NOT NULL DEFAULT 0,
  completed_draft int NOT NULL DEFAULT 0,
  completed_quiz int NOT NULL DEFAULT 0,
  completed_duels int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key text PRIMARY KEY,
  count int NOT NULL DEFAULT 0 CHECK (count >= 0),
  reset_at timestamptz NOT NULL
);

-- 9. INDEX POUR PERFORMANCES & CLASSEMENTS
CREATE INDEX IF NOT EXISTS idx_players_status ON public.players (status);
CREATE INDEX IF NOT EXISTS idx_player_cards_status_rating ON public.player_cards (status, rating DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_filter ON public.quiz_questions (status, league_id, theme, difficulty);
CREATE INDEX IF NOT EXISTS idx_game_sessions_user_status ON public.game_sessions (user_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_results_leaderboard ON public.game_results (mode, submode, league_filter, theme_filter, question_count, is_invalidated, score_numeric DESC, completed_at ASC);
CREATE INDEX IF NOT EXISTS idx_game_results_user ON public.game_results (user_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_duel_rooms_status_expires ON public.duel_rooms (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_duel_members_user ON public.duel_members (user_id, room_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs (created_at DESC);
