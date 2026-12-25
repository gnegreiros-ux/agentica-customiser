import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@agentica-ds/components/agtc-link';
import { AREAS, LEVELS } from './changeable';
import { GuideLink } from './guide-link';

@Component({
  selector: 'app-guide-overview',
  imports: [GuideLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './overview-page.html',
  styleUrl: './page.css',
})
export class OverviewPage {
  protected readonly levels = LEVELS.map((level) => ({
    ...level,
    count: AREAS.flatMap((area) => area.items).filter((item) => item.level === level.id).length,
  }));
}
