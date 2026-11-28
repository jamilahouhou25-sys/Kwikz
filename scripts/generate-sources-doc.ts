import fs from "node:fs/promises";
import path from "node:path";
import { CLUB_CATALOG, PLAYER_CATALOG, QUIZ_QUESTIONS } from "../src/lib/data/catalog";

async function main() {
  const lines: string[] = [
    "# Sources, Notes et Licences des médias — Kwikz",
    "",
    "> Toutes les images de joueurs et d'écussons ci-dessous proviennent de Wikimedia Commons et ont été vérifiées automatiquement via l'API Wikimedia Commons (`extmetadata`). Aucune image sous droit d'auteur non libre (« fair use ») n'est utilisée.",
    "",
    "## 1. Méthodologie des notes sur 99",
    "",
    "- **Joueurs actuels (`documented_estimate`) :** notes calibrées sur une échelle commune de 1 à 99 à partir des statistiques publiques de la saison de référence (2024 ou 2024-25), du temps de jeu, des distinctions officielles (Ballon d'Or, MVP de ligue, Soulier d'Or) et des références footballistiques publiques (Transfermarkt / FBref / palmarès officiels). Les joueurs notés **85/99 ou plus** sont classés **Stars**.",
    "- **Légendes (`documented_estimate`) :** notes calibrées sur leur période phare représentée sur la carte (saison de C1, Coupe du monde ou Ballon d'Or), afin de rester comparables aux joueurs actuels sur une même échelle sur 99. Toutes les légendes restent éligibles au tirage spécial (35 % au niveau du groupe de 5).",
    "- **Stabilité :** chaque note, source, méthode et saison de référence est figée dans la base de données et dans l'historique de chaque draft.",
    "",
    "## 2. Retraits appliqués pour conformité visuelle/licence",
    "",
    "- `amir-rrahmani` (Amir Rrahmani) : retiré du catalogue jouable car aucune photo libre sur Wikimedia Commons n'a été retournée automatiquement lors de la vérification API. Le vivier `CB` reste néanmoins suffisant pour toutes les formations et tous les ordres de sélection (vérifié par `npm run catalog:validate`).",
    "- Clubs sans écusson libre/domaine public vérifié sur Wikimedia Commons : non inclus dans les cartes de draft (conformément à l'Option A validée par le propriétaire).",
    "",
    `## 3. Écussons de clubs vérifiés (${CLUB_CATALOG.length})`,
    "",
    "| Club | Période de l'écusson | Licence | Auteur / Crédit | Source Wikimedia Commons |",
    "|---|---|---|---|---|",
  ];

  for (const club of CLUB_CATALOG) {
    lines.push(
      `| ${club.name.fr} | ${club.periodLabel} | ${club.crestLicense} | ${club.crestAttribution.replace(/\|/g, "/")} | ${club.crestSourceUrl} |`
    );
  }

  lines.push(
    "",
    `## 4. Portraits de footballeurs vérifiés (${PLAYER_CATALOG.length})`,
    "",
    "| Joueur | Poste | Club & Saison | Note / 99 | Licence | Source Wikimedia Commons |",
    "|---|---|---|---|---|---|"
  );

  for (const p of PLAYER_CATALOG) {
    lines.push(
      `| ${p.name.fr} | ${p.primaryPosition} | ${p.clubName.fr} (${p.seasonLabel}) | ${p.rating} | ${p.photoLicense} | ${p.photoSourceUrl} |`
    );
  }

  lines.push(
    "",
    `## 5. Questions du Quiz des cinq grands championnats (${QUIZ_QUESTIONS.length})`,
    "",
    "- Répartition vérifiée : au moins 21 questions par ligue et par thème de base (`recent` et `history`), soit **210 questions distinctes** vérifiées, expliquées et traduites en français, anglais et arabe.",
    "- Sources factuelles : archives officielles LFP (Ligue 1), Premier League, La Liga, Lega Serie A, DFL Bundesliga, UEFA (C1 / C3 / C4 / Euro) et FIFA (Coupes du monde). Les références exactes (`source_ref`) sont stockées avec chaque question."
  );

  await fs.writeFile(
    path.join(process.cwd(), "docs", "SOURCES.md"),
    lines.join("\n"),
    "utf8"
  );
  console.log("Generated docs/SOURCES.md successfully.");
}

main();
