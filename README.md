# Agentica Customiser

Angular 21 app that guides an organization through customizing [Agentica](https://agentica.design) and
exports a file an AI agent can apply. The six steps work: Organization,
Typography, Palette, Color roles, Token names, Review and export.

```bash
npm install
npm start      # http://localhost:4200
npm test       # style audit, then Playwright and axe on the production build
```

The tests run in Chromium, Firefox and WebKit, the engine of Safari. For one of them: `npm test -- --project chromium`.
To use an installed Chromium: `CHROMIUM_PATH=/path/to/chromium npm test -- --project chromium`.

## Publication

Each change on `main` goes to <https://customizer.agentica.design> (GitHub Pages) once the tests pass in the three
browsers: job `deploy` of `.github/workflows/ci.yml`. The site is public. The domain is set in Settings > Pages and in a
DNS record, `CNAME customizer gnegreiros-ux.github.io`. `npm run pages` writes one HTML file per address,
since GitHub Pages does not send unknown addresses to `index.html`.

## Structure

| Folder | Role |
|---|---|
| `src/app/welcome` | First page: what the app does, shown on two made-up organizations |
| `src/app/steps` | Pages, stepper, and `customisation.ts`: every choice, its errors and the draft |
| `src/app/font` | Typeface choice: Google Fonts or files |
| `src/app/scale` | Type scale: ten sizes from a base size and a ratio |
| `src/app/color` | Color families, import of a color file, shades chosen by contrast, combobox |
| `src/app/names` | Second names of the tokens. The rules are in `customisation/naming.mjs` |
| `src/app/preview` | Specimen and components, in an iframe |
| `src/app/export` | Exported file |
| `src/app/guide` | Guide on what the steps leave out: ADRs, rules, agents, license, and the 54 parts one can change |
| `customisation` | Schema of the exported file, and the script that applies it to a copy of Agentica |
| `src/app/core` | Form directives copied from Agentica's `framework-examples/angular-app`, logo and checksum of local files |
| `docs/gaps` | What Agentica lacks |

## Good to know

- **The preview is an iframe.** Semantic tokens are resolved at the root of the document, so changing a
  primitive on a section has no effect. The iframe has its own root.
- **The preview has a board.** The first page and the review show the whole system at once (`view` `board`). The steps
  show what they change. `src/app/steps/outcome.ts` sums up each step in a few words, for the stepper and the first page.
- **The fonts of the made-up organizations are local.** Lexend and Bitter (SIL OFL 1.1) come from Fontsource, and are
  only loaded when someone picks the example. Google is not contacted.
- **The export is one Markdown file.** `agentica-custom.md` holds the instructions, the choices and the script
  (`customisation/apply.txt`, generated: run `npm run bundle` after a change in `customisation/`). The tests validate the choices with `customisation/agentica-custom.schema.json`, generated from the installed
  `@agentica-ds/tokens`. A variable font is listed with a weight range, `400 800`.
- **Fonts and logo are not in the export.** A browser never tells where a chosen file is, so the export gives its
  name, size and checksum, and the script looks for it on the computer (`customisation/find-files.mjs`).
- **Type scale.** Sizes above the base are rounded to 2 px. The two smaller ones keep Agentica's proportions.
  Agentica's own scale (16 px, 1.2) was adjusted by hand, so it is kept as is.
- **Colors.** `src/app/color/*.json` is generated: run `npm run colors` after updating the tokens, Radix, Tailwind
  or Material packages. A Radix family keeps Agentica's steps. In any other family, each color takes the shade whose
  lightness is the closest to Agentica's, then moves until the pairs of `customisation/contrast-pairs.json` pass.
- **Token names.** `src/app/names/tokens.json` is generated: run `npm run names` after updating the tokens or the
  components. Second names need a prefix other than `agtc`.
- **Privacy.** Nothing is sent to a server of ours. Choices are saved in the browser's local storage, with
  the logo but without font files, which must be picked again after a reload. Google is contacted when someone loads a Google font
  by name, and again when a draft with that font is reopened.
- **Google Fonts errors.** An unknown font gets an answer without CORS headers, exactly like a network
  failure. The app then checks a known font to tell the two apart. The browser console shows a harmless CORS
  error.
- **Adding a step.** Set `available` in `src/app/steps/steps.ts`, add the page in `src/app/app.ts`, its checks in
  `validate` and its entry in `changes`. The review and the exported decisions follow.

- **The guide is written by hand** from Agentica's files at commit `1690dad`. `src/app/guide/changeable.ts` holds the
  54 parts; `tried` marks what was done on a copy. Read it again when Agentica changes its rules.
- **Links stay in the app.** A reload loses the font files picked in Typography: use `agtc-link[to]` or `[step]`.

## Limits

- Contrast is checked between semantic colors. A component color pointed at another role is not checked.
- Material Design is the 2014 palette, not the tonal palettes of Material 3.
- In an imported file, only colors with a numbered shade are read, and transparent ones are left out.
- Line heights and weights cannot be customized yet, although the exported file allows it.
- The monospace typeface (`primitive.fontFamily.mono`) cannot be customized yet.
- A variable font is recognized, but its real weight range is not read.
- Agentica uses weights 400, 500, 700 and 800. With static files only 400 and 700 can be supplied: the
  browser shows 500 as 400, and 800 as 700.
