# Kwikz — CAHIER DES CHARGES FULL STACK POUR GOOGLE ANTIGRAVITY

## Mission et priorités

Agis comme une équipe expérimentée : développement full stack, conception UX/UI, ingénierie de données, sécurité applicative défensive, QA et DevOps. Construis une application réellement utilisable et maintenable, et non une maquette, un simple générateur de code ou une démo avec boutons fictifs.

Le propriétaire est débutant en programmation et en sécurité : réalise toi-même les étapes de développement, explique simplement les rares démarches qui exigent sa connexion personnelle ou sa validation et accompagne-le jusqu'au fonctionnement complet en local. Ne publie pas en production, n'engage pas de dépense, ne supprime pas de données existantes et ne modifie pas de service externe sans accord explicite. Fais des choix raisonnables et réversibles, documente-les. Si le projet existe, inspecte-le d'abord, conserve ses fonctionnalités et applique la nouvelle identité visuelle définie ici, évite les modifications inutiles et ne remplace pas des fichiers ou données sans raison.

Lis **tout ce document** avant de commencer. Les sections 1 à 10 conservent les règles originales ; les sections 11 à 20 complètent le projet avec les véritables fonctionnalités full stack. En cas de divergence concernant le stockage, le chrono, l'autorité des scores ou les comptes, les sections full stack priment : le mode invité reste disponible, mais le serveur est la source de vérité des parties officielles. Ne retire aucune fonctionnalité historique.

Procède par étapes exécutables : examen de l'existant, architecture et migrations, données, moteur de jeu, interface, comptes et classement, multijoueur, administration, sécurité, tests, documentation et préparation du déploiement. Après chaque étape, lance les vérifications pertinentes, corrige les erreurs et poursuis. N'annonce pas une fonctionnalité comme terminée si elle n'a pas été implémentée et vérifiée. Ne fabrique pas de résultat ni de source. Utilise la documentation officielle des technologies retenues et des versions maintenues compatibles entre elles.

---

Construis Kwikz, un site web interactif sur le football destiné à mon portfolio. Implémente et vérifie le site complet dans le projet, avec des données jouables, des écrans de résultats et des parties qui fonctionnent du début à la fin. Si le projet existe déjà, examine sa structure et réutilise ses composants et sa configuration quand ils conviennent. Tu peux choisir la solution technique adaptée au projet.

# 1. Accueil et navigation

## 1.1 Hero — première section visible de l’accueil

Utilise **le logo officiel Kwikz fourni par le propriétaire**, dans le fichier `kwikz-logo.jpeg` joint au cahier des charges. Il représente le mot Kwikz en bleu nuit et vert menthe, un ballon de football au-dessus du i et un éclair vert menthe sur fond blanc. Ne crée pas un autre logo, ne remplace pas le visuel par du texte et ne modifie ni ses formes, ni ses proportions, ni ses couleurs. Le propriétaire doit pouvoir déposer ce fichier dans le projet ; copie l'original dans les assets publics de la marque (par exemple `public/brand/kwikz-logo.jpeg`) et utilise-le réellement sur la page. Si le fichier est absent, demande uniquement à l'utilisateur de le fournir ; ne génère pas de logo de substitution.

[Logo officiel Kwikz à intégrer](kwikz-logo.jpeg)

- Place la hero immédiatement sous la navigation. Utilise un fond blanc #FFFFFF dans cette section pour faire ressortir le logo bleu nuit et vert menthe, en l'intégrant harmonieusement au fond blanc de l'image. Les autres sections peuvent conserver l'ambiance de stade de nuit prévue dans la direction artistique.
- Centre le véritable logo, de manière dominante et lisible. L'image d'origine étant carrée et contenant beaucoup de marges blanches, ajuste son cadrage d'affichage pour réduire ces marges inutiles sans couper la moindre partie du mot, des lignes décoratives, du ballon ou de l'éclair. Préserve les proportions et le visuel original ; ne laisse pas un grand carré vide ou une bordure de couleur perceptible autour du logo.
- Sous le logo, affiche cette courte description, dans la langue choisie, en texte bleu nuit lisible :
  - **FR :** « Teste ta culture foot : devine les joueurs, compose ton onze idéal, réponds aux quiz et défie tes amis. »
  - **EN :** “Put your football knowledge to the test: guess the players, build your dream XI, take on quizzes and challenge your friends.”
  - **AR :** « اختبر معلوماتك الكروية: خمّن اللاعبين، كوّن تشكيلتك المثالية، أجب عن الأسئلة وتحدَّ أصدقاءك. »
- Ajoute sous cette description un bouton principal vert menthe #3DDC97, avec texte bleu nuit : « Jouer maintenant » / “Play now” / « العب الآن ». Le bouton amène vers la sélection des modes existants sur l'accueil, sans imposer de connexion.
- Conserve une composition aérée mais compacte : logo, description de une à deux lignes lorsque la largeur le permet, puis bouton. Sur mobile, adapte la largeur du logo et les espacements, sans débordements ni défilement horizontal ; la description et le bouton restent visibles et lisibles. Sur tablette et PC, conserve un alignement central harmonieux et évite les marges verticales inutiles.
- Applique une légère apparition progressive du logo et du texte au premier affichage (fondu et déplacement discret), sans animation permanente et sans retarder le bouton. Respecte la préférence de réduction des animations.
- Utilise une image responsive optimisée pour le web, avec dimensions réservées, chargement prioritaire dans la hero et texte alternatif « Kwikz ». Vérifie que le cadrage, le fond et les couleurs restent cohérents sur PC, mobile et tablette, et que le bouton atteint bien les modes de jeu dans les trois langues.

## 1.2 Sélection des modes

L’accueil affiche le nom Kwikz et donne accès à trois modes distincts :

- Devine le joueur
- Draft du onze idéal
- Quiz des cinq grands championnats

Ajoute un accès aux records personnels et un sélecteur de langue. Dans « Devine le joueur », crée un menu qui permet de lancer chacun des trois sous-modes séparément.

Sur les écrans de jeu, garde visibles les informations utiles à la décision en cours : la progression, les essais ou le chrono selon le mode, et l’action principale. Quand une partie est sauvegardée, donne accès à sa reprise depuis le mode concerné.

# 2. Devine le joueur

Une partie se joue dans un seul sous-mode et comprend exactement 5 footballeurs distincts à identifier. Le vivier mélange joueurs actuels et légendes. La difficulté monte progressivement au fil des cinq manches.

Affiche le numéro de la manche, le score courant et le nombre d’essais restants. Le joueur dispose de 3 essais maximum par footballeur :

- Bonne réponse au premier essai : 3 points.
- Bonne réponse au deuxième essai : 2 points.
- Bonne réponse au troisième essai : 1 point.
- Aucune bonne réponse après 3 essais : 0 point.

Après une bonne réponse ou le troisième essai raté, termine la manche, révèle le nom du footballeur et affiche les points gagnés. Le joueur passe ensuite à la manche suivante. À la fin des 5 manches, affiche le score sur 15.

## A. Indices progressifs

- Le joueur écrit librement le nom du footballeur.
- Affiche le premier indice au début de la manche.
- Révèle un deuxième indice après la première erreur et un troisième après la deuxième.
- Garde visibles les indices déjà révélés.

## B. Parcours en clubs

- Affiche le parcours du footballeur avec les clubs dans l’ordre chronologique.
- Propose 4 noms différents, dont un seul est la bonne réponse.
- Le joueur choisit un nom. Après une erreur, indique le choix incorrect et laisse les autres réponses disponibles jusqu’à la limite de 3 essais.

## C. Photo mystère

- Affiche une vraie photo du footballeur, floutée au début.
- Le joueur écrit librement son nom.
- Après la première erreur, diminue le flou et révèle une lettre du nom.
- Après la deuxième erreur, diminue encore le flou et révèle une deuxième lettre.
- À la fin de la manche, affiche la photo nette et le nom complet.
- Pendant la manche, garde les informations qui donneraient directement la réponse hors de l’interface. Choisis ou recadre les photos pour éviter qu’un nom ou un écusson devienne lisible avant la révélation finale.

Dans les deux sous-modes à réponse libre, accepte les variantes valides enregistrées pour chaque footballeur, y compris les graphies arabes disponibles. Gère les différences de majuscules, d’accents et d’espaces superflus. Une saisie vide ne consomme pas d’essai.

# 3. Draft du onze idéal

## Formation et sélection

1. Au lancement, tire au sort exactement 5 formations différentes. Le joueur en choisit une.
2. Place les 11 postes de cette formation sur le terrain.
3. Laisse le joueur appuyer sur n’importe quel poste libre, dans l’ordre qu’il veut.
4. Pour chaque poste, présente exactement 5 footballeurs distincts et compatibles avec le poste.
5. Le joueur sélectionne une carte et valide son choix. Une fois validé, le joueur reste définitivement à ce poste pour cette draft.
6. Un même footballeur ne peut occuper qu’un seul poste dans le onze.
7. Une fois les 11 postes remplis, le joueur désigne un seul capitaine parmi ses titulaires.
8. Affiche le onze final sur le terrain avec un repère sur le capitaine et la note de l’équipe.

Affiche la progression de la draft sur 11. Conserve les propositions déjà tirées pour un poste lorsqu’on ferme puis rouvre sa sélection ou qu’on recharge la page. Organise les tirages et le vivier afin de toujours garantir 5 choix valides, tout en empêchant qu’un footballeur déjà validé soit proposé pour un autre poste.

## Tirage des stars et des légendes

Le vivier comprend des joueurs actuels du monde entier et des légendes.

- Un joueur actuel noté 85/99 ou plus est une star.
- Une légende est éligible au tirage spécial quelle que soit sa note.
- Applique la probabilité au groupe entier de 5 cartes du poste. Utilise 35 % par défaut, dans la fourchette choisie de 30 à 40 %.
- Si le tirage spécial tombe, propose exactement 1 star ou légende et 4 joueurs ordinaires.
- Sinon, propose 5 joueurs ordinaires.
- Dimensionne le vivier par poste pour que les deux types de tirages restent possibles et que la règle fonctionne quelle que soit la formation ou l’ordre de sélection.

## Notes réalistes sur 99

La note d’un joueur doit représenter son niveau à la saison ou à la période affichée sur sa carte.

- Pour les joueurs actuels, utilise une note de référence fiable et une saison ou édition identifiée. Privilégie une référence commune pour comparer les joueurs.
- Pour les légendes, utilise une note de référence cohérente avec la période représentée sur la carte, sur une échelle comparable à celle des joueurs actuels.
- Si une référence fiable manque, calcule une estimation à partir de données vérifiables et de critères adaptés au poste, par exemple les arrêts pour un gardien et la finition pour un attaquant. Documente la méthode et indique que la note est une estimation.
- Conserve avec chaque note sa source, sa période et son type. La note d’une carte reste stable d’une draft à l’autre.
- La note finale est la moyenne arithmétique des 11 notes. Le capitaine a le même poids que les autres titulaires.

## Photos et écussons authentiques

Sur chaque carte de draft, affiche le nom, le poste, la note, la vraie photo du footballeur et le véritable écusson du club représenté.

- Pour un joueur actuel, fais correspondre le club, la photo et l’écusson à la saison de référence de la carte.
- Pour une légende, fais correspondre le club, la photo et l’écusson à la période représentée.
- Utilise aussi de vraies photos dans « Photo mystère ».
- Vérifie l’identité des joueurs, la correspondance des écussons et les conditions de réutilisation des visuels pour le site et pour l’image téléchargeable. Conserve les sources et les crédits requis.
- Si aucun visuel utilisable ne correspond à une carte, choisis un autre joueur et vérifie que chaque poste garde assez de choix valides.

## Image téléchargeable

Sur l’écran final de la draft, permets de télécharger une image de l’équipe. Elle contient le terrain, la formation, les 11 titulaires, le repère du capitaine et la note finale. Vérifie que les photos et les écussons apparaissent dans le fichier exporté et que les noms restent lisibles, y compris en arabe.

# 4. Quiz des cinq grands championnats

Avant chaque partie, le joueur choisit :

- Championnat : Ligue 1, Premier League, Liga, Serie A, Bundesliga ou les cinq mélangés.
- Thème : Football récent, Histoire ou Mélange.
- Longueur : 5, 10 ou 20 questions.

Le thème Football récent couvre notamment les joueurs, les clubs, les transferts et les résultats des dernières saisons. Le thème Histoire couvre notamment les anciens champions, les records, les légendes et les matchs marquants. Le thème Mélange combine les deux. Quand les cinq championnats sont sélectionnés, chacun doit apparaître dans la partie, même dans le format de 5 questions.

Prévois assez de questions factuellement vérifiées, expliquées et traduites pour jouer 20 questions distinctes en choisissant un seul championnat et un seul thème. Fais monter la difficulté au fil de la partie.

## Déroulement d’une question

1. Affiche 4 réponses, dont une seule est correcte, et un chrono de 30 secondes.
2. Une réponse validée termine la question. Si le temps arrive à zéro, verrouille la question et indique « Temps écoulé ».
3. Affiche tout de suite si la réponse était correcte, incorrecte ou expirée, ainsi que la bonne réponse.
4. Laisse le joueur appuyer sur « Question suivante ». Lance le nouveau chrono lorsque la question suivante s’affiche.

À la fin, affiche le nombre de bonnes réponses sur le nombre total de questions. Une question expirée rapporte zéro. Le joueur peut revoir toutes les questions, ses réponses ou les expirations, la bonne réponse et son explication.

# 5. Records et reprise de partie

Permets de jouer sans compte (mode invité). En mode invité, conserve les données dans le navigateur pour un usage personnel, sans classement mondial. En mode connecté, conserve les mêmes éléments et synchronise-les durablement côté serveur :

- Le meilleur score de chacun des trois sous-modes de « Devine le joueur ».
- Les meilleurs scores du quiz, en gardant le nombre de questions pour que le résultat reste lisible.
- Le onze le mieux noté, avec sa formation, ses 11 titulaires, son capitaine et sa note. Permets de revoir ce onze sur le terrain.
- La langue sélectionnée.

Permets de reprendre une partie en cours dans chacun des trois modes après rechargement ou fermeture de l’onglet. Restaure la manche ou la question en cours, les choix déjà proposés, les réponses, les points et le nombre d’essais restants. Dans la draft, restaure la formation, les joueurs déjà validés et l’étape du choix du capitaine si elle est en cours.

Dans le quiz, utilise une heure d’expiration persistante (heure serveur pour les parties officielles, heure locale pour les parties invitées) pour que les 30 secondes continuent de s’écouler pendant l’absence du joueur. Si la question est expirée à son retour, affiche la correction de cette question et laisse-le passer à la suivante. Ne redémarre le chrono que lorsque la prochaine question s’affiche. Évite qu’un rechargement enregistre deux fois une réponse, des points ou un record.

# 6. Français, anglais et arabe

Traduis toute l’expérience : accueil, navigation, boutons, consignes, indices, questions, réponses, explications, messages, résultats et records.

En arabe, applique une mise en page de droite à gauche à la navigation, aux formulaires et aux textes. Vérifie le rendu des noms de joueurs, des scores, des chronos et des formations qui mêlent éventuellement du texte arabe et des chiffres. Garde le terrain et la disposition tactique lisibles dans les trois langues. Le changement de langue conserve la progression et les réponses déjà validées.

# 7. Direction artistique et harmonie visuelle

Cette nouvelle identité remplace intégralement l’ancienne palette et l’ancien logo, y compris dans les composants existants, les variables CSS, les exports et les écrans administratifs. Le fichier `reference-palette.jpeg` sert uniquement de référence chromatique : ne pas reproduire la page du logiciel ni afficher la capture sur Kwikz.

Crée une identité originale pour Kwikz qui mélange l’ambiance d’un stade de nuit et la lisibilité d’un tableau tactique. Utilise cette palette pour toute l’interface :

- Blanc #FFFFFF : fond dominant des menus, des quiz et des résultats, cartes et lignes du terrain.
- Bleu nuit #0B1640 : textes, titres, sections à l’ambiance stade de nuit et fond du terrain.
- Vert menthe #3DDC97 : bouton de l’action principale, avec du texte bleu nuit.

Le blanc donne de la clarté aux écrans de lecture. Le bleu nuit installe l’ambiance de stade à l’accueil et dans la draft. Dessine le terrain tactique en bleu nuit avec des lignes blanches et place les cartes des joueurs dessus. Les photos et les écussons gardent leurs couleurs d’origine.

Réserve le vert menthe au bouton important de l’étape, comme « Commencer le quiz », « Valider le joueur » ou « Question suivante ». Utilise des boutons à contour pour les actions secondaires. Signale une bonne ou une mauvaise réponse avec une icône et un libellé traduit, par exemple « ✓ Bonne réponse » et « ✕ Réponse incorrecte ».

Utilise le bleu nuit comme fond dominant des sections immersives, le blanc pour les surfaces de lecture et le vert menthe comme accent mesuré. Sur fond bleu nuit, utilise du texte blanc ; sur fond blanc ou vert menthe, utilise du texte bleu nuit. Évite le texte blanc sur vert menthe et le texte vert menthe sur blanc pour les petits libellés. Centralise les trois couleurs dans des variables CSS ; seules leurs opacités et nuances dérivées sont admises pour les bordures, ombres et états. Vérifie les contrastes WCAG AA, les focus visibles et les états correct/incorrect sans dépendre de la couleur seule. Le logo fourni reste intact, même si ses pixels ne correspondent pas exactement aux codes CSS. Sur fond sombre, présente le logo sur un support blanc adapté plutôt que de recolorer le fichier.

Utilise une hiérarchie typographique et des espacements cohérents. Garde les cartes, boutons et états visuels reconnaissables d’un mode à l’autre. Le style des cartes de la draft doit être propre à Kwikz.

# 8. Animations cohérentes et fluides

Utilise les animations pour montrer le résultat d’une action ou guider vers l’étape suivante. Garde le même langage d’animation sur tous les écrans.

- Boutons et cartes : retour visuel bref au survol, au focus clavier et à l’appui. La sélection reste claire sur écran tactile.
- Navigation et changement de question : fondu court et léger déplacement, sans faire sauter la mise en page.
- Indices et lettres : fais apparaître uniquement le nouvel élément. Les informations précédentes restent en place.
- Photo mystère : fais évoluer le flou en douceur aux deux moments prévus par les règles.
- Draft : fais apparaître les 5 propositions ensemble, puis anime brièvement la carte validée à son emplacement sur le terrain.
- Quiz : rends la progression du chrono lisible, sans clignotement. Le délai de 30 secondes se calcule indépendamment de l’animation.
- Résultats : fais apparaître le score ou le onze avec une transition discrète et affiche le résultat sans attendre la fin de l’animation.

Privilégie les transitions courtes, autour de 150 à 250 ms pour les interactions courantes, et des propriétés peu coûteuses comme l’opacité et les transformations. Réserve le flou animé à la photo mystère. Prends en charge la préférence de réduction des animations du système. Aucune animation ne doit retarder une réponse, bloquer un bouton ou recréer une manche.

# 9. PC, mobile, tablette et fluidité

Adapte la mise en page à l’espace disponible, en portrait et en paysage.

- Sur PC : utilise l’espace pour rendre le terrain et les propositions lisibles côte à côte lorsque la largeur le permet. Rends les commandes utilisables au clavier, avec un focus visible.
- Sur tablette : adapte les grilles et la position des commandes aux deux orientations, avec des cartes faciles à toucher.
- Sur mobile : empile les sections quand nécessaire. Présente les 5 options de draft dans un panneau adapté à la largeur de l’écran. Garde le terrain visible sans défilement horizontal et les choix, le chrono et les boutons lisibles. Le clavier du téléphone doit laisser la saisie et sa validation utilisables dans les modes à réponse libre.

Utilise des polices lisibles, des zones tactiles confortables et des états accessibles hors survol. Teste les noms longs, les textes arabes et les petits écrans. Évite le défilement horizontal, le texte coupé et le déplacement soudain de la mise en page au chargement des images.

Optimise les photos, réserve leur espace avant chargement et charge en priorité celles utiles à l’écran actuel. Charge les visuels du reste du jeu à la demande. Évite les animations lourdes et les effets permanents susceptibles de ralentir le site sur les appareils moins puissants.

# 10. Vérification et livraison

Teste les parcours en conditions réelles avant de considérer le site terminé :

- Termine une partie dans chacun des trois sous-modes de « Devine le joueur ». Vérifie les 5 manches, les 3 essais, le barème sur 15, les indices successifs et la révélation progressive de la photo et des lettres.
- Termine une draft en choisissant les postes dans un ordre libre. Vérifie les 5 formations, les 5 options par poste, le seuil de 85, le tirage spécial au niveau du groupe, les choix définitifs, le capitaine, la moyenne des notes et l’image téléchargée.
- Joue des quiz de 5, 10 et 20 questions. Vérifie les filtres, la difficulté progressive, le chrono, l’expiration, la bonne réponse immédiate et la correction complète à la fin.
- Recharge la page pendant chacun des trois modes. Vérifie la reprise, les records, le maintien des tirages et l’expiration du chrono pendant l’absence.
- Teste le français, l’anglais et l’arabe sur PC, mobile et tablette. Vérifie la navigation au clavier, les interactions tactiles, le rendu en arabe, la préférence de réduction des animations et l’absence de débordement horizontal.

À la fin, indique comment lancer le site, quelles sources ont été utilisées pour les données, les notes et les visuels, et quels parcours et formats d’écran tu as effectivement vérifiés.

---

# 11. Architecture full stack obligatoire

## 11.1 Technologies et structure

- Frontend et serveur : Next.js (App Router), TypeScript strict, React ; privilégier les composants serveur lorsque pertinent, les composants clients uniquement pour l'interaction. Styles avec Tailwind CSS et variables CSS pour la palette, en préservant l'identité existante. Si le projet est déjà construit avec une autre architecture compatible, conserver ce qui fonctionne et justifier toute migration.
- Backend : routes API / actions serveur Next.js selon le besoin, avec séparation des couches UI, validation, métier, accès aux données et autorisation. Aucun calcul de score officiel ne dépend de la confiance dans le client.
- Supabase : PostgreSQL, Auth, Storage selon les besoins et Realtime pour les duels. RLS activée et permissions minimales. Migrations versionnées en SQL. Les opérations sensibles restent exclusivement serveur.
- Hébergement cible : Vercel pour l'application et Supabase pour les données. Configurer séparément développement, préproduction et production lorsque possible. Prévoir un environnement local de développement avec données de démonstration explicitement identifiées.
- Validation des entrées avec un schéma typé (par exemple Zod). Tests unitaires, d'intégration et E2E avec les outils compatibles du projet (par exemple Vitest et Playwright).
- Structure modulaire claire : composants UI, modules des trois jeux, module des duels, administration, internationalisation, validation, serveur, migrations, scripts d'import documentés, tests et assets. Réutiliser le moteur de règles des jeux entre les modes ; ne pas dupliquer le barème ou les règles de sélection.
- Garder le site utilisable sur une connexion lente : chargement progressif, mise en cache des seuls contenus publics, pagination des listes, index adaptés aux consultations fréquentes. Ne jamais placer de données privées ni de réponses cachées dans un cache partagé.

## 11.2 Variables d'environnement et configurations

Créer un fichier .env.example avec noms et valeurs fictives uniquement. Expliquer précisément à l'utilisateur où obtenir les valeurs nécessaires et où les renseigner de façon privée. Seuls l'URL Supabase et la clé publique prévue pour le client peuvent être exposées au navigateur ; les secrets privilégiés et les clés des fournisseurs restent serveur. Ne jamais intégrer de vrais secrets au dépôt, au code frontend, aux logs ou aux fichiers de démonstration.

Ne pas inventer d'identifiants, de comptes, de clés ou de projet distant. N'effectuer aucune configuration facturée sans validation. Si les identifiants externes ne sont pas encore disponibles, construire et tester les éléments indépendants, fournir une configuration locale reproductible, et expliquer exactement quelles étapes restent bloquées. Ne pas présenter un stockage local simulé comme un backend de production.

# 12. Comptes utilisateurs et profil

## 12.1 Authentification et accès

- Accueil public et accès immédiat aux trois modes sans inscription obligatoire.
- Le visiteur peut créer un compte avec email, mot de passe et pseudo public ; prévoir connexion, déconnexion, vérification de l'adresse email, réinitialisation du mot de passe et gestion de session via Supabase Auth.
- Utiliser le mécanisme officiel de session compatible Next.js et son modèle de cookies, sans gérer ni conserver soi-même les mots de passe. Gérer expiration, renouvellement et erreurs de connexion proprement.
- Les fonctionnalités officielles (classements, historique cloud, duels) exigent un compte authentifié et vérifié. Les accès sont contrôlés côté serveur, pas uniquement masqués dans l'interface.
- Proposer un lien clair vers l'accueil, le profil et les records ; afficher des messages explicites en cas d'erreur, sans révéler d'informations techniques ou inutiles sur d'autres comptes.
- Les pseudos publics ne doivent pas afficher par défaut l'email ou le nom réel. Valider leur longueur et leurs caractères, normaliser et garantir leur unicité. Permettre de changer le pseudo dans des limites raisonnables. Prévoir un avatar facultatif via un choix d'icônes originales (pas de téléchargement libre obligatoire).
- Préférences de langue et d'accessibilité enregistrées sur le compte. Permettre l'accès aux données du compte et sa suppression après confirmation avec traitement des données liées. Prévoir les mentions de confidentialité et les conditions d'utilisation adaptées ; signaler au propriétaire toute décision juridique à vérifier avant publication.

## 12.2 Records et historique

- Pour chaque utilisateur, sauvegarder sur le serveur les records individuels, les parties en cours et terminées, les scores, les équipes, la progression et les résultats, pour retrouver le tout après connexion sur un autre appareil.
- Historique filtrable par mode et date : score, nombre de questions, niveau/difficulté représenté par le mode, durée si fiable, date et détail de la partie. La draft conserve l'identité des 11 cartes, les notes au moment du choix, la formation et le capitaine ; le quiz conserve les éléments nécessaires à la correction.
- Page profil privée : pseudo, langue, meilleurs scores, nombre de parties terminées, historique, meilleur onze réaffichable et téléchargeable.
- Un visiteur peut conserver ses propres records locaux, sans transfert automatique de scores locaux non vérifiés dans le classement officiel. Lors de l'inscription, proposer de conserver les préférences locales ; l'historique invité reste distinct ou marqué comme non vérifié.
- Les parties officielles et duels nécessitent une connexion réseau. En cas de coupure, indiquer l'état, permettre de reprendre à partir du serveur, éviter la double validation et ne jamais attribuer arbitrairement de points. Les parties invitées peuvent continuer avec les données chargées.

# 13. Modèle de données PostgreSQL

Construire un schéma normalisé, typé, avec contraintes, clés étrangères, index, dates UTC côté serveur et migrations reproductibles. Les noms ci-dessous sont des entités de référence ; les variantes sont admises si elles préservent intégralement les fonctionnalités.

| Entité | Données principales |
|---|---|
| profiles | ID lié à Auth, pseudo public unique, langue, état du compte, dates |
| roles / user_roles | rôles attribués uniquement par processus serveur autorisé ; joueur, administrateur |
| leagues | identifiant stable, nom, pays, détails et traductions |
| clubs | identifiant, nom, championnat/période, écusson et source |
| players | identifiant stable, nom, nationalité, statut actuel/légende, références |
| player_aliases | variantes de nom autorisées et langue |
| player_club_history | club, ordre chronologique, période et type de passage |
| player_cards | joueur, saison/période, club représenté, postes compatibles, note entière sur 99, source et méthode de note, photo, crédits |
| player_clues | trois indices ordonnés par joueur, difficulté, traductions |
| media_assets | références fichier, source, attribution, conditions de réutilisation, rattachement et état |
| formations / formation_slots | formations, exactement 11 postes, coordonnées tactiques et compatibilités |
| quiz_questions | championnat, thème, difficulté, version, statut, source |
| quiz_question_translations | libellés et explications FR/EN/AR |
| quiz_options / option_translations | quatre choix par question, traductions et bonne réponse dans une zone privée au serveur |
| game_sessions | utilisateur, mode et sous-mode, statut, paramètres, progression, version, démarrage et fin |
| game_rounds | contexte de la manche, sélection/identifiant privé, ordre, expiration et résultat |
| game_actions | actions validées, horodatage serveur, clé d'idempotence et séquence |
| draft_selections | poste, carte, propositions initiales persistées, choix validé, capitaine |
| game_results | score final officiel, ajouts uniques par partie et métadonnées |
| personal_records | meilleurs résultats par utilisateur et catégorie (ou vues dérivées fiables) |
| duel_rooms / duel_members | identifiant, code d'invitation, joueurs, état, paramètres et délais |
| duel_rounds / duel_answers | questions communes, temps, réponses validées, résultats |
| admin_audit_logs | administrateur, action, cible, date et résultat sans secrets |
| analytics_daily | statistiques agrégées minimales si nécessaires au tableau de bord |

Exigences de cohérence :
- Clés uniques contre la duplication de records, actions réessayées et cartes d'un même footballeur sélectionnées deux fois dans une draft.
- Séparer les données autorisées en lecture publique des champs privés : réponse correcte, alias à accepter pendant une manche officielle, joueur mystère, identifiants révélateurs, indices futurs, choix futurs et données administratives. Une réponse cachée ne doit pas être envoyée indirectement via un objet trop large, un fichier public ou une sérialisation.
- Les contenus restent versionnés ou figés au démarrage d'une session afin qu'une modification administrative n'altère pas des parties en cours ni les historiques. Interdire les suppressions qui casseraient les références ; privilégier dépublication/archivage.
- Ajouter les contraintes de plage pour notes, scores, états, ordres et nombres de choix ; vérifier les règles multi-lignes au moment de la publication ou via une opération transactionnelle appropriée.
- Ne pas demander l'email dans les tables de profil public ; aucune donnée sensible dans les réponses publiques.
- Prévoir un seed reproductible, distinct des données de production ; ne pas écraser les comptes ou résultats réels avec un seed.

# 14. Moteur officiel et API

## 14.1 Contrat serveur

Créer des interfaces serveur typées et documentées pour : créer une partie, récupérer sa vue filtrée, soumettre une réponse, progresser, demander les propositions d'un poste, valider un choix, définir le capitaine, terminer une partie, récupérer ses records et son historique, consulter les classements publics, gérer les duels et les opérations admin.

Pour chaque action d'écriture, vérifier la session, le propriétaire ou le rôle, le schéma des données, l'état du jeu, les identifiants autorisés et la succession valide des actions. Recalculer côté serveur le résultat, répondre avec l'état canonique et gérer atomiquement les validations concurrentes. Retourner des erreurs utilisateur claires et localisées. Utiliser des identifiants de requête/idempotence et une version de session pour empêcher les validations ou points en double en cas de rechargement, deuxième onglet ou nouvelle tentative réseau.

## 14.2 Devine le joueur

- Le serveur choisit les 5 joueurs distincts, leur ordre et les niveaux de difficulté ; expose uniquement les indices actuellement autorisés, les quatre noms lorsque nécessaire et le visuel correspondant au stade de révélation.
- Le serveur compare les réponses aux variantes autorisées et applique strictement le barème 3/2/1/0 et la limite de 3 essais. Une réponse vide ne consomme rien.
- Pour la photo mystère, préparer des niveaux de flou distincts côté serveur ou des ressources prétraitées non révélatrices. Ne pas livrer prématurément la photo nette, le nom dans l'URL ou les métadonnées, ni les indices futurs dans les parties officielles. Révéler la photo nette et le nom uniquement à la fin de la manche. Utiliser les ressources via un accès approprié au niveau de révélation.
- Après résolution, renvoyer le résultat, points, réponse et état suivant. La progression reste contrôlée par le serveur.

## 14.3 Draft

- Le serveur sélectionne les 5 formations distinctes et gère les 5 propositions valides par poste. Appliquer le tirage spécial de 35 % **au groupe**, jamais indépendamment à chaque carte ; exactement une star/légende si le tirage est spécial, zéro sinon.
- Persister le tirage initial par poste ; maintenir sa stabilité tant que les cartes restent possibles. Si une carte proposée ailleurs devient occupée, remplacer seulement cette carte conflictuelle par une carte admissible de la même catégorie, en conservant les autres choix et le résultat du tirage spécial. Réserver ou répartir les propositions lorsque pertinent pour empêcher les conflits ; garantir en amont un vivier suffisant pour toutes les formations et séquences.
- Valider les choix côté serveur, dans une transaction : poste existant et libre, carte proposée et valide, joueur non déjà retenu, compte propriétaire. Un choix validé est définitif.
- Après 11 choix, accepter un seul capitaine parmi les titulaires ; calculer la moyenne des 11 notes serveur et conserver la précision de calcul pour comparer les records. Afficher une note sur 99 à une décimale et traduire son format.
- Exporter le onze en image PNG haute définition, sans clé ni donnée privée, avec les visuels licitement exploitables et attribution requise. Le téléchargement doit réellement fonctionner sur PC, mobile et tablette.

## 14.4 Quiz

- Le serveur sélectionne les questions distinctes, les options et leur ordre selon les filtres et la difficulté, respecte la couverture des cinq ligues lorsque choisies.
- Ne renvoyer la bonne réponse et son explication qu'après la résolution de la question. Le serveur fixe l'échéance officielle de 30 secondes à l'affichage de chaque nouvelle question, valide la réception par rapport à l'échéance et décide de l'expiration. L'interface représente l'heure serveur ; la correction reste affichée jusqu'à l'action suivante.
- Ne pas réinitialiser le chrono lors d'une reconnexion. Une question expirée ne donne aucun point. Terminer et enregistrer côté serveur une partie complète une seule fois.
- Permettre le changement de langue pendant les parties sans altérer les identifiants des réponses ou la progression.

# 15. Classements mondiaux

Créer une page « Classements » accessible à tous en lecture, avec sélecteurs traduits et affichage clair du rang, du pseudo public, du résultat et de la date. Le classement repose exclusivement sur les résultats serveur de comptes vérifiés ; aucun score envoyé directement par un navigateur n'est accepté comme source de vérité.

- Devine le joueur : classement distinct pour chaque sous-mode, meilleur score sur 15 par joueur.
- Draft : meilleure moyenne officielle sur 99, avec séparation visuelle des scores et affichage facultatif de la formation. Les joueurs peuvent choisir de partager publiquement leur onze ; sans accord, ne montrer que le pseudo et le score.
- Quiz : classement par championnat (dont mélange), thème et longueur (5/10/20) pour comparer des formats homogènes.
- Duels : victoires et nombre de matchs terminés ; afficher les égalités, ne pas mélanger les résultats de duels et les quiz individuels.
- Si égalité de score, afficher un rang partagé ; ordre stable secondaire (date de réalisation puis identifiant stable). Ne pas avantageusement mélanger des durées de jeu incomparables.
- Afficher les 50 premiers avec pagination ou chargement progressif et la position personnelle pour un compte connecté. Prévoir classement global et filtres temporels simples (semaine / tout le temps), avec période et fuseau explicites.
- Les contenus ne comportent jamais d'adresses email, données privées ou clés techniques. Prévoir gestion des comptes modérés et exclusion des résultats invalidés, avec audit administratif.
- Expliquer honnêtement que les protections limitent la triche sans garantir son absence (recherche externe de réponses, par exemple).

# 16. Multijoueur en temps réel — duel quiz

Ajouter un quatrième accès secondaire « Duel en ligne », distinct des trois modes originaux et de leurs règles. Commencer par un duel de quiz à deux joueurs authentifiés, sans chat libre, sans mise d'argent ni paiement. Expérience proposée :

1. Un joueur crée une salle privée, choisit championnat, thème et 5, 10 ou 20 questions, obtient un code d'invitation et peut le copier.
2. Son ami rejoint avec le code. La salle accepte exactement deux joueurs, avec affichage des pseudos et état prêt. Le créateur ne peut lancer qu'après validation des deux participants.
3. Le serveur prépare une série commune de questions et choix dans le même ordre et fixe les échéances de 30 secondes, synchronisées pour les deux. Un point par bonne réponse ; aucun point pour réponse incorrecte ou expirée.
4. Chaque joueur répond indépendamment ; une validation reste définitive. Ne révéler ni la réponse de l'autre, ni la correction avant que les deux aient répondu ou que l'échéance commune soit dépassée. Afficher ensuite la correction, l'état des deux réponses, le score et une transition vers la manche suivante (délai commun annoncé, par exemple 5 secondes).
5. À la fin, afficher vainqueur ou égalité, scores, récapitulatif des réponses et bouton retour. Enregistrer le résultat serveur une seule fois. Permettre une revanche créant une nouvelle partie.
6. Prévoir état « reconnexion », reprise dans la salle depuis le profil, gestion de la fermeture de salle et de la déconnexion. Si un joueur quitte définitivement, après un délai de grâce configurable (par défaut 60 secondes), terminer avec état abandon distinct ; ne compter une victoire officielle que selon une règle documentée empêchant les abandons répétés de fausser le classement. Les salles non lancées expirent après une durée raisonnable.
7. Realtime diffuse uniquement l'état autorisé et les corrections après leur révélation ; toute décision reste serveur. Le client peut se resynchroniser avec l'état serveur par une lecture normale si Realtime est interrompu. Restreindre l'abonnement et les lectures aux membres autorisés.

# 17. Tableau de bord administrateur

Créer une zone distincte, responsive, accessible uniquement aux administrateurs explicitement désignés par une procédure documentée côté serveur ; aucun bouton public ni paramètre de profil ne doit permettre de s'attribuer ce rôle.

- Vue synthèse : nombre de comptes, parties terminées, sessions par mode, moyenne de score/draft, questions actives, état des imports, données manquantes et statistiques personnelles uniquement si nécessaires et autorisées. Afficher des données agrégées réelles ; ne jamais simuler des statistiques de production.
- Gestion des joueurs et cartes : recherche, filtres (poste, club, période, statut), création/édition/archivage, alias, parcours, indices, notes et références, vérification des crédits médias et compatibilités. Interface de prévisualisation.
- Gestion des questions : ajout, modification, traduction, difficulté, championnat, thème, quatre choix, bonne réponse, explication, source, brouillon/publié/archivé.
- Import de données structurées (CSV/JSON) dans un circuit admin contrôlé : validation de structure, taille, aperçu, signalement des lignes invalides et des doublons, confirmation avant écriture, transaction ou compte rendu précis. Pas d'import d'exécutables. Export des contenus non personnels selon besoin.
- Contrôles de publication : trois langues, données complètes, question avec exactement une bonne réponse, quatre options uniques, indices et images présents, sources fiables, capacité des viviers de quiz et de draft suffisante. Afficher les erreurs et bloquer la publication de données invalides.
- Gestion des utilisateurs : recherche limitée, modération des pseudos, suspension/rétablissement avec motif, invalidation documentée de résultats qui enfreignent les règles. Pas d'accès aux mots de passe, secrets ou données privées sans nécessité. Confirmer les opérations destructives et journaliser toute action sensible.
- Prévoir recherche, tri, pagination, états de chargement, erreurs, listes vides, navigation clavier et adaptation mobile. Ne pas intégrer de fonctionnalités dangereuses comme exécution libre de code/SQL depuis l'interface.

# 18. Sécurité applicative, protection des données et exploitation

Appliquer une défense en profondeur. Utiliser les mécanismes maintenus des bibliothèques, vérifier les documentations officielles et expliquer les choix de configuration. Ne pas prétendre garantir une sécurité absolue.

## 18.1 Autorisations et données

- RLS sur toutes les tables exposées par les interfaces de données ; politiques restrictives par défaut. Lecture publique limitée aux contenus publiés et aux vues de classement volontairement publiques, sans champs privés. Les utilisateurs ne lisent et ne modifient que les éléments de profil et parties autorisés ; pas d'écriture directe sur les résultats officiels, données d'admin, rôles ou registres d'audit.
- Pour chaque endpoint serveur, appliquer explicitement authentification, autorisation, contrôle de propriété et contrôle de l'état. Les permissions du serveur et de la base sont complémentaires. Ne jamais considérer un indicateur transmis par le client comme preuve de rôle, d'identité ou de score.
- Les opérations privilégiées utilisent des identifiants serveur isolés et à privilèges minimaux ; éviter de recourir inutilement à une clé de service contournant les politiques RLS. Ne jamais la transmettre au frontend.
- Restreindre les ressources Storage privées et les canaux Realtime aux accès appropriés. Contrôler les chemins, le type MIME, la taille et la provenance des médias administrés ; ne récupérer des ressources distantes que depuis des sources autorisées. Éviter les chargements distants arbitraires.
- Utiliser transactions/contraintes et vérifications d'idempotence pour préserver l'intégrité. Prévoir révocation des accès lors d'une suspension.

## 18.2 Protection Web

- HTTPS en production ; politiques de cookies appropriées au flux d'authentification officiel, protection des actions sensibles contre les requêtes intersites non autorisées, contrôle des origines et redirections de connexion explicitement autorisées.
- Requêtes SQL paramétrées, validation de taille/type/format/énumération côté serveur, échappement des affichages, absence d'injection de HTML non fiable, politique CSP et en-têtes de sécurité adaptés à l'application et à ses fournisseurs.
- Limiter les requêtes par utilisateur et, lorsque approprié, adresse réseau, pour la connexion, création de comptes, soumissions de jeu, création/jonction de salles, imports et opérations administratives. Employer un mécanisme partagé et persistant adapté à un hébergement distribué, configurable et sans dépendre d'une mémoire locale éphémère. Gérer les limites avec des messages clairs et une attente raisonnable.
- Authentification robuste, vérification email, procédure de réinitialisation fournie par le service, MFA recommandée pour les administrateurs et activable avant la mise en ligne. Ne conserver aucun mot de passe dans les tables applicatives.
- Vérifier les mises à jour de dépendances et alertes de sécurité avec les outils standards de gestion du projet ; maintenir un lockfile. Corriger ou documenter les dépendances problématiques, ne pas désactiver les protections pour passer les tests.
- Les journaux doivent exclure secrets, jetons, mots de passe, réponses cachées et données personnelles inutiles. Ne pas retourner de stack trace en production. Prévoir journalisation structurée des erreurs et des actions administratives, alertes sur indisponibilité et quotas.
- Ne pas intégrer de suivi publicitaire, de collecte excessive ou de cookies facultatifs sans décision du propriétaire. Concevoir une suppression de compte et une durée de conservation documentée. Respecter les licences des visuels et données ; ne contourner aucun accès payant ou restriction.

## 18.3 Vérifications défensives

Écrire des tests de permissions et de validation dans le code local et un environnement de test contrôlé, avec comptes fictifs et données de test. Vérifier notamment :
- un visiteur ne voit pas les éléments privés ; un utilisateur ne peut ni lire les données privées d'un autre ni modifier ses parties ou points ; un joueur non administrateur n'accède pas aux fonctions admin ;
- les réponses incorrectes ou données invalides sont traitées conformément aux règles ; aucun résultat officiel ne provient directement du client ;
- la concurrence, les rechargements et les reprises n'attribuent pas deux fois des points ; les limites d'expiration sont vérifiées ;
- les vues publiques, les sérialisations et les ressources distribuées ne révèlent pas les réponses futures ni les secrets ;
- les règles de stockage et de transmission ne rendent pas accessibles des informations privées ;
- les limites de requêtes et mécanismes de session se comportent comme prévu, les erreurs sont lisibles et les logs ne contiennent pas de secrets.

Examiner le code et les migrations pour identifier les faiblesses et les corriger, sans créer d'exploits ni réaliser de tests offensifs sur des systèmes externes. Remettre un rapport simple : problème, correction, test défensif, limites restantes. Prévoir une revue humaine indépendante avant ouverture à un large public.

# 19. Interface intégrée et données réelles

- Garder la palette stricte blanc #FFFFFF, bleu nuit #0B1640 et vert menthe #3DDC97 partout : public, profil, classements, duel, admin et états d'erreur. Respecter la direction artistique des sections 7 à 9 ; aucune identité de jeu existant à imiter à l'identique.
- Ajouter les liens Profil/Connexion, Records, Classements et Duel à la navigation sans congestion sur mobile. Menu repliable accessible, accès principal aux trois jeux inchangé.
- Harmoniser les nouveaux écrans : typographie, boutons, cartes, espacements, transitions de 150–250 ms, structure logique. Les actions importantes restent vert menthe, les états positifs/négatifs utilisent aussi des icônes et libellés. Tenir compte de l'accessibilité, des contrastes et du mode RTL.
- États de chargement discrets, gestion des erreurs et bandeau de reconnexion, écrans vides utiles et indicateurs de sauvegarde. Rien ne doit sauter horizontalement ou masquer les commandes de jeu.
- Prévoir des états server-side de données manquantes et médias indisponibles, mais ne pas remplacer une vraie photo exigée pour une carte publiée par une photo d'un autre joueur ou un portrait inventé. Retirer les contenus inutilisables du catalogue jouable ; vérifier à nouveau la capacité des viviers.
- Constituer un catalogue réel et sourcé : joueurs actuels et légendes, clubs, formations, notes cohérentes par saison, vraies photos et écussons autorisés, questions vérifiées. Prioriser des sources fiables, documenter chaque référence et son droit d'utilisation. Utiliser des assets locaux optimisés ou un stockage autorisé, éviter le hotlink non fiable. Les données de jeu sont importées et administrables en base, pas codées en dur dans l'interface.
- Prévoir suffisamment de joueurs par poste pour tout tirage, indépendamment des formations, ainsi qu'au moins 20 questions distinctes par championnat et par thème de base (donc au moins 200 questions vérifiées, traduites et publiables pour les cinq ligues et les deux thèmes de base). Mélange utilise ces contenus sans duplication. Le catalogue doit rester suffisant après archivage ; valider automatiquement les quantités et les contraintes combinatoires.
- Les vraies données, les notes et les sources doivent être vérifiées. Si des droits, données ou identifiants sont indisponibles, le signaler précisément, préparer un import licite et ne pas présenter des contenus fictifs comme vrais.

# 20. Livraison, déploiement et validation finale

## 20.1 Exécution et documentation pour un débutant

Fournir le projet complet, README en français simple et technique, instructions de lancement exactes adaptées à l'OS de l'utilisateur, fichier .env.example, migrations, commandes de seed/import, scripts de vérification et tests, guide d'administration, liste des sources/attributions et guide des mises à jour.

Décrire étape par étape comment créer/configurer Supabase, appliquer les migrations, renseigner les variables d'environnement sans publier de secrets, configurer le domaine de redirection Auth, désigner un premier administrateur via une procédure locale/officielle autorisée, vérifier la configuration du courrier de vérification, lancer en local et effectuer un premier test. Expliquer ce qui est gratuit ou potentiellement payant après vérification des tarifs/quotas actuels ; ne promettre aucun coût fixe ni absence de frais. Utiliser une préproduction séparée avant la mise en ligne.

Préparer le déploiement Vercel (build, variables, environnement, domaine et HTTPS, configuration Auth, données, contrôles). Ne pas déployer sans l'accord du propriétaire, ne pas remplacer un site antérieur ou modifier un domaine sans autorisation. Prévoir vérification après publication, rollback du déploiement et procédure de sauvegarde/restauration adaptée au plan Supabase, avec sauvegarde avant migration importante. Ne pas lancer de restauration destructrice sans accord.

## 20.2 Critères d'acceptation

- Vérifier le nouveau logo dans la hero et la cohérence de la palette #0B1640, #FFFFFF et #3DDC97 sur tous les écrans, y compris les exports de draft. Vérifier qu’aucune ancienne couleur de marque ni ancien logo ne subsiste dans l’interface. Les photos et écussons authentiques restent inchangés.

En plus des tests de la section 10 :
- Le mode invité reste totalement jouable sans compte, avec records personnels locaux.
- Le compte peut être créé, vérifié, connecté, déconnecté et récupéré ; un utilisateur retrouve ses records, son historique et une partie reprise sur deux navigateurs après connexion.
- Chaque mode terminé produit un résultat officiel cohérent, enregistré une seule fois. Le classement distingue correctement catégories, thèmes et longueurs, et ne contient aucun score local non vérifié.
- Les duels fonctionnent de bout en bout avec deux comptes de test, deux clients, délais communs, correction après résolution des deux joueurs, égalité/victoire, reconnexion et fin propre.
- L'administrateur autorisé peut gérer et publier un contenu valide avec traçabilité ; un compte joueur ne peut pas utiliser ces opérations.
- Les translations FR/EN/AR couvrent également les nouveaux écrans, emails lorsque la plateforme le permet, messages de compte, classements, duels et admin. Vérifier RTL, noms longs, clavier et technologies d'assistance.
- Les règles défensives de la section 18 sont intégrées et vérifiées ; les tests d'autorisation, de données et de jeu sont exécutés avec comptes et contenus de test séparés.
- Vérifier au minimum formats de viewport mobile compact, mobile large, tablette portrait/paysage et PC. Tester le vrai téléchargement du onze, la fluidité, le poids des médias, absence de défilement horizontal et une connexion ralentie.
- Exécuter les commandes de lint, typecheck, tests et build production. Corriger les erreurs réellement rencontrées et noter les avertissements non résolus. Ne pas marquer « tests réussis » si non exécutés ou échoués.
- Documenter les limites réellement restantes (données non publiables, intégrations non configurées, quotas, tests non réalisés, dépendance à des comptes ou validation externe). Fournir une liste claire des démarches manuelles indispensables pour le propriétaire.

## 20.3 Bilan

Lorsque tu as terminé, rends un récapitulatif en français : architecture retenue, fonctionnalités livrées, tests exécutés avec résultats, aspects à vérifier avant production, instructions exactes pour lancer le projet et seules étapes qui exigent l'intervention du propriétaire. Priorise la qualité, la maintenabilité, la sécurité défensive et le fonctionnement réel plutôt qu'une démonstration superficielle.

**Commence maintenant par examiner le projet et réaliser l'application complète.**
