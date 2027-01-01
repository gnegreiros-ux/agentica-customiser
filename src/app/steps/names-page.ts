import { Component, computed, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import { Combobox, ComboboxOption } from '../color/combobox';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { aliasesOf, cssNameOf, idOf, NAMES_OF, Structure, TOKENS } from '../names/token-names';
import { NO_STRUCTURE } from './customisation';
import { FieldError, focusOn, StepForm, StepLink } from './step-form';

/** The three orders give three different names to the first one, but only two to the second one. */
const EXAMPLES = ['semantic.color.background.page', 'component.button.primary.background-hover'];

const optionOf = (id: string): ComboboxOption => {
  const [level, ...path] = id.split('.');
  return { value: id, label: path.join('.'), description: level, colors: [] };
};

@Component({
  selector: 'app-names-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, Combobox, FieldError, StepLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './names-page.html',
  styleUrls: ['../core/choices.css', './step.css', './names-page.css'],
})
export class NamesPage extends StepForm {
  protected readonly step = 'names';
  protected readonly none = NO_STRUCTURE;
  protected readonly structures = (Object.entries(NAMES_OF) as [Structure, string][]).map(
    ([value, label]) => ({
      value,
      label,
      examples: EXAMPLES.map((id) => aliasesOf(value).get(id)!),
    }),
  );
  protected readonly tokenOptions = TOKENS.map((token) => optionOf(idOf(token)));
  protected readonly selectedToken = computed(() => {
    const id = this.data.handToken();
    return id ? optionOf(id) : { value: '', label: '', description: '', colors: [] };
  });
  protected readonly handNames = computed(() =>
    this.data.handNames().map(({ name, token }) => ({
      name,
      css: `--${this.data.prefix()}-${name}`,
      original: `--${this.data.prefix()}-${cssNameOf(token)}`,
    })),
  );

  protected add(): void {
    if (this.data.addHandName())
      focusOn(this.host.querySelector<HTMLElement>('[formcontrolname="handName"]'));
    else this.focusFirstError();
  }

  protected remove(name: string): void {
    this.data.removeHandName(name);
    // The button that was pressed is gone.
    focusOn(this.host.querySelector<HTMLElement>('[formcontrolname="handName"]'));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    // Enter in this field adds the name. It must not leave the step.
    if (document.activeElement?.getAttribute('formcontrolname') === 'handName') this.add();
    else this.continue();
  }
}
