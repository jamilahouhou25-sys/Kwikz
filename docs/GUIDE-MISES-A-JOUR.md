# Guide des sauvegardes, rollback et mises à jour — Kwikz

## 1. Sauvegarde avant modification ou migration Supabase

> Le plan gratuit Supabase ne propose pas de sauvegardes automatiques quotidiennes ni de retour arrière instantané (PITR). Sauvegardez toujours avant une migration SQL.

1. Depuis le tableau de bord Supabase (**Database → Backups** ou CLI `supabase db dump`) :
   ```bash
   npx.cmd supabase db dump -f backup-avant-migration.sql
   ```
2. Exportez également le catalogue non personnel depuis `/admin` (boutons **Export Questions JSON** et **Export Players JSON**).
3. En cas d'erreur après mise en ligne, utilisez **Rollback** dans Vercel (**Deployments → ⋯ → Promote to Production** sur l'ancien déploiement sain) afin de rétablir l'application sans perdre les données utilisateurs.

---

## 2. Ajouter ou mettre à jour des questions / joueurs dans le dépôt

1. Ajoutez les joueurs dans `src/lib/data/players-def-gk.ts` ou `src/lib/data/players-mid-att.ts` (ou les questions dans `src/lib/data/quiz/`).
2. Exécutez le pipeline média/catalogue si vous ajoutez un fichier Wikimedia sous licence libre :
   ```bash
   npm.cmd run catalog:validate
   ```
3. Mettez à jour `docs/SOURCES.md` pour toute nouvelle source.
4. Synchronisez la base Supabase (opération idempotente) :
   ```bash
   npm.cmd run seed:supabase
   ```

---

## 3. Maintenance et sécurité des dépendances

Vérifiez régulièrement les paquets :
```bash
npm.cmd audit --omit=dev
npm.cmd outdated
```
Avant tout redéploiement en production, exécutez la chaîne complète :
```bash
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```
