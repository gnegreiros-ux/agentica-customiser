# customisation

The file the app exports, and the script that applies it to a **copy** of Agentica. This project never
modifies Agentica itself.

| File | Role |
|---|---|
| `agentica-custom.schema.json` | What the exported file may contain. **Generated**, never edited by hand |
| `agentica-version.json` | Tokens the schema was generated from. Generated too, read by the app |
| `build-schema.mjs` | Generates both from the installed `@agentica-ds/tokens` |
| `apply.mjs` | Checks a file and applies it to a copy |
| `contrast-pairs.json` | Color pairs checked in light and dark |
| `examples/kelp.json` | A complete example, for a fictional brand |

## Apply a file

```bash
git clone https://github.com/gnegreiros-ux/agentica-design-system my-copy
npm run apply -- my-brand.json my-copy --check   # checks only, writes nothing
npm run apply -- my-brand.json my-copy
cd my-copy && npm install && npm run tokens && node site/build.js
```

An invalid file changes nothing. Then the agent reads `customisation-report.json` in the copy: it lists
what the script does not settle, such as the ADRs to write, the descriptions that still name the former
color, and the name and logo to replace.

## Design decisions

- **A script applies, the agent judges.** The result is the same every time and can be checked first.
- **Names: a prefix, plus optional aliases.** Components keep reading the original names, so overriding
  an alias changes nothing. Renaming everything was tried on a copy: the build passed, but the site kept
  about 1,000 former names.
- **Low contrast does not block.** It is reported and the person decides. The accessibility checks of the
  copy then fail on those pairs.
- **No reason, no ADR.** When a choice has no reason, the agent asks for it.

## After updating @agentica-ds/tokens

Run `npm run schema`, copy the new `tokensHash` into the example, and change the Agentica commit in
`.github/workflows/ci.yml`. Files exported for the former tokens are refused.

## Limits

- Custom element tags (`<agtc-button>`) keep their name.
- Own font files are copied and declared in `fonts/fonts.css`, but the agent still has to load them.
- In a copy with other palettes, Agentica's two exact-Radix tests fail until the agent replaces that rule.
