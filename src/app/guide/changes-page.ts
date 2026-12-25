import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import '@agentica-ds/components/agtc-segmented';
import { FormsModule } from '@angular/forms';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { detailOf } from '../core/detail';
import { AREAS, Changeable, Level, LEVELS } from './changeable';

const ICONS: Record<Level, string> = {
  free: 'check',
  adr: 'file-text',
  avoid: 'triangle-alert',
  fixed: 'lock',
};
const plain = (text: string) => text.toLowerCase().replaceAll('’', "'");
const textOf = (item: Changeable) =>
  plain(
    [
      item.name,
      item.how,
      item.watch,
      item.tried,
      item.step,
      ...item.files,
      ...(item.adrs ?? []),
    ].join(' '),
  );

@Component({
  selector: 'app-guide-changes',
  imports: [FormsModule, AGENTICA_FORMS],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './changes-page.html',
  styleUrls: ['./page.css', './changes-page.css'],
})
export class ChangesPage {
  protected readonly icons = ICONS;
  protected readonly labels = Object.fromEntries(
    LEVELS.map(({ id, label }) => [id, label]),
  ) as Record<Level, string>;
  protected readonly filters = [
    { value: 'all', label: 'All' },
    ...LEVELS.map(({ id, label }) => ({ value: id, label })),
  ];
  protected readonly level = signal<Level | 'all'>('all');
  protected readonly search = signal('');

  protected readonly meaning = computed(
    () =>
      LEVELS.find(({ id }) => id === this.level())?.meaning ??
      'Open a part to see how to change it.',
  );
  protected readonly areas = computed(() => {
    const words = plain(this.search()).split(/\s+/).filter(Boolean);
    return AREAS.map(({ name, items }) => ({
      name,
      items: items.filter((item) => {
        if (this.level() !== 'all' && item.level !== this.level()) return false;
        const text = textOf(item);
        return words.every((word) => text.includes(word));
      }),
    })).filter(({ items }) => items.length);
  });
  protected readonly count = computed(() => {
    const total = this.areas().reduce((sum, { items }) => sum + items.length, 0);
    return total === 1 ? '1 part' : `${total} parts`;
  });

  protected pick(event: Event): void {
    this.level.set(detailOf<{ value: Level | 'all' }>(event).value);
  }

  protected reset(): void {
    this.level.set('all');
    this.search.set('');
  }
}
