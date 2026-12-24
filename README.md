# Agentica Customiser

Application Angular 21 qui guide la personnalisation d'[Agentica](https://agentica.design) et exporte
un fichier lisible par un agent d'IA. Première tranche : la police.

```bash
npm install
npm start      # http://localhost:4200
npm test       # audit des styles, puis Playwright et axe sur la version de production
```

Pour utiliser un Chromium déjà installé : `CHROMIUM_PATH=/chemin/vers/chromium npm test`.

## Organisation

| Dossier | Rôle |
|---|---|
| `src/app/font` | Choix de la police : Google Fonts ou fichiers |
| `src/app/preview` | Aperçu dans une iframe |
| `src/app/export` | Fichier exporté |
| `src/app/core` | Directives de formulaire copiées de `framework-examples/angular-app` |
| `docs/ecarts` | Manques constatés dans Agentica |

## Choix à connaître

- **Aperçu dans une iframe.** Les tokens sémantiques sont résolus à la racine du document. Changer une
  primitive sur une section n'a donc aucun effet. L'iframe a sa propre racine.
- **Format proposé, pas encore approuvé.** L'export est `agentica-custom.json`, ou `agentica-custom.zip` avec les
  polices fournies. Les tests le valident avec `tests/agentica-custom.schema.json`, généré pour une version
  précise d'Agentica. Une police variable y est citée avec une plage de graisses, « 400 800 ».
- **Confidentialité.** Les fichiers de police restent dans le navigateur. Google Fonts n'est contacté
  qu'après le choix d'une police Google.
- **Erreurs de Google Fonts.** Une police inconnue reçoit une réponse sans en-têtes CORS, comme une panne
  de réseau. L'application vérifie donc une police connue pour distinguer les deux cas. La console du
  navigateur affiche alors une erreur CORS, sans conséquence.

## Limites

- La police à chasse fixe (`primitive.fontFamily.mono`) n'est pas encore personnalisable.
- Un fichier variable est reconnu, mais ses graisses réelles ne sont pas lues.
- Agentica emploie les graisses 400, 500, 700 et 800. Avec des fichiers non variables, seules 400 et 700 se
  fournissent : le navigateur affiche alors 500 en 400, et 800 en 700.
