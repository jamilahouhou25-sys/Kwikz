# Rapport de sécurité défensive — Kwikz

Ce document résume les mesures de sécurité intégrées dans l'architecture de Kwikz pour protéger les joueurs, l'intégrité des classements et l'application d'administration.

---

## 1. Séparation stricte des zones et des secrets

- **Aucun secret côté navigateur** : `SUPABASE_SERVICE_ROLE_KEY`, `MEDIA_SIGNING_SECRET` et `RATE_LIMIT_SALT` ne sont lus que côté serveur (Route Handlers / Scripts CLI). L'analyse statique automatisée vérifie qu'aucun module `"use client"` n'importe `@/lib/supabase/admin` ou ces variables.
- **Médias de Photo Mystère protégés** : les versions floutées par paliers (`heavy`, `medium`, `light`) et nette (`clear`) des parties officielles sont stockées hors `public/` (`private-media/mystery/`), nommées par hash opaque et délivrées uniquement via `/api/media/mystery/[token]`. Le serveur vérifie le HMAC-SHA256 du jeton, la session propriétaire et le nombre réel d'essais enregistrés en base avant d'autoriser une image plus nette (`Cache-Control: private, no-store`).

---

## 2. Sécurité base de données (PostgreSQL & RLS)

Toutes les tables publiques disposent de **Row Level Security (RLS)** activée dans `supabase/migrations/0002_rls_and_functions.sql` :
- **Tables privées verrouillées** (`player_aliases`, `player_clues`, `player_club_history`, `quiz_questions`, `quiz_question_translations`, `quiz_options`, `quiz_option_translations`, `admin_audit_logs`, `analytics_daily`) : accès refusé aux joueurs côté client (`is_admin()` uniquement).
- **Comptes & rôles** (`user_roles`, `profiles`) : un utilisateur ne peut jamais modifier son propre rôle, lever sa propre suspension ou falsifier ses résultats.
- **Duels temps réel** : la lecture des salles/membres/manches est limitée aux seuls participants (`is_duel_member`). Les réponses adverses restent invisibles (`duel_answers_safe_select`) tant que `revealed_at` n'est pas fixé côté serveur.
- **Classements mondiaux** : la vue `public_leaderboard_entries` filtre automatiquement `is_invalidated = false` et `profiles.status = 'active'`, sans exposer d'adresse e-mail ni la composition complète de draft sans `public_draft_opt_in = true`.

---

## 3. Anti-triche et autorité serveur

- **Calcul exclusif côté serveur** : toutes les parties officielles (`Guess`, `Draft`, `Quiz`, `Duel`) sont exécutées dans les Route Handlers Next.js (`src/lib/server/game-db.ts` et `src/lib/server/duel-service.ts`).
- **Idempotence & anti-course** : chaque action vérifie `(session_id, idempotency_key)` dans `game_actions` et impose un verrouillage optimiste sur `session_version` pour bloquer les doubles soumissions et clics concurrents.
- **Chronos serveur** : l'échéance des questions de quiz et de duel (30 s + tolérance réseau 350 ms) est enregistrée et contrôlée via `expires_at` PostgreSQL.
- **Limite honnête documentée** : comme indiqué publiquement sur `/leaderboards`, la sécurité garantit l'intégrité technique du moteur et des scores, mais ne peut empêcher un utilisateur de consulter un moteur de recherche hors du site.

---

## 4. Durcissement HTTP, validation et anti-abus

- **Validation Zod stricte** sur toutes les entrées API (`src/lib/validation/schemas.ts`) et imports admin bornés à 512 Ko.
- **Redirections et CSRF** : `/auth/callback` et `/auth/login` n'autorisent que des chemins relatifs sûrs (rejet de `https://...` et `//...`). Cookies Auth Supabase SSR `HttpOnly`/`SameSite=Lax`.
- **En-têtes HTTP (`next.config.ts`)** : CSP restrictive (`frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `poweredByHeader: false`.
- **Rate limiting distribué persistant** : RPC atomique PostgreSQL `consume_rate_limit` sur inscription, jeu, profil, médias et duels, avec en-têtes `Retry-After` sans journaliser de données brutes sensibles.

---

## 5. Couverture des tests défensifs

Voir `tests/security/defensive.test.ts` et `tests/integration/catalog-consistency.test.ts` (exécutés avec `npm.cmd test`), ainsi que l'audit de dépendances `npm.cmd audit --omit=dev`.
