import { computed, inject, type Signal } from '@angular/core';
import { Router } from '@angular/router';
import { ArticleApi } from './article-api';
import {
  bomDraftGrant,
  bomReadGrant,
  bomReleaseGrant,
  type BomOwner,
} from './bom-explorer-api';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
  recordReturnTarget,
} from './record-links';

export function bomExplorerAccess(
  scope: Signal<ReturnType<typeof recordLinkScope>>,
) {
  const api = inject(ArticleApi);
  const router = inject(Router);
  const error = computed(() => {
    if (scope() === 'invalid') return 'recordScopeDenied';
    if (!api.freshCredential()) return 'bomExplorerSignIn';
    return (
      recordScopeStatus(scope(), api.grant(), api.grants(), bomReadGrant) ??
      (api.canPlan() ? null : 'bomDenied')
    );
  });
  const context = computed(() => (error() ? null : api.scopedContext()));
  const canDraft = computed(
    () => !error() && api.grant()?.permissions.includes(bomDraftGrant) === true,
  );
  return {
    error,
    context,
    returnQuery: computed(() => ({
      returnTo: recordReturnTarget(
        router.lastSuccessfulNavigation()?.finalUrl?.toString(),
      ),
    })),
    canDraft,
    canPick: computed(() => !error() && api.canSearchArticles()),
    canRelease: computed(
      () =>
        !error() && api.grant()?.permissions.includes(bomReleaseGrant) === true,
    ),
    typedScope: computed(() => {
      const value = scope();
      return value && value !== 'invalid' ? value : undefined;
    }),
    scopeQuery: computed(() =>
      recordScopeQuery(error() ? undefined : api.grant()),
    ),
    owner(signal: AbortSignal): BomOwner {
      const captured = context();
      return {
        headers: api.requestHeaders(),
        signal,
        current: () =>
          Boolean(
            captured &&
            captured === context() &&
            !signal.aborted &&
            api.credentialStillCurrent(),
          ),
      };
    },
  };
}
