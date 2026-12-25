import {
  afterRenderEffect,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Ramp } from './ramp';

export interface ComboboxOption {
  readonly value: string;
  readonly label: string;
  readonly description: string;
  readonly colors: readonly string[];
}

/** Beyond this number, the person is asked to type more. */
const MAX_SHOWN = 50;

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

let nextId = 0;

// Agentica has no combobox. This one is built only from its tokens; the need, the use cases and
// the contract are in docs/gaps/combobox.md.
@Component({
  selector: 'app-combobox',
  imports: [Ramp],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './combobox.html',
  styleUrl: './combobox.css',
  host: { '(focusout)': 'leave($event)' },
})
export class Combobox {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly options = input.required<readonly ComboboxOption[]>();
  /** Shown in the field. It may be missing from the options, when the list changed since. */
  readonly selected = input.required<ComboboxOption>();
  readonly picked = output<string>();

  protected readonly id = `combobox-${++nextId}`;
  protected readonly open = signal(false);
  /** null while the person has not typed: the list then shows every option. */
  protected readonly typed = signal<string | null>(null);
  protected readonly text = computed(() => this.typed() ?? this.selected().label);
  private readonly found = computed(() => {
    const words = plain(this.typed() ?? '')
      .split(/\s+/)
      .filter(Boolean);
    return this.options().filter(({ label, description }) => {
      const text = plain(`${label} ${description}`);
      return words.every((word) => text.includes(word));
    });
  });
  protected readonly matches = computed(() => this.found().slice(0, MAX_SHOWN));
  protected readonly hidden = computed(() => this.found().length - this.matches().length);
  /** First result while typing, the current choice otherwise. Follows options that arrive later. */
  protected readonly active = linkedSignal(() => {
    if (!this.open()) return -1;
    if (this.typed()) return this.matches().length ? 0 : -1;
    return this.matches().findIndex(({ value }) => value === this.selected().value);
  });
  protected readonly count = computed(() => {
    if (!this.open()) return '';
    const { length } = this.found();
    return length ? `${length} ${length === 1 ? 'result' : 'results'}` : 'No results';
  });

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // Not a [value] binding: after "400" is typed then picked, the binding sees no change to write.
    afterRenderEffect(() => {
      const text = this.text();
      this.open();
      const { nativeElement } = this.field();
      if (nativeElement.value !== text) nativeElement.value = text;
    });
    // The list can open below the edge of the screen.
    afterRenderEffect(() => {
      if (this.open()) this.find('list')?.scrollIntoView({ block: 'nearest' });
    });
    afterRenderEffect(() => {
      if (this.open() && this.active() >= 0)
        this.find(`${this.active()}`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  private find(suffix: string): Element | null {
    return this.host.nativeElement.querySelector(`#${this.id}-${suffix}`);
  }

  protected show(): void {
    if (this.open()) return;
    this.open.set(true);
  }

  protected toggle(): void {
    if (this.open()) this.close();
    else this.show();
    this.field().nativeElement.focus();
  }

  protected type(value: string): void {
    this.typed.set(value);
    this.open.set(true);
  }

  protected press(event: KeyboardEvent): void {
    const last = this.matches().length - 1;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!this.open()) {
          this.show();
          return;
        }
        const next = this.active() + (event.key === 'ArrowDown' ? 1 : -1);
        this.active.set(next > last ? 0 : next < 0 ? last : next);
        return;
      }
      case 'Enter':
        // In a closed list, Enter submits the form as in any text field.
        if (!this.open()) return;
        event.preventDefault();
        if (this.matches()[this.active()]) this.pick(this.matches()[this.active()]);
        return;
      case 'Escape':
        if (!this.open()) return;
        event.preventDefault();
        this.close();
    }
  }

  protected pick({ value }: ComboboxOption): void {
    this.close();
    if (value !== this.selected().value) this.picked.emit(value);
  }

  protected leave({ relatedTarget }: FocusEvent): void {
    if (!this.host.nativeElement.contains(relatedTarget as Node | null)) this.close();
  }

  /** A text that was not picked in the list is dropped: only an option is a valid value. */
  private close(): void {
    this.open.set(false);
    this.typed.set(null);
  }
}
