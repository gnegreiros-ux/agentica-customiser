# Gap: combobox

Agentica has no list with a search field. The request is
[agentica-design-system#370](https://github.com/gnegreiros-ux/agentica-design-system/issues/370);
this page only describes what the app uses until then.

`src/app/color/combobox.ts` is built from semantic and input tokens, and `agtc-icon`.

| Aspect | Contract |
|---|---|
| Structure | ARIA combobox with a listbox and `aria-activedescendant`. Focus stays in the field |
| Filter | Every word typed must be in the name or the description. Case and accents are ignored |
| Value | Only an option of the list. A text that was not picked is dropped when leaving the field |
| Keyboard | Up and Down to move, Enter to choose, Escape to close without changing |
| Announced | The number of results |
| Long lists | 50 results at most, then a line asks to type more |
| Error | A message tied to the field, announced |
| Chosen option | A check icon and bold text, never color alone |

Differs from the request: no disabled options and no native form value, because the app has no use
for them. An option can show a color scale.
