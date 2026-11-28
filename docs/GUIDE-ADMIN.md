# Guide d'administration — Kwikz

Ce guide explique en termes simples comment gérer Kwikz en tant qu'administrateur sans manipuler de code source.

---

## 1. Désigner le premier administrateur (procédure serveur)

Aucun utilisateur ne peut devenir administrateur depuis l'interface publique. Seule une personne disposant d'un accès serveur (`SUPABASE_SERVICE_ROLE_KEY` dans `.env.local`) peut attribuer ce rôle :

1. Créez d'abord un compte joueur classique sur `/auth/register` et validez l'adresse e-mail via le lien reçu.
2. Exécutez ensuite dans le terminal :
   ```bash
   npm.cmd run seed:admin -- --email votre-email@exemple.com
   ```
3. **Activation MFA recommandée** : dans votre tableau de bord Supabase (**Authentication → Providers / MFA**), activez l'authentification multi-facteurs (TOTP) sur le compte administrateur.
4. Connectez-vous sur `/auth/login`, puis ouvrez `/admin`.

---

## 2. Onglets du tableau de bord (`/admin`)

1. **Synthèse (`Overview`)** :
   - Affiche le nombre réel de joueurs publiés, de questions publiées, d'utilisateurs inscrits et l'état automatique des contrôles de publication :
     - **Draft XI** : vérifie qu'aucun poste/ordre possible ne manquera de 5 joueurs ordinaires ni de stars/légendes.
     - **Quiz** : vérifie qu'il existe au moins 20 questions publiées et traduites (FR/EN/AR) dans chaque combinaison `(championnat × thème de base)`.
2. **Joueurs & Cartes** :
   - Permet de publier ou d'archiver une fiche sans supprimer de données référencées dans les historiques passés.
   - **Protection automatique** : l'archivage est refusé si le retrait du joueur met en péril la capacité d'un poste de draft.
3. **Questions** :
   - Permet de publier ou d'archiver une question de quiz tout en maintenant un minimum de 20 questions actives par couple ligue/thème.
4. **Import CSV / JSON** :
   - Collez un lot JSON ou CSV (plafonné à 512 Ko et 200 lignes par lot).
   - Cliquez toujours d'abord sur **Aperçu et validation** : chaque ligne invalide ou en doublon est signalée avec son numéro de ligne **sans rien modifier en base**.
   - Une fois `Errors: 0`, cliquez sur **Confirmer l'import valide**.
5. **Utilisateurs et modération** :
   - Recherche ciblée par pseudo (`username`).
   - Suspension / rétablissement de compte avec motif obligatoire.
   - Invalidation d'un résultat suspect (le score disparaît immédiatement des classements mondiaux tout en conservant la trace dans l'audit).
6. **Journal d'audit (`Audit Log`)** :
   - Historique horodaté (UTC) et infalsifiable de chaque action sensible réalisée en administration.
