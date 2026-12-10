import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LucideRefreshCw } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import {
  decodeCompletion,
  decodeRelease,
  ExecutionPreview,
  inputPin,
  ownerIssue,
  ownerRequest,
} from './execution-preview-api';
import type { RecordedRun, ReleasedRun } from './execution-preview-api';
import { MasterDataGlossary } from './master-data-glossary';
import { Preferences } from './preferences';
import {
  productionRunPath,
  productionRunRead,
  savedRunRef,
} from './production-run-ref';
import { recordLinkScope, recordScopeStatus } from './record-links';
import { Feedback, PageHeading } from './ui';

type ReadFailure = ReturnType<typeof ownerIssue>;
type RunEvidence<T> =
  { value: T; failure?: never } | { value?: never; failure: ReadFailure };
type Review = {
  release: RunEvidence<ReleasedRun>;
  completion?: RunEvidence<RecordedRun>;
};

async function readEvidence<T>(
  read: () => Promise<T>,
): Promise<RunEvidence<T>> {
  try {
    return { value: await read() };
  } catch (error) {
    return { failure: ownerIssue(error) };
  }
}

@Component({
  imports: [Feedback, LucideRefreshCw, PageHeading],
  templateUrl: './production-run-detail.html',
  styles: `
    section {
      overflow-wrap: anywhere;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--space-2);
    }
  `,
})
export class ProductionRunDetail {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly text = inject(ExecutionPreview).texts;
  protected readonly t = inject(Preferences).t;
  protected readonly pin = inputPin;
  private readonly configured = signal(false);
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() => {
    const query = this.query();
    const scope = query.keys.length === 2 ? recordLinkScope(query) : null;
    return scope === 'invalid' ? null : scope;
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope ? this.api.scopeLabel(scope) : null;
  });
  private readonly preview = inject(ExecutionPreview);
  protected readonly access = computed(() => {
    const ref = savedRunRef(
      this.path()
        .slice(1)
        .map(({ path }) => path),
    );
    const scope = this.scope();
    if (
      !ref ||
      !scope ||
      this.path().some(({ parameters }) => Object.keys(parameters).length)
    )
      return { security: 'recordScopeDenied' } as const;
    if (!this.configured()) return { message: 'busy' } as const;
    if (!this.preview.enabled())
      return { message: 'runReviewUnavailable' } as const;
    if (!this.api.freshCredential()) return { message: 'runSignIn' } as const;
    const security = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      productionRunRead,
    );
    if (security) return { security };
    const access = this.preview.access();
    return access?.runRead
      ? { ref, headers: access.headers }
      : ({ security: 'recordScopeDenied' } as const);
  });
  private readonly retry = signal(0);
  protected readonly review = linkedSignal<
    ReturnType<ProductionRunDetail['access']>,
    Review | null
  >({
    source: this.access,
    computation: () => null,
  });

  constructor() {
    void inject(BrowserIdentity)
      .configure()
      .then(() => this.configured.set(true));
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.ref || !this.api.credentialStillCurrent()) return;
      this.review.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { ref, headers } = access;
      const { signal } = controller;
      const path = productionRunPath(ref);
      const active = () =>
        !signal.aborted &&
        this.access() === access &&
        this.api.credentialStillCurrent();
      void (async () => {
        const release = await readEvidence(() =>
          ownerRequest(`${path}/release`, headers, signal, (raw) => {
            const run = decodeRelease(raw, ref);
            if (run.id !== ref.runId)
              throw new Error('Unverified run identity');
            return run;
          }),
        );
        if (!active()) return;
        this.review.set({ release });
        const run = release.value;
        if (!run) return;
        const completion = await readEvidence(() =>
          ownerRequest(`${path}/completion`, headers, signal, (raw) =>
            decodeCompletion(raw, ref, run),
          ),
        );
        if (active()) this.review.set({ release, completion });
      })();
    });
  }

  protected refresh() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ text().runQuantityHelp }}</p>
    <p>{{ text().runProvenanceHelp }}</p>
    <p>{{ text().recordedHelp }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision', 'stockUnit']" />
  `,
})
export class ProductionRunGuide {
  protected readonly text = inject(ExecutionPreview).texts;
  protected readonly t = inject(Preferences).t;
}
