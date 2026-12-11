import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  ArticleApi,
  classificationDefine,
  classificationRead,
} from './article-api';
import type { Message } from './messages';
import {
  recordLinkScope,
  recordReturnTarget,
  recordScopeStatus,
} from './record-links';

export function classificationAuthoringAccess(signIn: Message) {
  const api = inject(ArticleApi);
  const navigation = inject(Router).lastSuccessfulNavigation;
  // Validate the full editor URL, including query, fragment and matrix
  // parameters, with the same allowlist as the sign-in callback.
  const linkedScope = computed(() => {
    const url = navigation()?.finalUrl;
    return url && recordReturnTarget(url.toString())
      ? recordLinkScope(url.queryParamMap)
      : 'invalid';
  });
  const linkedScopeLabel = computed(() => {
    const scope = linkedScope();
    return scope && scope !== 'invalid' ? api.scopeLabel(scope) : null;
  });
  const accessError = computed<Message | null>(() => {
    const scope = linkedScope();
    if (scope === 'invalid') return 'classificationAuthoringInvalidLink';
    if (!api.signedIn()) return signIn;
    return (
      recordScopeStatus(
        scope,
        api.grant(),
        api
          .grants()
          .filter((grant) => grant.permissions.includes(classificationDefine)),
        classificationRead,
      ) ??
      (!api.canReadClassification()
        ? 'classificationGrantRequired'
        : !api.canDefineClassification()
          ? 'attributeDefineRequired'
          : null)
    );
  });
  return { linkedScope, linkedScopeLabel, accessError };
}
