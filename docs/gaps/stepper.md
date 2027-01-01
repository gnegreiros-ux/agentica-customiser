# Gap: stepper

Agentica has no component for an ordered process. The request is
[agentica-design-system#368](https://github.com/gnegreiros-ux/agentica-design-system/issues/368);
this page only describes what the app uses until then.

`src/app/steps/stepper.ts` is built from semantic tokens and `agtc-icon` only.

| Aspect | Contract |
|---|---|
| Structure | A named `nav` with an ordered list. The current step has `aria-current="step"` |
| States | Current, complete, needs a correction, not started, not available yet. Always in text, never by color alone |
| Keyboard | Tab between the steps that can be opened, Enter to open one |
| Result | Under the label of each step that was opened, what it gives: the name, the typeface, eight colors, the contrast, the prefix, the number of decisions |
| Target | The whole segment |
| Under 960 px | Numbers only, with "Step 2 of 6: Typography" above them. The label and the result stay available to screen readers |

Differs from the request: on narrow screens the ticket plans a vertical list. It would push the form too far
down here, because the preview already takes part of the screen.
