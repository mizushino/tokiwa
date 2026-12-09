import { Database, Zap } from 'lucide';
import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { track } from 'lit-async';

import { cardHeading, PageElement, pageCard, pageContainer, pageHero, pageResultBox } from '@app/page';
import { SampleDocument } from '@models/sample';

import pageMetadata from './page.json';

import '@components/ui/button/ui-button';
import '@components/ui/icon/ui-icon';
import '@components/ui/input/ui-input';

@customElement('default-firestore')
export class DefaultFirestore extends PageElement {
  protected pageMetadata = pageMetadata;

  @state()
  private loadResult = '';

  @state()
  private nameInput = '';

  protected readonly sampleDocument = new SampleDocument({ id: 'sample' });

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sampleDocument.unwatch();
  }

  protected override renderContents(): TemplateResult {
    return pageContainer(html`
      ${pageHero({
        title: this.trans('hero_title'),
        description: this.trans('hero_desc'),
        accent: 'warning',
      })}
      ${pageCard(html`
        ${cardHeading({
          title: this.trans('operations_title'),
          description: this.trans('operations_desc'),
          accent: 'warning',
          icon: html`<ui-icon class="size-5" .icon=${Database}></ui-icon>`,
        })}
        <div class="space-y-4">
          <ui-input
            inputId="name-input"
            label=${this.trans('name')}
            placeholder=${this.trans('name_placeholder')}
            .value=${this.nameInput}
            @input=${(event: CustomEvent<{ value: string }>) => {
              this.nameInput = event.detail.value;
            }}
          ></ui-input>

          <div class="flex gap-2">
            <ui-button variant="primary" @click=${this.save}>${this.trans('save')}</ui-button>
            <ui-button variant="secondary" @click=${this.load}>${this.trans('load')}</ui-button>
          </div>

          ${
            this.loadResult
              ? pageResultBox(html`
                  <span class="text-sm text-gray-600 dark:text-gray-300"
                    >${this.trans('load_result')}: ${this.loadResult}</span
                  >
                `)
              : ''
          }
        </div>
      `)}
      ${pageCard(html`
        ${cardHeading({
          title: this.trans('snapshot_title'),
          description: this.trans('snapshot_desc'),
          accent: 'success',
          icon: html`<ui-icon class="size-5" .icon=${Zap}></ui-icon>`,
        })}
        ${pageResultBox(html`
          <span class="font-medium text-success-600 dark:text-success-400">
            ${track(this.sampleDocument.snapshot, (sample) => (sample?.exists ? sample.data.name : this.trans('no_data')))}
          </span>
        `)}
      `)}
    `);
  }

  private load = async (): Promise<void> => {
    this.loadResult = this.trans('loading');
    await this.sampleDocument.get();
    this.loadResult = this.sampleDocument.data.name;
  };

  private save = async (): Promise<void> => {
    const updatedDocument = new SampleDocument(
      { id: 'sample' },
      {
        ...(this.sampleDocument.exists ? this.sampleDocument.data : SampleDocument.defaultData),
        name: this.nameInput,
      }
    );
    await updatedDocument.save();
    await this.sampleDocument.get();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'default-firestore': DefaultFirestore;
  }
}
