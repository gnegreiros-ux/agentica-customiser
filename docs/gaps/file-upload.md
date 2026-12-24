# Gap: file upload

Agentica has no component to choose a file. The request is
[agentica-design-system#369](https://github.com/gnegreiros-ux/agentica-design-system/issues/369);
this page only describes what the app uses until then.

`src/app/font/file-field.ts` is built from semantic and component tokens only.

| Aspect | Contract |
|---|---|
| Properties | `label`, `hint`, `error`, `accept`, `fileName`, `required` |
| Event | `picked`, with the chosen file |
| Keyboard | Native input: Tab, then Enter or Space |
| Screen reader | Name: label and button. Description: hint, file name, error |
| Error | Message with `role="alert"`, and `aria-invalid` |

Not included: drop zone, several files at once, size limit, form association.
