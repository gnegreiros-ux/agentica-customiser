import { Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import '@agentica-ds/components/agtc-segmented';
import { AppTheme } from '../core/theme';
import { TOPICS } from './topics';

/** Frame of the guide: open at any time, without the preview nor the steps. */
@Component({
  selector: 'app-guide',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './guide.html',
  styleUrls: ['../steps/shell.css', './guide.css'],
})
export class Guide {
  protected readonly theme = inject(AppTheme);
  protected readonly topics = TOPICS.map(({ path, label }) => ({
    label,
    link: path ? `/guide/${path}` : '/guide',
  }));
}
