# Gap: choice card

Agentica has no option that shows what it gives. No ticket exists yet: the proposal is written (N24), and a
person decides whether to create it.

**Need.** Choosing a color library, a type scale or a naming order from a bare label asks people to picture the
result. The option itself can show it.

**Use cases.** Two to six options that differ by their look or need a sentence: a source of colors, a contrast
between sizes, a plan, a layout.

`src/app/core/choices.css` styles `agtc-radio` inside `agtc-radio-group`. The behavior is Agentica's: only the frame
and the content are added.

| Aspect | Contract |
|---|---|
| Structure | `agtc-radio-group` with the class `choices`, and in each `agtc-radio` a `title`, an optional `about` and an optional picture hidden from screen readers |
| States | Default, hover, focus, selected. Selected shows in the radio, not by the frame alone |
| Keyboard | That of `agtc-radio-group`: one Tab stop, arrows to choose |
| Name | The title, then the sentence |
| Target | The whole card |

Not tested with a screen reader.
