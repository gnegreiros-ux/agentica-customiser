import { Component, CUSTOM_ELEMENTS_SCHEMA, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import '@agentica-ds/components/agtc-segmented';
import { AppTheme } from './theme';

/** Top of every page: the name of the app, one link and the theme. */
@Component({
  selector: 'app-header',
  imports: [RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <header>
      <a class="brand" routerLink="/">
        <img
          [src]="theme.value() === 'dark' ? 'assets/logo-color-white.svg' : 'assets/logo-color.svg'"
          alt=""
          height="28"
          width="28"
        />
        Customize Agentica
      </a>
      <div class="tools">
        <a class="header-link" [routerLink]="to()">{{ label() }}</a>
        <agtc-segmented
          label="Theme"
          [options]="theme.options"
          [value]="theme.value()"
          (change)="theme.pick($event)"
        ></agtc-segmented>
      </div>
    </header>
  `,
  styleUrl: './header.css',
})
export class Header {
  readonly to = input('/guide');
  readonly label = input('Guide');
  protected readonly theme = inject(AppTheme);
}
