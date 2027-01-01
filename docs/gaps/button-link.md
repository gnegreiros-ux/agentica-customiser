# Gap: a link that looks like a button

`agtc-button` always renders a `button`: it has no `href`. No ticket exists yet: the proposal is written (N25), and a
person decides whether to create it.

**Need.** "Start customizing" changes the address, so it must be a link: open in a new tab, copied address, announced
as a link. It is also the main action of the page, so it must look like one.

`.button-link` in `src/styles.css` uses the tokens of `button.primary` on a native `a`. Only the primary variant exists.
