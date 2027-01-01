import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Header } from '../core/header';
import { Customisation } from '../steps/customisation';
import { stepAt } from '../steps/steps';
import { TOPICS } from './topics';

/** Frame of the guide: open at any time, without the preview nor the steps. */
@Component({
  selector: 'app-guide',
  imports: [Header, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './guide.html',
  styleUrl: './guide.css',
})
export class Guide {
  private readonly data = inject(Customisation);
  protected readonly currentStep = computed(() => stepAt(this.data.reached()).id);
  protected readonly topics = TOPICS.map(({ path, label }) => ({
    label,
    link: path ? `/guide/${path}` : '/guide',
  }));
}
