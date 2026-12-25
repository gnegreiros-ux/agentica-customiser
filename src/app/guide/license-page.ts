import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-link';
import { AskAgent } from './ask-agent';
import { GuideLink } from './guide-link';

@Component({
  selector: 'app-guide-license',
  imports: [AskAgent, GuideLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './license-page.html',
  styleUrl: './page.css',
})
export class LicensePage {
  protected readonly request = `Check whether this copy is ready to be shared outside our organization.
We share: [source code, with or without the Git history; packages; site]. With: [whom].
Report only, change nothing.

1. List where Agentica's name, logo, favicon, social image and illustrations are still used, grouped by folder. Separate what must go from what must stay, such as the license notices, the ADRs and the changelogs. Report technical names, such as tags and token keys, apart.
2. Check that LICENSE and NOTICE are there, that NOTICE lists the fonts, icons and color libraries our sources really use, and that our changes are stated.
3. Check that each font file has its license next to it. If there is none, say where the fonts are loaded from.
4. List the package names, publishing settings, web addresses, including CNAME, that still belong to Agentica, and every workflow that publishes or commits by itself.
5. List contacts, analytics ids, Figma links, the privacy page and third-party logos that are not ours.
6. Say whether the built site matches the current sources.

For each point, say what is missing and who should decide. If you do not know who, ask me once, at the end.`;
}
