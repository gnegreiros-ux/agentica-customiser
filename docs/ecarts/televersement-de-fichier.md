# [gap:missing-component] Composant de téléversement de fichier

> Brouillon de ticket pour Agentica, au format de `governance/rules/prototyping.md` §7.3.
> À approuver par une personne avant toute création.
> Le brouillon de référence est le ticket 2 du [document de parcours](https://claude.ai/artifact/Y8QJZ47XuC2SLshEXqokKQ).
> Cette page décrit seulement le contournement utilisé dans l'application.

**Contexte**
Application Agentica Customiser, étape « Choisir la police ».

**Constat**
Agentica n'a aucun composant pour choisir un fichier. Le champ natif ne peut pas suivre les tokens, et
son bouton suit la langue du navigateur plutôt que celle de la page.

**Cas d'usage**
- Fournir une police WOFF2, TTF ou OTF.
- Importer des couleurs en JSON DTCG ou en variables CSS (étape prévue).
- Joindre un document à un formulaire.

**Solution utilisée ici**
`src/app/font/file-field.ts`, construit seulement avec des tokens sémantiques et de composant.

| Aspect | Contrat |
|---|---|
| Propriétés | `label`, `hint`, `error`, `accept`, `fileName`, `required` |
| Événement | `picked`, avec le fichier choisi |
| Clavier | Champ natif : Tab, puis Entrée ou Espace |
| Lecteur d'écran | Nom : étiquette et bouton. Description : aide, nom du fichier, erreur |
| Erreur | Message en `role="alert"` et `aria-invalid` |
| Tokens | Bouton secondaire pour l'action, champ de texte pour l'étiquette, l'aide et l'erreur |

**Hors de cette version**
Glisser-déposer, plusieurs fichiers et progression : aucun besoin constaté ici.

**Action proposée**
Évaluer un composant `agtc-file-input` après une revue des patrons UX.

**Gouvernance**
- [ ] Requires a TCR (semantic token or component change)
- [ ] Requires an ADR (architecture or contract decision)
- [ ] Accessibility impact
