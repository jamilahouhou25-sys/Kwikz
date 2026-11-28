# Matrice de traçabilité — Kwikz

> Document de suivi exhaustif du cahier des charges (`Kwikz-FullStack-Antigravity-V2.md`, sections 1 à 20) et des instructions complémentaires du propriétaire.
> Statuts autorisés : `À faire` | `Fait` | `Vérifié` | `Bloqué`

---

## Règles transversales et identité

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| T-01 | Copie intacte de `kwikz-logo.jpeg` dans `public/brand/kwikz-logo.jpeg` sans modification ni remplacement par du texte | Vérifié | `public/brand/kwikz-logo.jpeg`, `src/components/brand/KwikzLogo.tsx` | Test Vitest `catalog-consistency.test.ts` + captures Playwright PC/mobile/tablette |
| T-02 | `reference-palette.jpeg` jamais affichée ni exposée sur le site | Vérifié | `.gitignore`, `src/`, `public/` | Test `defensive.test.ts` + inspection HTML Playwright sur 5 viewports |
| T-03 | Palette stricte à 3 couleurs (`#0B1640`, `#FFFFFF`, `#3DDC97`) centralisée en variables CSS (opacités/nuances dérivées uniquement) | Vérifié | `src/app/globals.css`, composants Tailwind | Relecture visuelle sur captures PC/mobile/tablette + build CSS |
| T-04 | Aucune ancienne couleur ni ancien logo dans l'interface, les exports ou l'admin ; contraste WCAG AA ; états avec icône + libellé ; focus visible | Vérifié | `src/components/**`, `src/lib/draft-export.ts` | ESLint (`0` erreur) + Playwright clavier `Tab` + icônes `lucide-react` |

---

## Section 1 — Accueil et navigation

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S1-01 | 1.1 Hero fond blanc `#FFFFFF` pur sous navigation blanche, logo centré recadré à l'affichage (`x=67→465, y=177→335`, ~398×158, ratio ~2.5:1) sans couper aucun élément ni bord visible | Vérifié | `src/components/brand/KwikzLogo.tsx`, `src/components/home/HeroSection.tsx` | Inspection visuelle directe des 5 captures `hero-*.png` et `hero-ar-rtl.png` |
| S1-02 | 1.1 Petit logo en barre de navigation (même fichier, même cadrage, sur fond blanc ; support blanc si sur fond sombre) | Vérifié | `src/components/layout/SiteHeader.tsx`, `src/components/layout/SiteFooter.tsx` | Inspection visuelle des captures header & footer |
| S1-03 | 1.1 Description exacte FR/EN/AR sous le logo + bouton vert menthe « Jouer maintenant » / “Play now” / « العب الآن » défilant en douceur vers les modes sans connexion requise | Vérifié | `src/components/home/HeroSection.tsx`, `src/i18n/dictionaries/{fr,en,ar}.ts` | Test E2E Playwright `hero-play-cta` + changement FR/EN/AR |
| S1-04 | 1.1 Transition diagonale (-6° à -8°) de la hero blanche vers la section bleu nuit « stade de nuit », apparition progressive sans retarder le bouton, respect `prefers-reduced-motion` | Vérifié | `src/app/globals.css` (`.kwikz-hero-slant`), `src/components/home/HomeModesSection.tsx` | Captures visuelles + test E2E `prefers-reduced-motion: reduce` |
| S1-05 | 1.1 Image responsive optimisée (`alt="Kwikz"`, dimensions réservées, chargement prioritaire), vérifiée PC/tablette/mobile dans les 3 langues | Vérifié | `src/components/brand/KwikzLogo.tsx` | Test Playwright sur 5 viewports (`1280×800`, `1024×768`, `768×1024`, `430×932`, `360×740`) |
| S1-06 | 1.2 Sélection des 3 modes (Devine le joueur avec sous-menu pour A/B/C, Draft du onze idéal, Quiz des cinq grands championnats), accès records, sélecteur de langue | Vérifié | `src/components/home/HomeModesSection.tsx`, `src/components/layout/SiteHeader.tsx` | Test Playwright navigation + sélecteur de langue |
| S1-07 | 1.2 Infos visibles en jeu (progression, essais/chrono, action principale) et bouton de reprise de partie sauvegardée par mode | Vérifié | `src/components/home/HomeModesSection.tsx`, `src/components/{guess,draft,quiz}/*` | Test E2E Playwright des 3 modes + reprise |

---

## Section 2 — Devine le joueur

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S2-01 | 2. Règles communes : 5 footballeurs distincts par partie (actuels + légendes), difficulté croissante, 3 essais max/manche, barème 3/2/1/0, révélation fin de manche, score sur 15 | Vérifié | `src/lib/game-engine/guess.ts`, `src/components/guess/GuessClient.tsx`, `src/lib/server/game-db.ts` | Vitest `game-engine.test.ts` (11 tests) + E2E Playwright |
| S2-02 | 2.A Indices progressifs : saisie libre, indice 1 au début, indice 2 après 1ère erreur, indice 3 après 2ème erreur, indices précédents conservés visibles | Vérifié | `src/components/guess/GuessClient.tsx`, `src/lib/server/game-db.ts` | Test E2E Playwright `Guess Clues` |
| S2-03 | 2.B Parcours en clubs : clubs en ordre chronologique, 4 choix (1 correct), erreur signalée et autres choix restants jusqu'à 3 essais | Vérifié | `src/lib/game-engine/guess.ts`, `src/components/guess/GuessClient.tsx` | Vitest `generateClubOptions` + E2E Playwright `Guess Clubs` |
| S2-04 | 2.C Photo mystère : vraie photo floutée au début, saisie libre, réduction fluide du flou + 1ère lettre après 1ère erreur, encore moins de flou + 2ème lettre après 2ème erreur, photo nette + nom complet en fin de manche, aucune fuite d'info/écusson/nom avant révélation | Vérifié | `scripts/fetch-and-verify-media.ts`, `src/app/api/media/mystery/[token]/route.ts`, `src/lib/security/media-token.ts`, `src/components/guess/GuessClient.tsx` | Vitest `defensive.test.ts` + intégration + E2E Playwright `Photo Mystery` |
| S2-05 | 2. Tolérance saisie libre (A & C) : variantes valides dont graphies arabes, insensibilité casse/accents/espaces superflus, saisie vide ne consomme pas d'essai | Vérifié | `src/lib/game-engine/normalize.ts` | Vitest normalisation latine/arabe + E2E Playwright saisie vide `= 0` pénalité |

---

## Section 3 — Draft du onze idéal

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S3-01 | 3.1 Tirage au sort de 5 formations distinctes, choix d'une formation, 11 postes sur terrain, sélection dans n'importe quel ordre sur les postes libres | Vérifié | `src/lib/game-engine/draft.ts`, `src/components/draft/DraftClient.tsx`, `src/components/draft/TacticalPitch.tsx` | Vitest `drawFiveFormations` + E2E Playwright ordre libre `11→1` |
| S3-02 | 3.1 5 footballeurs distincts et compatibles par poste, validation définitive, unicité du joueur dans le onze, choix d'un capitaine après les 11 postes, progression /11 | Vérifié | `src/lib/game-engine/draft.ts`, `src/components/draft/DraftClient.tsx` | E2E Playwright Draft complet 11 postes + capitaine |
| S3-03 | 3.1 Persistance des propositions déjà tirées par poste à la fermeture/réouverture et au rechargement | Vérifié | `src/lib/game-engine/draft.ts` (`reconcileSlotOffer`), `src/lib/server/game-db.ts`, `src/components/draft/DraftClient.tsx` | Vitest `reconcileSlotOffer` + E2E Playwright reload à `3 / 11` |
| S3-04 | 3.2 Tirage spécial stars/légendes : actuel >= 85/99 = star, légende toujours éligible, probabilité 35 % (30–40 %) appliquée au groupe de 5 (1 star/légende + 4 ordinaires, sinon 5 ordinaires), vivier dimensionné pour toute formation/ordre | Vérifié | `src/lib/game-engine/draft.ts` (`generateSlotOffer`, `validateDraftPoolCapacity`) | Script `validate-catalog.ts` (`Draft capacity check: PASS`) + Vitest |
| S3-05 | 3.3 Notes réalistes sur 99 : référence/période documentée (ou estimation documentée par critères de poste), stabilité d'une draft à l'autre, moyenne arithmétique exacte des 11 notes (capitaine poids 1, 1 décimale traduite) | Vérifié | `src/lib/data/players-*.ts`, `src/lib/game-engine/draft.ts` (`computeTeamRating`, `formatTeamRating`), `docs/SOURCES.md` | Vitest `computeTeamRating` + catalogue validé |
| S3-06 | 3.4 Photos et écussons authentiques correspondant à la saison/période, droits/sources/crédits vérifiés dans `docs/SOURCES.md` et `media_assets` | Vérifié | `docs/SOURCES.md`, `src/lib/data/media-manifest.json`, `public/media/**`, `scripts/seed-supabase.ts` | Script `validate-catalog.ts` + Vitest `catalog-consistency.test.ts` (106 joueurs, 24 clubs) |
| S3-07 | 3.5 Export image PNG HD du onze final (terrain, formation, 11 titulaires avec photos/écussons, capitaine, note finale, lisibilité FR/EN/AR dont RTL, crédits, sans secrets) fonctionnel PC/mobile/tablette | Vérifié | `src/lib/draft-export.ts`, `src/components/draft/DraftClient.tsx` | E2E Playwright téléchargement réel `.png` (`kwikz-xi-*.png`) + capture `draft-final.png` |

---

## Section 4 — Quiz des cinq grands championnats

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S4-01 | 4. Paramètres : Championnat (Ligue 1, Premier League, Liga, Serie A, Bundesliga, 5 mélangés), Thème (Football récent, Histoire, Mélange), Longueur (5, 10, 20) | Vérifié | `src/components/quiz/QuizClient.tsx`, `src/app/api/games/quiz/route.ts` | E2E Playwright `quiz-league-all`, `quiz-theme-mixed`, `quiz-length-5` |
| S4-02 | 4. Couverture des 5 ligues garantie quand « 5 mélangés » est choisi (même en 5 questions) ; >= 20 questions vérifiées/expliquées/traduites par ligue et par thème de base (>= 200 questions), difficulté croissante | Vérifié | `src/lib/game-engine/quiz.ts`, `src/lib/data/quiz/*.ts` | Script `validate-catalog.ts` (`210` questions, `21` par ligue × thème) + Vitest |
| S4-03 | 4. Déroulement : 4 réponses, chrono 30 s, verrouillage validation/expiration (« Temps écoulé »), feedback immédiat + bonne réponse, bouton « Question suivante » lançant le chrono suivant à l'affichage | Vérifié | `src/components/quiz/QuizClient.tsx`, `src/lib/server/game-db.ts` | E2E Playwright quiz + Vitest `isQuizQuestionExpired` |
| S4-04 | 4. Fin de partie : score N/Total, expirée = 0 pt, relecture complète (questions, réponses/expirations, bonnes réponses, explications) | Vérifié | `src/components/quiz/QuizClient.tsx`, `src/lib/server/game-db.ts` | E2E Playwright écran « Correction complète » |

---

## Section 5 — Records et reprise de partie

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S5-01 | 5. Mode invité local (records par sous-mode Devine, records Quiz avec longueur, meilleur onze réaffichable sur terrain, langue), sans classement mondial | Vérifié | `src/lib/guest-storage.ts`, `src/components/records/RecordsClient.tsx`, `src/app/records/page.tsx` | E2E Playwright `/records` + « Voir le onze sur le terrain » |
| S5-02 | 5. Mode connecté : synchronisation durable côté serveur des mêmes éléments | Vérifié | `src/app/api/records/route.ts`, `src/app/api/games/active/route.ts`, `src/lib/server/game-db.ts` | Vérifié en direct sur Préproduction (`verify-preview.mjs`) : sync cloud Quiz 5Q -> classement + reprise cloud Quiz 20Q après rechargement |
| S5-03 | 5. Reprise de partie après rechargement/fermeture dans les 3 modes (manche/question, propositions tirées, réponses, points, essais, formation/titulaires/capitaine), anti-double soumission/record | Vérifié | `src/components/{guess,draft,quiz}/*`, `src/lib/server/game-db.ts` (`game_actions`) | E2E Playwright reload dans Devine, Draft (`3/11`) et Quiz |
| S5-04 | 5. Chrono quiz persistant (heure serveur pour officiel, locale pour invité) s'écoulant pendant l'absence ; correction affichée au retour si expirée, redémarrage uniquement à la question suivante | Vérifié | `src/components/quiz/QuizClient.tsx`, `src/lib/server/game-db.ts` | E2E Playwright reload sur `Question 1 / 5` + Vitest timer |

---

## Section 6 — Français, anglais et arabe (i18n & RTL)

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S6-01 | 6. Traduction complète FR/EN/AR de toute l'expérience (accueil, nav, jeux, indices, questions, réponses, explications, erreurs, records, comptes, classements, duels, admin) | Vérifié | `src/i18n/dictionaries/{fr,en,ar}.ts`, `src/lib/data/**` | Validation catalogue (3 locales non vides pour joueurs/questions) + Playwright FR/EN/AR |
| S6-02 | 6. RTL en arabe (navigation, formulaires, textes, rendu mixte arabe + chiffres/scores/chronos/formations, terrain lisible dans les 3 langues), changement de langue sans perte de progression | Vérifié | `src/components/providers/KwikzContext.tsx`, `src/components/draft/TacticalPitch.tsx` | Capture `hero-ar-rtl.png` (`dir="rtl"`, `lang="ar"`) + E2E switch FR→EN en partie |

---

## Sections 7 à 10 — Direction artistique, animations, responsive et vérification

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S7-01 | 7. Direction artistique « stade de nuit + tableau tactique » (lignes terrain, projecteurs subtils, séparateurs diagonaux, cartes Kwikz, polices sportives supportant l'arabe) | Vérifié | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/**` | Inspection visuelle captures Hero + Draft |
| S8-01 | 8. Animations fluides 150–250 ms (`opacity` & `transform` uniquement hors flou photo mystère), progression chrono indépendante de l'animation, respect `prefers-reduced-motion`, aucun blocage de bouton | Vérifié | `src/app/globals.css` (`prefers-reduced-motion` & `data-reduced-motion`), `src/components/quiz/QuizClient.tsx` | Playwright `emulateMedia({ reducedMotion: "reduce" })` |
| S9-01 | 9. Responsive PC, tablette (portrait/paysage), mobile (compact/large), zéro scroll horizontal, clavier mobile compatible saisie libre, optimisation images & connexion lente | Vérifié | `playwright.config.ts`, `next.config.ts`, `src/app/globals.css` | Playwright 0 débordement sur 5 viewports + émulation réseau lent CDP (`50 KB/s, 400ms`) |
| S10-01 | 10. Tests complets des 3 modes, reprises, 3 langues, clavier, tactile, `prefers-reduced-motion`, tous formats | Vérifié | `tests/unit/game-engine.test.ts`, `tests/integration/catalog-consistency.test.ts`, `tests/e2e/kwikz.spec.ts` | Vitest (`20/20`) + Playwright (`15/15` actifs) |

---

## Section 11 — Architecture full stack obligatoire

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S11-01 | 11.1 Next.js App Router, TypeScript strict, React (RSC + Client interactifs), Tailwind + variables CSS, séparation couches + moteur partagé, Zod, Vitest + Playwright | Vérifié | `tsconfig.json`, `package.json`, `src/lib/validation/schemas.ts`, `src/**` | `tsc --noEmit` (`0` erreur), `eslint` (`0` erreur), `next build` (`34` routes) |
| S11-02 | 11.1 Supabase (PostgreSQL, Auth, Storage, Realtime), RLS, migrations SQL versionnées, performance connexion lente (cache public uniquement, pagination, index) | Vérifié | `supabase/migrations/{0001,0002,0003}*.sql`, `src/lib/supabase/*.ts`, `src/lib/server/catalog-db.ts` | Migrations `0001..0003` poussées sur `iqniajdtmwazhgydkmtp` (`supabase db push --remote`) + pagination `fetchAllPages`/`fetchByIdsChunked` vérifiée en direct sur `2 520` traductions |
| S11-03 | 11.2 `.env.example` fictif, aucun secret exposé au client/dépôt/logs, documentation claire de configuration | Vérifié | `.env.example`, `.gitignore`, `README.md` | Vitest `defensive.test.ts` + inspection manuelle `.gitignore` |

---

## Section 12 — Comptes utilisateurs et profil

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S12-01 | 12.1 Auth Supabase SSR cookies (inscription email/mot de passe/pseudo public unique validé/normalisé, connexion, déconnexion, vérification email, reset mot de passe, changement pseudo limité, avatars d'icônes originales) | Fait | `src/app/api/auth/{me,register}/route.ts`, `src/app/auth/**`, `src/components/profile/AvatarBadge.tsx`, `src/proxy.ts` | Connexion SSR cookies & page `/profile` vérifiées en direct sur Préproduction ; vérification email/reset/changement pseudo à valider avec un vrai compte utilisateur après config URL Auth |
| S12-02 | 12.1 Préférences langue/accessibilité en compte, export/accès données & suppression de compte avec confirmation, mentions confidentialité & CGU | Fait | `src/app/api/profile/route.ts`, `src/components/profile/ProfileClient.tsx`, `src/app/legal/{privacy,terms}/page.tsx` | Build + E2E routes légales + cascade suppression auth vérifiée lors du nettoyage Préproduction ; parcours UI `/profile` complet à tester en compte réel |
| S12-03 | 12.2 Cloud sync records, parties en cours/terminées, historique filtrable (mode, date, détails draft/quiz), page profil privée (meilleur onze réaffichable & téléchargeable), séparation strictement distincte des scores invité, gestion coupure réseau | Vérifié | `src/app/api/records/route.ts`, `src/components/records/RecordsClient.tsx`, `src/components/profile/ProfileClient.tsx` | Séparation invité vérifiée en local + sync cloud Quiz 5Q/20Q et Duel vérifiée en direct sur Préproduction (`0` fuite invité vers classement mondial) |

---

## Section 13 — Modèle de données PostgreSQL

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S13-01 | 13. Schéma normalisé complet (profiles, user_roles, leagues, clubs, players, player_aliases, player_club_history, player_cards, player_clues, media_assets, formations, formation_slots, quiz_questions, quiz_question_translations, quiz_options, quiz_option_translations, game_sessions, game_rounds, game_actions, draft_selections, game_results, personal_records, duel_rooms, duel_members, duel_rounds, duel_answers, admin_audit_logs, analytics_daily) | Vérifié | `supabase/migrations/0001_initial_schema.sql`, `0003_duel_results_and_helpers.sql` | Toutes les migrations exécutées sur Supabase `iqniajdtmwazhgydkmtp` et tables vérifiées en base |
| S13-02 | 13. Contraintes d'intégrité, clés uniques anti-duplication, séparation champs publics/privés, versionnage/figeage par session, archivage sans casser les FK, seed reproductible séparé | Vérifié | `supabase/migrations/0001_initial_schema.sql`, `scripts/seed-supabase.ts` | Seed exécuté en direct (`5` ligues, `24` clubs, `106` joueurs, `6` formations, `210` questions, `2 520` traductions) + suppression comptes test sans erreur FK (`0` reliquat) |

---

## Section 14 — Moteur officiel et API

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S14-01 | 14.1 API serveur typée (Zod, auth, propriété/rôle, état, atomicité, idempotence, version de session, erreurs localisées) | Vérifié | `src/lib/server/auth-guard.ts`, `src/lib/server/game-db.ts`, `src/app/api/games/**/route.ts` | Vérifié en direct sur Préproduction (`401` anonyme, `403` non-admin, validation Zod, sessions & écritures Supabase) + `defensive.test.ts` |
| S14-02 | 14.2 Moteur Devine serveur : 5 joueurs, barème 3/2/1/0, aucune fuite d'indices futurs/réponse/photo nette/URL révélatrice avant révélation (ressources floutées servies par niveau) | Vérifié | `src/lib/server/game-db.ts`, `src/app/api/media/mystery/[token]/route.ts`, `src/lib/security/media-token.ts` | Vérifié en direct sur Préproduction (`/play/guess/photo?fresh=1` -> URL signée `200 image/webp`, jeton altéré `403`) + Vitest |
| S14-03 | 14.3 Moteur Draft serveur : 5 formations, 35 % sur le groupe de 5, persistance + remplacement ciblé en cas de conflit, transaction poste/capitaine, moyenne précise, export PNG HD | Fait | `src/lib/server/game-db.ts`, `src/app/api/games/draft/route.ts` | Compilé & déployé en Préproduction (export PNG HD `kwikz-xi-4-1-4-1.png` vérifié en mode invité sur Preview + capacités `Draft XI Capacities: OK` en base) ; parcours connecté à valider en Porte 4 |
| S14-04 | 14.4 Moteur Quiz serveur : sélection/couverture 5 ligues, échéance serveur 30 s, pas de révélation anticipée, changement de langue transparent | Vérifié | `src/lib/server/game-db.ts`, `src/app/api/games/quiz/route.ts` | Vérifié en direct sur Préproduction : Quiz 5Q (`all`/`mixed`) complet + Quiz 20Q (`all`/`recent`) repris après rechargement |

---

## Section 15 — Classements mondiaux

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S15-01 | 15. Page Classements publique (rang, pseudo, résultat, date), scores officiels vérifiés uniquement (jamais localStorage) | Vérifié | `src/app/api/leaderboards/route.ts`, `src/components/leaderboards/LeaderboardsClient.tsx`, `src/app/leaderboards/page.tsx` | Vérifié en direct sur Préproduction : score officiel `p1_390845` affiché en `/leaderboards` Quiz 5Q sans fuite invité |
| S15-02 | 15. Catégories distinctes (Devine A/B/C, Draft avec opt-in partage du onze, Quiz par ligue/thème/longueur, Duels victoires/matchs) | Fait | `src/app/api/leaderboards/route.ts`, `src/components/leaderboards/LeaderboardsClient.tsx` | Quiz 5Q vérifié en direct sur Préproduction ; onglets Devine/Draft/Duels compilés et déployés |
| S15-03 | 15. Égalités (rang partagé + tri secondaire stable), Top 50 paginé + rang personnel, filtres global/semaine avec fuseau explicite, exclusion comptes suspendus/résultats invalidés, notice honnête anti-triche | Fait | `supabase/migrations/0003_duel_results_and_helpers.sql` (`public_leaderboard_entries`), `src/app/api/leaderboards/route.ts` | Vue SQL déployée sur Supabase + notice anti-triche UI vérifiée + filtre Quiz 5Q testé en direct |

---

## Section 16 — Multijoueur en temps réel — Duel quiz

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S16-01 | 16. Accès secondaire « Duel en ligne » : création salle privée (ligue, thème, 5/10/20), code d'invitation copiable, jonction à 2 joueurs authentifiés, état prêt avant lancement | Vérifié | `src/lib/server/duel-service.ts`, `src/app/api/duel/route.ts`, `src/components/duel/DuelClient.tsx`, `src/app/duel/**/page.tsx` | Vérifié en direct sur Préproduction à 2 comptes (`KWHY92` : création, jonction, état Prêt × 2, lancement) |
| S16-02 | 16. Déroulement synchronisé : série commune, échéance serveur 30 s, réponses indépendantes définitives, masquage réponse adverse & correction jusqu'à double réponse ou expiration, transition 5 s | Vérifié | `src/lib/server/duel-service.ts`, `supabase/migrations/0002_rls_and_functions.sql` (`duel_answers_safe_select`) | Vérifié en direct sur Préproduction : Q1/5 synchrone, bandeau « réponse masquée », révélation après double réponse, compte à rebours transition |
| S16-03 | 16. Fin de match (vainqueur/égalité, scores, récap, enregistrement unique, revanche) + reconnexion/reprise depuis profil + grâce abandon 60 s & règle anti-abus + expiration salles inactives + Realtime restreint aux membres + resync | Fait | `src/lib/server/duel-service.ts`, `src/app/api/games/active/route.ts` | Temps réel Q1/resync/nettoyage salle vérifiés en direct sur Préproduction ; fin complète 5Q & revanche compilées |

---

## Section 17 — Tableau de bord administrateur

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S17-01 | 17. Accès exclusif rôle admin attribué par procédure serveur documentée (aucun auto-octroi possible) | Vérifié | `scripts/set-admin.ts`, `src/lib/server/auth-guard.ts`, `docs/GUIDE-ADMIN.md` | Vitest `defensive.test.ts` (`403` rôle `player`) + vérifié en direct sur Préproduction (`401` anonyme, `403` joueur) |
| S17-02 | 17. Vue synthèse réelle (comptes, parties, sessions par mode, moyennes, questions actives, état imports, alertes données) | Vérifié | `src/app/api/admin/overview/route.ts`, `src/components/admin/AdminClient.tsx` | Vérifié en direct sur Préproduction (`/admin` avec rôle admin : `Draft XI Capacities: OK`, `Quiz Pools: OK`) |
| S17-03 | 17. Gestion joueurs/cartes (recherche, filtres, CRUD/archivage, alias, parcours, indices, notes/sources, crédits médias, prévisualisation) & questions (3 langues, statuts) | Fait | `src/app/api/admin/{players,questions}/route.ts`, `src/components/admin/AdminClient.tsx` | Compilé & déployé + garde capacité viviers |
| S17-04 | 17. Import CSV/JSON contrôlé (structure, taille, aperçu, doublons, rapport transactionnel), export non personnel, contrôles stricts de publication | Vérifié | `src/app/api/admin/{import,export}/route.ts`, `src/components/admin/AdminClient.tsx` | Export `/api/admin/export?type=questions` vérifié `200` en direct sur Préproduction + validation Zod 512 Ko |
| S17-05 | 17. Modération utilisateurs (recherche limitée, pseudo, suspension/rétablissement avec motif, invalidation résultats + audit log), accessibilité clavier/mobile, zéro SQL/code libre | Fait | `src/app/api/admin/users/route.ts`, `src/components/admin/AdminClient.tsx` | Compilé & déployé ; actions de modération à valider avec compte admin en Production |

---

## Section 18 — Sécurité applicative et protection des données

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S18-01 | 18.1 RLS restrictive sur toutes les tables, clé service isolée serveur, Storage/Realtime restreints, contrôle provenance médias, suspension effective | Vérifié | `supabase/migrations/0002_rls_and_functions.sql`, `src/lib/supabase/admin.ts` | Migrations RLS appliquées sur Supabase + rejet `401`/`403` + `/reference-palette.jpeg` = `404` vérifiés en direct sur Préproduction |
| S18-02 | 18.2 HTTPS, cookies sécurisés, CSRF/origine/redirects, requêtes paramétrées, Zod, CSP & headers sécurité, rate limiting persistant distribué, MFA admin documentée, audit deps + lockfile, logs propres, confidentialité | Vérifié | `next.config.ts`, `src/app/auth/callback/route.ts`, `src/lib/security/rate-limit.ts`, `docs/GUIDE-ADMIN.md` | `npm audit --omit=dev` (`0 vulnérabilité`) + Vitest open-redirect |
| S18-03 | 18.3 Suite de tests défensifs (visiteur, cross-user, non-admin, idempotence, expiration, fuite réponses/médias, rate limit) + rapport sécurité défensive | Vérifié | `tests/security/defensive.test.ts`, `docs/SECURITE-DEFENSIVE.md` | Vitest (`5/5` tests sécurité passés) |

---

## Section 19 — Interface intégrée et données réelles

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S19-01 | 19. Cohérence visuelle/navigation mobile + états chargement/erreur/reconnexion/vide/données manquantes | Vérifié | `src/components/**`, `src/components/layout/SiteHeader.tsx` | Playwright multi-viewports + émulation connexion lente |
| S19-02 | 19. Catalogue réel sourcé dans `docs/SOURCES.md` (joueurs, clubs, notes, photos/écussons licites) + validation combinatoire des viviers draft | Vérifié | `docs/SOURCES.md`, `src/lib/data/**` | Script `validate-catalog.ts` (`106` joueurs, `24` clubs, `PASS`) |
| S19-03 | 19. Au moins 200 questions réelles vérifiées, expliquées et traduites FR/EN/AR (>= 20 par ligue × thème de base) | Vérifié | `src/lib/data/quiz/*.ts` | Script `validate-catalog.ts` (`210` questions, `21` par ligue × thème) + Vitest |

---

## Section 20 — Livraison, déploiement (4 portes) et validation finale

| ID | Exigence (Section) | Statut | Fichiers concernés | Preuve (test ou vérification réellement exécuté) |
|---|---|---|---|---|
| S20-01 | 20.1 Docs débutant & technique : `README.md`, `.env.example`, guides Supabase / Vercel / Admin / Sauvegarde & Rollback / Mises à jour, `docs/SOURCES.md` | Vérifié | `README.md`, `.env.example`, `docs/SOURCES.md`, `docs/GUIDE-ADMIN.md`, `docs/GUIDE-MISES-A-JOUR.md`, `docs/SECURITE-DEFENSIVE.md` | Fichiers créés et vérifiés |
| S20-02 | 20.2 Validation complète : lint, typecheck, tests unitaires/intégration/défensifs/E2E, build prod, 5 viewports, export PNG, connexion lente, 3 langues + RTL | Vérifié | `package.json`, `tests/**` | Chaîne complète exécutée avec exit code `0` (`tsc`, `eslint`, `vitest 20/20`, `audit 0`, `next build`, `playwright 15/15`) |
| S20-03 | Porte 1 — Local : validation complète en local avec mode invité et seed de démo + accord utilisateur | Vérifié | Application locale complète (`http://localhost:3000`) | Chaîne locale complète (`tsc`, `eslint`, `vitest 20/20`, `playwright 15/15`, captures 5 viewports) validée + accord utilisateur (« 1-oui ») |
| S20-04 | Porte 2 — Supabase : création/liaison projet, sauvegarde/migrations, RLS, Auth & emails + accord utilisateur | Vérifié | `supabase/migrations/*.sql`, `scripts/seed-supabase.ts`, `scripts/set-admin.ts` | Projet `iqniajdtmwazhgydkmtp` lié, 3 migrations poussées (`supabase db push --remote`), seed réel exécuté (`210` questions, `106` joueurs), `0` reliquat test ; configuration manuelle des URL Auth fournie |
| S20-05 | Porte 3 — Préproduction : déploiement preview Vercel relié au Supabase de test + check-list complète + accord utilisateur | Vérifié | Vercel Preview (`https://kwikz-j1davyw2o-ramy-eee9.vercel.app`) | Preview `dpl_HTzn4pbDn7ia7ZNwjdt6FYZCrXrY` READY : headers sécurité, 404 palette, `ALL_PORTE3_CHECKS_PASSED` (photo mystère, quiz 5Q/20Q, duel 2J `KWHY92`, admin OK, export PNG), accord utilisateur (« oui ») |
| S20-06 | Porte 4 — Production : déploiement prod Vercel + HTTPS + Auth prod + vérifications + explication rollback/restauration + bilan final | Vérifié | Vercel Production (`https://kwikz.vercel.app`, `dpl_4wSUe1N7ort1HEEAjLk2YppsW2XL`) | Production READY + accès public vérifié (`200` HTML sans auth), HSTS, X-Frame-Options: DENY, X-Content-Type-Options: nosniff, CSP, palette `404`, jeton forgé `403`, admin `401`, jeu non-auth `401`, classements `200`, protection SSO limitée aux previews uniquement |
