# AGENTS.md

Application Angular qui guide une organisation dans la personnalisation d'Agentica et exporte un
fichier qu'un agent d'IA applique à une copie locale.

La référence est [Agentica](https://github.com/gnegreiros-ux/agentica-design-system) : lire son
`AGENTS.md`, puis `governance/rules/foundation.md` et `governance/rules/tokens-system.md`.

## Règles

- Utiliser les composants Agentica. Pas d'Angular Material.
- Dans les styles, seulement des tokens sémantiques ou de composant. `npm run audit:styles` le vérifie.
- WCAG 2.2 AA, en thème clair et en thème sombre.
- Composant manquant : le construire seulement avec les tokens d'Agentica, le documenter dans
  `docs/ecarts/`, puis proposer le ticket à une personne. Ne jamais créer le ticket sans son accord.
- Tout ce qui connaît la forme du fichier exporté reste dans `src/app/export/customisation-file.ts`.
- Une personne approuve chaque fusion.

## Commandes

`npm start` · `npm run build` · `npm test` (audit des styles, Playwright et axe)
