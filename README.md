# Kwikz — Jeu interactif de culture football (Portfolio Full Stack)

**Kwikz** est une application web full stack de culture football conçue en **FR / EN / AR (RTL)** avec une direction artistique stricte « stade de nuit & tableau tactique » à 3 couleurs (`#0B1640` Bleu nuit, `#FFFFFF` Blanc, `#3DDC97` Vert menthe).

## Fonctionnalités principales

1. **Devine le joueur (3 sous-modes, 5 manches, barème 3/2/1/0 sur 15)** :
   - **A. Indices progressifs** (saisie libre tolérante aux accents, casse et graphies arabes).
   - **B. Parcours en clubs** (chronologie des clubs + QCM à 4 choix).
   - **C. Photo mystère** (floutage progressif servi par palier + 1ère et 2ème lettres progressives).
2. **Draft du onze idéal** :
   - 5 formations tirées au sort, sélection libre des 11 postes sur terrain tactique.
   - Règle spéciale à **35 % au niveau du tirage de groupe** (1 star `>= 85/99` ou légende + 4 ordinaires, sinon 5 ordinaires).
   - Choix du capitaine (poids égal `= 1`), moyenne arithmétique sur 99, et **export PNG HD (1200×1500 px)**.
3. **Quiz des 5 grands championnats** :
   - Ligue 1, Premier League, Liga, Serie A, Bundesliga (ou les 5 mélangés avec garantie de couverture même sur 5 questions).
   - 210 questions vérifiées, traduites (FR/EN/AR) et expliquées. Chrono persistant de 30 s basé sur l'heure serveur.
4. **Duel quiz en ligne (temps réel)** :
   - Salles privées à code d'invitation entre 2 comptes vérifiés, réponses masquées jusqu'à double réponse ou expiration serveur, reconnexion avec délai de grâce de 60 s et revanche.
5. **Mode Invité vs Comptes vérifiés + Classements + Console Admin** :
   - Le mode invité sauvegarde localement (`localStorage`) sans polluer les classements mondiaux.
   - Les comptes authentifiés utilisent Next.js Route Handlers + Supabase PostgreSQL/Auth/Realtime avec validation serveur stricte.

---

## Démarrage rapide en local

### 1. Installer les dépendances
```bash
npm.cmd install
```

### 2. Configurer les variables d'environnement
Copier `.env.example` vers `.env.local` pour activer la partie cloud Supabase (le **mode invité** fonctionne immédiatement même sans `.env.local`) :
```bash
cp .env.example .env.local
```

### 3. Valider le catalogue réel et lancer le site en local
```bash
npm.cmd run catalog:validate
npm.cmd run dev
```
Ouvrir ensuite `http://localhost:3000`.

---

## Déploiement Supabase & Vercel

Les migrations SQL se trouvent dans `supabase/migrations/` :
1. `0001_initial_schema.sql` — Tables normalisées et contraintes d'intégrité.
2. `0002_rls_and_functions.sql` — Politiques RLS restrictives, vue `public_leaderboard_entries`, rate limit persistant.
3. `0003_duel_results_and_helpers.sql` — Lien `game_results <-> duels` et compteurs quotidiens atomiques.

Après avoir lié votre projet Supabase et rempli `.env.local` :
```bash
npm.cmd run seed:supabase
npm.cmd run seed:admin -- --email votre-email@exemple.com
```

---

## Commandes de vérification

```bash
npm.cmd run catalog:validate   # Validation médias + capacité mathématique Draft & Quiz
npm.cmd run typecheck          # Vérification TypeScript stricte
npm.cmd run lint               # ESLint (Core Web Vitals + Next)
npm.cmd test                   # Vitest (moteur de jeu, intégrité catalogue, sécurité défensive)
npm.cmd run build              # Build de production Next.js
npm.cmd run test:e2e           # Playwright multi-viewports (PC, mobile, tablette, FR/EN/AR RTL)
```

---

## Documentation complémentaire

- [docs/TRACABILITE.md](./docs/TRACABILITE.md) — Suivi exhaustif des sections 1 à 20 du cahier des charges.
- [docs/SOURCES.md](./docs/SOURCES.md) — Sources, licences Wikimedia Commons, attributions et méthodes de notation.
- [docs/GUIDE-ADMIN.md](./docs/GUIDE-ADMIN.md) — Utilisation du tableau de bord administrateur et désignation admin CLI.
- [docs/GUIDE-MISES-A-JOUR.md](./docs/GUIDE-MISES-A-JOUR.md) — Sauvegardes, rollback, mise à jour du catalogue et des dépendances.
- [docs/SECURITE-DEFENSIVE.md](./docs/SECURITE-DEFENSIVE.md) — Architecture de sécurité défensive et vérifications.
