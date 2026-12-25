# Gap: color swatch

Agentica has no component that shows a color as data. The request is
[agentica-design-system#371](https://github.com/gnegreiros-ux/agentica-design-system/issues/371);
this page only describes what the app uses until then.

`src/app/color/ramp.ts` shows the shades of a family side by side. It is decorative: the name of the family is always
written next to it. Raw color values are allowed there and in the preview only, because they are the data chosen by the
organization, never a style of the app.

Differs from the request: a whole scale instead of one swatch, and the outline uses `color.border.strong`, since
`color.border.swatch` is almost invisible in dark mode.
