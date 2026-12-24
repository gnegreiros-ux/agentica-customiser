import { Component, ElementRef, input, output, viewChild } from '@angular/core';

// Agentica has no file upload component. This one is built only from its tokens; the need,
// the use cases and the contract are in docs/ecarts/televersement-de-fichier.md.
let nextId = 0;

@Component({
  selector: 'app-file-field',
  template: `
    <span class="label" [id]="id + '-label'">
      {{ label() }}
      @if (required()) {
        <span class="required" aria-hidden="true">*</span>
      }
    </span>
    <span class="hint" [id]="id + '-hint'">{{ hint() }}</span>
    <div class="control">
      <input
        #native
        type="file"
        class="visually-hidden"
        [id]="id"
        [accept]="accept()"
        [attr.aria-required]="required()"
        [attr.aria-invalid]="!!error()"
        [attr.aria-labelledby]="id + '-label ' + id + '-button'"
        [attr.aria-describedby]="id + '-hint ' + id + '-name' + (error() ? ' ' + id + '-error' : '')"
        (click)="native.value = ''"
        (change)="pick(native)"
      />
      <label class="button" [for]="id" [id]="id + '-button'">Choisir un fichier</label>
      <span class="name" [id]="id + '-name'">{{ fileName() || 'Aucun fichier choisi' }}</span>
    </div>
    <span role="alert"><span class="error" [id]="id + '-error'">{{ error() }}</span></span>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--agtc-semantic-space-control-gap); }
    .label { font-size: var(--agtc-semantic-typography-label-size); font-weight: var(--agtc-semantic-typography-label-weight); line-height: var(--agtc-semantic-typography-label-line-height); }
    .required, .error { color: var(--agtc-semantic-color-feedback-danger); }
    .hint, .error { font-size: var(--agtc-semantic-typography-detail-size); line-height: var(--agtc-semantic-typography-detail-line-height); }
    .hint, .name { color: var(--agtc-semantic-color-text-secondary); }
    .name { overflow-wrap: anywhere; }
    .control { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: var(--agtc-semantic-space-control-gap); }
    .button {
      padding: var(--agtc-component-button-primary-padding-y) var(--agtc-component-button-primary-padding-x);
      border: 1.5px solid var(--agtc-component-button-secondary-border);
      border-radius: var(--agtc-component-button-primary-radius);
      background: var(--agtc-component-button-secondary-background);
      color: var(--agtc-component-button-secondary-text);
      font-size: var(--agtc-component-button-font-size);
      font-weight: var(--agtc-component-button-font-weight);
      line-height: var(--agtc-semantic-typography-label-bold-line-height);
      cursor: pointer;
    }
    .button:hover { background: var(--agtc-component-button-secondary-background-hover); }
    input[aria-invalid='true'] + .button { border-color: var(--agtc-component-input-default-border-error); }
    input:focus-visible + .button { outline: 2.5px solid var(--agtc-semantic-color-border-focus); outline-offset: 2px; }
  `,
})
export class FileField {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly accept = input('');
  readonly fileName = input('');
  readonly required = input(false);
  readonly picked = output<File>();

  protected readonly id = `file-field-${++nextId}`;
  private readonly native = viewChild.required<ElementRef<HTMLInputElement>>('native');

  focus(): void {
    this.native().nativeElement.focus();
  }

  protected pick(native: HTMLInputElement): void {
    const file = native.files?.[0];
    if (file) this.picked.emit(file);
  }
}
