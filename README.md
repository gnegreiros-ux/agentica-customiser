# Agentica Customiser

Angular 21 app that guides an organization through customizing [Agentica](https://agentica.design) and
exports a file an AI agent can apply. So far: the typeface and the type scale.

```bash
npm install
npm start      # http://localhost:4200
npm test       # style audit, then Playwright and axe on the production build
```

To use an installed Chromium: `CHROMIUM_PATH=/path/to/chromium npm test`.

## Structure

| Folder | Role |
|---|---|
| `src/app/font` | Typeface choice: Google Fonts or files |
| `src/app/scale` | Type scale: ten sizes from a base size and a ratio |
| `src/app/preview` | Specimen and components, in an iframe |
| `src/app/export` | Exported file |
| `customisation` | Schema of the exported file, and the script that applies it to a copy of Agentica |
| `src/app/core` | Form directives copied from Agentica's `framework-examples/angular-app` |
| `docs/gaps` | What Agentica lacks |

## Good to know

- **The preview is an iframe.** Semantic tokens are resolved at the root of the document, so changing a
  primitive on a section has no effect. The iframe has its own root.
- **The format is a proposal, not approved yet.** The export is `agentica-custom.json`, or
  `agentica-custom.zip` with supplied fonts. The tests validate it with
  `customisation/agentica-custom.schema.json`, generated from the installed `@agentica-ds/tokens`. A variable font is listed with a weight range, `400 800`.
- **Type scale.** Sizes above the base are rounded to 2 px. The two smaller ones keep Agentica's proportions.
  Agentica's own scale (16 px, 1.2) was adjusted by hand, so it is kept as is.
- **Privacy.** Font files stay in the browser. Google is contacted only when someone loads
  a Google font by name.
- **Google Fonts errors.** An unknown font gets an answer without CORS headers, exactly like a network
  failure. The app then checks a known font to tell the two apart. The browser console shows a harmless CORS
  error.

## Limits

- Line heights and weights cannot be customized yet, although the exported file allows it.
- The monospace typeface (`primitive.fontFamily.mono`) cannot be customized yet.
- A variable font is recognized, but its real weight range is not read.
- Agentica uses weights 400, 500, 700 and 800. With static files only 400 and 700 can be supplied: the
  browser shows 500 as 400, and 800 as 700.
