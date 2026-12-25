import { Component, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@agentica-ds/components/agtc-code-block';

/** A request to paste in the AI tool of the person. */
@Component({
  selector: 'app-ask-agent',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <section>
      <h2>Ask your agent</h2>
      <p>Open your copy in your AI tool and paste this request. Replace what is in brackets.</p>
      <agtc-code-block copy-label="Copy request"
        ><code>{{ request() }}</code></agtc-code-block
      >
    </section>
  `,
  styleUrl: './page.css',
})
export class AskAgent {
  readonly request = input.required<string>();
}
