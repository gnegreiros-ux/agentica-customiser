import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-link';
import { AskAgent } from './ask-agent';

@Component({
  selector: 'app-guide-license',
  imports: [AskAgent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './license-page.html',
  styleUrl: './page.css',
})
export class LicensePage {
  protected readonly request = `Check whether this copy is ready to be shared outside our organization.
Report only, change nothing.

1. List where Agentica's name, logo, favicon, social image and illustrations are still used.
2. Check that LICENSE and NOTICE are there, that NOTICE lists the fonts, icons and color libraries we really use, and that our changes are stated.
3. Check that each font file has its license next to it.
4. List the package names, publishing settings and web addresses that still belong to Agentica, including CNAME.

For each point, say what is missing and who should decide.`;
}
