# Gap: disclosure

Agentica has no component that shows a title and opens its details in place. No ticket exists yet: the
proposal is written, and a person decides whether to create it.

**Need.** The guide lists 54 parts of Agentica, each with five or six details. Shown at once, they hide the
overview. `agtc-tabs` shows one panel at a time and does not suit a long list.

**Use cases.** Reference lists, frequent questions, advanced settings, details of an error.

`src/app/guide/changes-page.html` uses the native `details` element, styled in `changes-page.css` with
semantic tokens and `agtc-icon` only.

| Aspect | Contract |
|---|---|
| Structure | `details` and `summary`. The title comes first, a short note can follow it |
| States | Closed, open, hover, focus. The chevron turns, and the browser announces the state |
| Keyboard | Tab to a title, Enter or Space to open or close it |
| Several open | Yes: people compare parts |
| Find in page | Chromium browsers open the part that holds the word. Elsewhere, the search field of the page does it |
| Target | Full width, more than the 24 px of WCAG 2.2 AA |

Not tested with a screen reader.
