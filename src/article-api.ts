import { computed, inject, Injectable, signal } from '@angular/core';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { receiptRead, receiptSourceRead } from './purchase-receipt-api';

export interface Registration {
  sku: string;
  name: string;
}
export interface Article extends Registration {
  id: string;
  revision: number;
}
export type Result = { article: Article } | { error: Message };
export const isArticleId = (id: string) =>
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
export const isLoopback = () =>
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export const validSku = (sku: string) => /^[A-Z0-9-]{1,32}$/.test(sku);

export function decodeArticle(value: unknown): Article | null {
  if (!value || typeof value !== 'object') return null;
  const { id, sku, name, revision } = value as Partial<Article>;
  if (
    typeof id !== 'string' ||
    !isArticleId(id) ||
    typeof sku !== 'string' ||
    !validSku(sku) ||
    typeof name !== 'string' ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  )
    return null;
  return { id, sku, name, revision };
}

interface RenameArticle {
  name: string;
  expectedRevision: number;
}

export const purchaseOrderRead = 'procurement.purchase-order.read';
export const classificationRead = 'master-data.classification.read';
export const classificationDefine = 'master-data.classification.define';
const classificationAssign = 'master-data.classification.assign';
export const salesOrderRead = 'sales.order.read';
export const platformDiagnosticsPermissions = [
  'platform.health.read',
  'platform.runtime.read',
  'platform.logs.read',
  'platform.service.restart',
] as const;

interface Grant {
  tenant_id: string;
  organization_id: string;
  permissions: string[];
  tenant_name?: unknown;
  organization_name?: unknown;
}
const fixtureScope = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
};

function sessionDisplayName(value: unknown): string | undefined {
  if (
    typeof value !== 'string' ||
    /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    return undefined;
  const name = value.trim();
  if (
    !name ||
    [...name].length > 120 ||
    isArticleId(name) ||
    /^[\da-f]{32}$/i.test(name) ||
    (name.startsWith('urn:uuid:') && isArticleId(name.slice(9))) ||
    (name.startsWith('{') &&
      name.endsWith('}') &&
      isArticleId(name.slice(1, -1)))
  )
    return undefined;
  return name;
}

@Injectable({ providedIn: 'root' })
export class ArticleApi {
  private readonly preferences = inject(Preferences);
  private readonly credential = signal('');
  private readonly verifiedGrants = signal<Grant[]>([]);
  private readonly verifiedPlatform = signal<string[]>([]);
  private readonly selected = signal(0);
  private readonly sessionVersion = signal(0);
  private readonly credentialExpired = signal(false);
  private readonly verifiedSession = signal<
    { actorId: string; displayName?: string } | undefined
  >(undefined);
  private readonly manualCredential = signal(false);
  readonly usingManualCredential = this.manualCredential.asReadonly();
  private expiresAt = Infinity;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private pending?: AbortController;
  readonly hasCredential = computed(() => Boolean(this.credential()));
  readonly grants = this.verifiedGrants.asReadonly();
  readonly grant = computed(() => this.grants()[this.selected()]);
  readonly selectedIndex = this.selected.asReadonly();
  readonly canPlan = computed(
    () =>
      this.grant()?.permissions.includes('manufacturing.plan.read') ?? false,
  );
  readonly canReadPartners = computed(
    () =>
      this.grant()?.permissions.includes('master-data.partner.read') ?? false,
  );
  readonly canReadSales = computed(
    () => this.grant()?.permissions.includes(salesOrderRead) ?? false,
  );
  readonly canConfirmSales = computed(
    () => this.grant()?.permissions.includes('sales.order.confirm') ?? false,
  );
  readonly canReadReservation = computed(
    () =>
      this.grant()?.permissions.includes('inventory.reservation.read') ?? false,
  );
  readonly canReadMaterialPlan = computed(
    () =>
      this.grant()?.permissions.includes('inventory.material-plan.read') ??
      false,
  );
  readonly canExplainMaterialShortages = computed(
    () => this.canReadMaterialPlan() && this.canPlan(),
  );
  readonly canCreateMaterialPlan = computed(
    () =>
      this.canPlan() &&
      (this.grant()?.permissions.includes('inventory.material-plan.create') ??
        false),
  );
  readonly canSendMaterialPlan = computed(
    () =>
      this.grant()?.permissions.includes('inventory.material-plan.send') ??
      false,
  );
  readonly canReadProposal = computed(
    () =>
      this.grant()?.permissions.includes('procurement.proposal.read') ?? false,
  );
  readonly canReadPurchaseOrders = computed(
    () => this.grant()?.permissions.includes(purchaseOrderRead) ?? false,
  );
  readonly freshCredential = computed(
    () => !this.credentialExpired() && this.hasCredential(),
  );
  readonly signedIn = computed(
    () => this.freshCredential() && Boolean(this.verifiedSession()),
  );
  readonly displayName = computed(() =>
    this.freshCredential() ? this.verifiedSession()?.displayName : undefined,
  );
  readonly actorId = computed(() =>
    this.freshCredential() ? this.verifiedSession()?.actorId : undefined,
  );
  readonly canReadClassification = computed(
    () =>
      this.signedIn() &&
      (this.grant()?.permissions.includes(classificationRead) ?? false),
  );
  readonly canAssignClassification = computed(
    () =>
      this.canReadClassification() &&
      this.canSearchArticles() &&
      (this.grant()?.permissions.includes(classificationAssign) ?? false),
  );
  readonly canDefineClassification = computed(
    () =>
      this.canReadClassification() &&
      (this.grant()?.permissions.includes(classificationDefine) ?? false),
  );
  readonly canSearchArticles = computed(
    () =>
      this.freshCredential() &&
      (this.grant()?.permissions.includes('master-data.article.read') ?? false),
  );
  readonly canRegisterArticles = computed(
    () =>
      this.freshCredential() &&
      (this.grant()?.permissions.includes('master-data.article.register') ||
        (!this.grant() && this.usingManualCredential())),
  );
  readonly canRenameArticles = computed(
    () =>
      this.canSearchArticles() &&
      (this.grant()?.permissions.includes('master-data.article.rename') ??
        false),
  );
  readonly canDiscoverReceiptSource = computed(
    () =>
      this.freshCredential() &&
      (this.grant()?.permissions.includes(receiptSourceRead) ?? false),
  );
  readonly canReadReceiptAllocation = computed(
    () =>
      this.freshCredential() &&
      (this.grant()?.permissions.includes(receiptRead) ?? false),
  );
  readonly canPostPurchaseReceipt = computed(
    () =>
      this.freshCredential() &&
      (this.grant()?.permissions.includes('inventory.purchase-receipt.post') ??
        false),
  );
  readonly canIssuePurchaseOrders = computed(
    () =>
      this.freshCredential() &&
      this.canReadPurchaseOrders() &&
      (this.grant()?.permissions.includes('procurement.purchase-order.issue') ??
        false),
  );
  readonly canEditProposalTerms = computed(
    () =>
      this.canReadProposal() &&
      this.canReadPartners() &&
      (this.grant()?.permissions.includes('procurement.proposal.terms.write') ??
        false),
  );
  readonly canCreateSalesDraft = computed(
    () =>
      this.canReadPartners() &&
      this.canPlan() &&
      (this.grant()?.permissions.includes('sales.order.draft.create') ?? false),
  );
  readonly diagnosticsPermissions = computed(() =>
    this.freshCredential()
      ? platformDiagnosticsPermissions.filter((permission) =>
          this.verifiedPlatform().includes(permission),
        )
      : [],
  );
  readonly canReadHealth = computed(() =>
    this.diagnosticsPermissions().includes('platform.health.read'),
  );
  readonly canReadRuntime = computed(() =>
    this.diagnosticsPermissions().includes('platform.runtime.read'),
  );
  readonly canReadLogs = computed(() =>
    this.diagnosticsPermissions().includes('platform.logs.read'),
  );
  readonly hasRestartGrant = computed(() =>
    this.diagnosticsPermissions().includes('platform.service.restart'),
  );
  readonly credentialGeneration = this.sessionVersion.asReadonly();
  readonly scopedContext = computed(
    () => [this.sessionVersion(), this.selected()] as const,
  );
  private readonly diagnosticsLifetime = signal(new AbortController());
  readonly diagnosticsContext = computed(
    () => this.diagnosticsLifetime().signal,
  );

  private invalidateDiagnostics() {
    // Platform reads have no tenant headers, but their observations and cursors
    // must not survive a local context transition.
    this.diagnosticsLifetime().abort();
    this.diagnosticsLifetime.set(new AbortController());
  }

  setCredential(value: string) {
    if (!isLoopback() || !value.trim()) return false;
    this.clearCredential();
    this.manualCredential.set(true);
    this.setSessionToken(value.trim());
    void this.readGrants(value.trim());
    return true;
  }

  async acceptAccessToken(token: string): Promise<boolean> {
    if (!token.trim()) return false;
    this.clearCredential();
    this.setSessionToken(token);
    const generation = this.credentialGeneration();
    if (await this.readGrants(token)) return true;
    if (this.credentialGeneration() === generation) this.clearCredential();
    return false;
  }

  clearCredential() {
    this.invalidateDiagnostics();
    this.pending?.abort();
    clearTimeout(this.expiryTimer);
    this.expiresAt = Infinity;
    this.credentialExpired.set(false);
    this.manualCredential.set(false);
    this.sessionVersion.update((version) => version + 1);
    this.credential.set('');
    this.verifiedSession.set(undefined);
    this.verifiedGrants.set([]);
    this.verifiedPlatform.set([]);
    this.selected.set(0);
  }
  credentialStillCurrent() {
    return this.hasCredential() && Date.now() < this.expiresAt;
  }

  private setSessionToken(token: string) {
    this.credential.set(token);
    // Only suppress expired-token UI. The server still verifies the token and
    // grants; claims read here never grant access. Opaque fixture tokens work too.
    try {
      const part = token.split('.')[1];
      const { exp } = JSON.parse(
        atob(part.replace(/-/g, '+').replace(/_/g, '/')),
      );
      if (
        typeof exp !== 'number' ||
        !Number.isSafeInteger(exp) ||
        !Number.isSafeInteger(exp * 1000)
      )
        return;
      this.expiresAt = exp * 1000;
      this.watchExpiry();
    } catch {
      /* No local expiry information. */
    }
  }

  private watchExpiry() {
    const delay = this.expiresAt - Date.now();
    if (delay <= 0) {
      this.credentialExpired.set(true);
      this.verifiedSession.set(undefined);
      this.invalidateDiagnostics();
    } else
      this.expiryTimer = setTimeout(
        () => this.watchExpiry(),
        Math.min(delay, 2_147_483_647),
      );
  }
  selectGrant(index: number) {
    if (this.grants()[index] && index !== this.selected()) {
      this.invalidateDiagnostics();
      this.selected.set(index);
    }
  }
  scopeLabel(grant: Pick<Grant, 'tenant_id' | 'organization_id'>) {
    const fallback = this.preferences.t()('shellScopeNameUnavailable');
    if (!this.freshCredential()) return fallback;
    const grants = this.grants();
    const index = grants.findIndex(
      (candidate) =>
        candidate.tenant_id.toLowerCase() === grant.tenant_id.toLowerCase() &&
        candidate.organization_id.toLowerCase() ===
          grant.organization_id.toLowerCase(),
    );
    const verified = grants[index];
    if (!verified) return fallback;
    const company = sessionDisplayName(verified.tenant_name);
    const organization = sessionDisplayName(verified.organization_name);
    if (company && organization) return `${company} / ${organization}`;
    const numbered = `${this.preferences.t()('shellScopeNumber')} ${index + 1}`;
    const name = company ?? organization;
    return name ? `${name} · ${numbered}` : numbered;
  }
  requestHeaders(): Record<string, string> {
    const scope = this.grant() ?? fixtureScope;
    return {
      ...this.bearerHeaders(),
      'X-Erp4us-Tenant': scope.tenant_id,
      'X-Erp4us-Organization': scope.organization_id,
    };
  }
  bearerHeaders() {
    return { Authorization: `Bearer ${this.credential()}` };
  }
  private async readGrants(token: string): Promise<boolean> {
    const pending = new AbortController();
    this.pending = pending;
    const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(5000)]);
    try {
      const response = await fetch('/v1/session', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        redirect: 'error',
        signal,
      });
      if (!response.ok) return false;
      const principal: {
        actor_id?: unknown;
        display_name?: unknown;
        grants?: Grant[];
        platform_permissions?: string[];
      } = await response.json();
      if (!signal.aborted && principal && Array.isArray(principal.grants)) {
        this.verifiedGrants.set(
          principal.grants.filter(
            (grant) =>
              grant &&
              isArticleId(grant.tenant_id) &&
              isArticleId(grant.organization_id) &&
              Array.isArray(grant.permissions) &&
              grant.permissions.every(
                (permission) => typeof permission === 'string',
              ),
          ),
        );
        if (Array.isArray(principal.platform_permissions)) {
          this.verifiedPlatform.set(
            principal.platform_permissions.filter(
              (permission) => typeof permission === 'string',
            ),
          );
        }
        this.verifiedSession.set(
          this.credentialStillCurrent() &&
            typeof principal.actor_id === 'string' &&
            isArticleId(principal.actor_id)
            ? {
                actorId: principal.actor_id.toLowerCase(),
                displayName: sessionDisplayName(principal.display_name),
              }
            : undefined,
        );
        return (
          this.verifiedGrants().length > 0 || this.verifiedPlatform().length > 0
        );
      }
    } catch {
      // No verified grants are exposed on failure. The original local fixture
      // flow may still display a request error from the owning service.
    }
    return false;
  }
  register(article: Registration) {
    if (!this.canRegisterArticles())
      return Promise.resolve<Result>({
        error: this.freshCredential() ? 'denied' : 'tokenMissing',
      });
    return this.request('/v1/articles:register', article);
  }

  rename(article: Article, name: string): Promise<Result> {
    if (!this.canRenameArticles() || !this.credentialStillCurrent())
      return Promise.resolve({ error: 'denied' });
    if (!isArticleId(article.id))
      return Promise.resolve({ error: 'invalidId' });
    return this.request(`/v1/articles/${article.id}/rename`, {
      name,
      expectedRevision: article.revision,
    });
  }
  get(id: string, signal?: AbortSignal): Promise<Result> {
    return isArticleId(id)
      ? this.request(`/v1/articles/${id}`, undefined, signal)
      : Promise.resolve({ error: 'invalidId' });
  }

  private async request(
    path: string,
    body?: Registration | RenameArticle,
    signal?: AbortSignal,
  ): Promise<Result> {
    if (!this.credential()) return { error: 'tokenMissing' };
    const headers = this.requestHeaders();
    const timeLimit = AbortSignal.timeout(15000);
    try {
      const response = await fetch(path, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...headers,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, timeLimit]) : timeLimit,
      });
      if (body ? !response.ok : response.status !== 200) {
        const errors: Partial<Record<number, Message>> = {
          400: body ? 'invalid' : 'invalidId',
          401: 'denied',
          403: 'denied',
          404: 'missing',
          409:
            body && 'expectedRevision' in body
              ? 'articleRenameConflict'
              : 'duplicate',
          422: 'invalid',
        };
        return { error: errors[response.status] ?? 'unavailable' };
      }
      const value: unknown = await response.json();
      const article = decodeArticle(value);
      if (
        !article ||
        !value ||
        typeof value !== 'object' ||
        ('tenant_id' in value &&
          value.tenant_id !== headers['X-Erp4us-Tenant']) ||
        ('organization_id' in value &&
          value.organization_id !== headers['X-Erp4us-Organization'])
      )
        return { error: 'unavailable' };
      if (
        path.startsWith('/v1/articles/') &&
        path.split('/')[3]?.toLowerCase() !== article.id.toLowerCase()
      )
        return { error: body ? 'unavailable' : 'articleIdentityMismatch' };
      return { article };
    } catch {
      return { error: 'unavailable' };
    }
  }
}
