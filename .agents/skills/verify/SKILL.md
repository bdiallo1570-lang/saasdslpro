---
name: verify
description: >-
  Vérifie qu'une modification de DSL Air Cargo fonctionne vraiment : types, lint, tests, règles métier
  jouées contre l'API, puis parcours réel dans le navigateur, sur une base jetable. À utiliser après
  avoir modifié backend/ ou frontend/, avant un commit ou un déploiement, ou quand on demande de
  vérifier, tester ou valider un changement. Ne pas utiliser pour une simple question sur le code ni
  pour contrôler le site en production.
---

# Vérifier DSL Air Cargo

But : prouver que le changement marche en l'utilisant, pas seulement qu'il compile. Répondre en français.

## Garde-fous

- Travailler uniquement sur l'environnement du script : site `http://localhost:5174`, API
  `http://localhost:4100/api/v1`, base `dsl_verify`. Les ports 5173 et 4000 et la base
  `dsl_air_cargo` sont ceux du propriétaire : ne pas y écrire, ne pas les arrêter.
- Ne jamais lancer `npm run build` dans `backend/` : il applique les migrations à la base de travail.
- Ne pas modifier `.env`. Le script coupe déjà WhatsApp et les e-mails.
- Ne pas affaiblir un test ou une règle pour faire passer la vérification.

## Étapes

Depuis la racine du projet. Le chemin du dossier contient des espaces : toujours le mettre entre guillemets.

### 1. Cerner le changement

`git status --short` et `git diff`. Noter les écrans, routes et rôles touchés, puis relire les règles
concernées dans `GEMINI.md` §3. Le code fait foi pour les tarifs et les exceptions récentes.

### 2. Contrôles statiques

```bash
node .agents/skills/verify/scripts/verify.mjs checks
```

### 3. Environnement isolé et règles métier

```bash
node .agents/skills/verify/scripts/verify.mjs up
node .agents/skills/verify/scripts/verify.mjs smoke
```

`up` applique les vraies migrations sur une base vide : une migration cassée ou oubliée se voit ici.
`smoke` couvre : droits par rôle, poids et prix, numérotation, paiement partiel puis soldé, blocage de
livraison, déblocage admin tracé, PDF. Il ne couvre PAS le maritime, les corridors Europe / États-Unis /
Canada, les devis, la caisse du jour ni les lots.

L'API ne se recharge pas : après une modification du backend, relancer `up` (la base est remise à zéro).
Si `schema.prisma` a changé, le client Prisma doit être à jour (`npx prisma generate` dans `backend/`).

### 4. Tester le changement lui-même

Obligatoire si le comportement change, même quand `smoke` passe.

- **Interface** : ouvrir le site 5174 dans le navigateur, se connecter avec le rôle concerné et faire le
  parcours complet. Attendre la fin des animations avant une capture.
- **API seule** : appeler la route modifiée avec un cas valide, un cas refusé et un rôle non autorisé.
  En-têtes utiles : `X-Corridor` (`GN` par défaut, `EU`, … ou `TOUS`) et `X-Transport` (`AERIEN`, `MARITIME`).

| Rôle | Identifiant | Page d'arrivée | Refus à vérifier |
|---|---|---|---|
| Admin | `admin@dslaircargo.com` | `/vue-globale` | — |
| Agent Chine | `agent.chine@dslaircargo.com` | `/reception` | `/dashboard/financier` |
| Agent Guinée | `agent.guinee@dslaircargo.com` | `/caisse` | `/vue-globale` |
| Caissier | `caissier@dslaircargo.com` | `/caisse` | `/creances` |
| Client | `client@dslaircargo.com` | `/portail-client` | `/colis` |

Mot de passe de démonstration : voir `README.md`. Après 10 échecs de connexion l'API bloque 15 minutes ;
relancer `up` remet le compteur à zéro.

Sur chaque écran touché, contrôler :

- largeur ordinateur **et** téléphone (375 px : les agents travaillent sur smartphone) ;
- montants en GNF entiers et non coupés, aucun texte en anglais ;
- messages d'erreur en français et compréhensibles ;
- console du navigateur et `api.log` sans erreur (chemin affiché par `verify.mjs --help`) ;
- un cas limite : champ vide, double clic sur un bouton de paiement, rechargement de la page.

Selon la zone modifiée :

| Fichiers | Parcours |
|---|---|
| `colis`, `lib/weight` | Réception d'un colis en Agent Chine, prix affiché, étiquette |
| `lots` | Créer un lot, y mettre un colis, le faire passer jusqu'à « En entrepôt » |
| `paiements`, `caisse`, `factures` | Acompte puis solde, reste à payer, reçu PDF, clôture de caisse |
| `corridors`, maritime | Même parcours dans l'espace concerné **et** en Guinée aérien, sans mélange de données |
| `lib/pdf` | Ouvrir le PDF et le regarder, pas seulement vérifier qu'il se télécharge |
| `auth`, `roles`, `middleware` | Les cinq rôles du tableau, accès et refus |
| `landing` | Accueil, simulateur de prix, suivi d'un colis, sans connexion |

### 5. Nettoyer

Toujours, même après un échec :

```bash
node .agents/skills/verify/scripts/verify.mjs down
```

## Compte rendu

Commencer par le verdict : **Validé**, **Échec** ou **Incomplet**. Ensuite :

- ce qui a été testé et le résultat observé, avec les captures utiles ;
- pour chaque problème : étapes pour le reproduire, attendu, obtenu, fichier probable ;
- ce qui n'a pas été vérifié et pourquoi.

Ne jamais écrire « Validé » si une étape a été sautée ou si le changement n'a pas été utilisé pour de vrai.
Signaler un défaut déjà présent avant le changement à part, sans le corriger d'office.
