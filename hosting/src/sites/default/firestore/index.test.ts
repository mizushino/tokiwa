import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { clearPreferredLanguageCache } from '@app/i18n';

import './index';
import type { DefaultFirestore } from './index';

interface SnapshotState {
  exists: boolean;
  data: { name: string };
}

interface MockSampleInstance {
  push: (state: SnapshotState) => void;
  unwatch: ReturnType<typeof vi.fn>;
}

const sampleMocks = vi.hoisted(() => {
  class MockSampleDocument {
    public exists = false;
    public data = { name: '' };
    public readonly unwatch = vi.fn((): void => {
      this.finish();
    });

    private readonly queue: (SnapshotState | undefined)[] = [];
    private readonly waiters: ((value: SnapshotState | undefined) => void)[] = [];
    private closed = false;
    private generator?: AsyncGenerator<SnapshotState>;

    public push(state: SnapshotState): void {
      if (this.closed) {
        return;
      }
      const waiter = this.waiters.shift();
      if (waiter) {
        waiter(state);
      } else {
        this.queue.push(state);
      }
    }

    private finish(): void {
      if (this.closed) {
        return;
      }
      this.closed = true;
      while (this.waiters.length > 0) {
        this.waiters.shift()?.(undefined);
      }
    }

    private nextValue(): Promise<SnapshotState | undefined> {
      if (this.queue.length > 0) {
        return Promise.resolve(this.queue.shift());
      }
      if (this.closed) {
        return Promise.resolve(undefined);
      }
      return new Promise<SnapshotState | undefined>((resolve) => {
        this.waiters.push(resolve);
      });
    }

    private async *createSnapshotGenerator(): AsyncGenerator<SnapshotState> {
      while (true) {
        const value = await this.nextValue();
        if (value === undefined) {
          return;
        }
        this.exists = value.exists;
        this.data = value.data;
        yield value;
      }
    }

    public get snapshot(): AsyncGenerator<SnapshotState> {
      if (!this.generator) {
        this.generator = this.createSnapshotGenerator();
      }
      return this.generator;
    }
  }

  return {
    MockSampleDocument,
  };
});

vi.mock('@models/sample', () => ({
  SampleDocument: sampleMocks.MockSampleDocument,
}));

describe('DefaultFirestore', () => {
  let element: DefaultFirestore;

  beforeEach(async () => {
    await clearPreferredLanguageCache();
    element = document.createElement('default-firestore') as DefaultFirestore;
    document.body.appendChild(element);
    await element.updateComplete;
  });

  afterEach(async () => {
    element.remove();
    await clearPreferredLanguageCache();
  });

  const getSampleDocument = (): MockSampleInstance =>
    (element as unknown as { sampleDocument: MockSampleInstance }).sampleDocument;

  const snapshotText = (): string =>
    element.shadowRoot?.querySelector('span.font-medium.text-success-600')?.textContent?.trim() ?? '';

  it('renders no_data when snapshot yields a non-existent document, then renders name when it exists', async () => {
    const sample = getSampleDocument();

    sample.push({ exists: false, data: { name: '' } });
    await vi.waitFor(() => {
      expect(snapshotText()).toBe('No data');
    });

    sample.push({ exists: true, data: { name: 'Alice' } });
    await vi.waitFor(() => {
      expect(snapshotText()).toBe('Alice');
    });
  });

  it('calls unwatch on sampleDocument when disconnected from the DOM', () => {
    const sample = getSampleDocument();

    expect(sample.unwatch).not.toHaveBeenCalled();

    element.remove();

    expect(sample.unwatch).toHaveBeenCalledTimes(1);
  });
});
