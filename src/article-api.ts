import { computed, inject, Injectable, signal } from '@angular/core';
import { browserFixtureAccess } from './browser-fixture-profile';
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
  /** The highest released version (erp4us#753); absent from older owners. */
  currentVersion?: { id: string; label: string };
}
export type Result = { article: Article } | { error: Message };
export const isArticleId = (id: string) =>
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
export { isLoopback } from './browser-fixture-profile';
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
  const current = (value as { current_version?: unknown }).current_version;
  const version =
    current && typeof current === 'object'
      ? (current as { id?: unknown; label?: unknown })
      : null;
  return version &&
    typeof version.id === 'string' &&
    isArticleId(version.id) &&
    typeof version.label === 'string' &&
    /^v\d{1,6}\.\d{1,6}$/.test(version.label)
    ? {
        id,
        sku,
        name,
        revision,
        currentVersion: { id: version.id, label: version.label },
      }
    : { id, sku, name, revision };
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
  'platform.services.read',
  'platform.database.read',
  'platform.nats.read',
] as const;

interface Grant {
  tenant_id: string;
  organization_id: string;
  permissions: string[];
  tenant_name?: string;
  organization_name?: string;
}
interface VerifiedSession {
  actorId?: string;
  displayName?: string;
  grants: Grant[];
  platform: string[];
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

// For browser expiry and display only. The owner verifies the token.
function tokenClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1];
    if (!part) return {};
    const bytes = Uint8Array.from(
      atob(part.replace(/-/g, '+').replace(/_/g, '/')),
      (char) => char.charCodeAt(0),
    );
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return claims && typeof claims === 'object' && !Array.isArray(claims)
      ? (claims as Record<string, unknown>)
      : {};
  } catch {
    // Opaque fixture tokens carry no claims.
    return {};
  }
}

function accessTokenDeadline(token: string): number | undefined {
  const { exp } = tokenClaims(token);
  return typeof exp === 'number' && Number.isSafeInteger(exp * 1000)
    ? exp * 1000
    : undefined;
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
  private readonly deadline = signal<number | undefined>(undefined);
  readonly accessExpired = this.credentialExpired.asReadonly();
  private readonly nearingExpiry = signal(false);
  readonly accessExpiring = this.nearingExpiry.asReadonly();
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private pending?: AbortController;
  readonly hasCredential = computed(() => Boolean(this.credential()));
  readonly grants = computed(() =>
    this.freshCredential() ? this.verifiedGrants() : [],
  );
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
  /** The first name for a greeting: the token's given name, otherwise the
   * first word of the verified display name. */
  readonly firstName = computed(() => {
    const name = this.displayName();
    if (!name) return undefined;
    return (
      sessionDisplayName(tokenClaims(this.credential())['given_name']) ??
      name.split(/\s+/u)[0]
    );
  });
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
  readonly platformPermissions = computed(() =>
    this.freshCredential() ? this.verifiedPlatform() : [],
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
    () =>
      [
        this.sessionVersion(),
        this.selected(),
        this.credentialExpired(),
      ] as const,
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
    if (!browserFixtureAccess() || !value.trim()) return false;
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

  async renewAccessToken(
    token: string,
    generation: number,
    signal: AbortSignal,
  ) {
    const previous = this.verifiedSession();
    const expiry = accessTokenDeadline(token);
    if (generation !== this.credentialGeneration() || !previous || !expiry)
      return false;
    const next = await this.verifySession(token, signal);
    if (
      signal.aborted ||
      generation !== this.credentialGeneration() ||
      Date.now() >= expiry
    )
      return false;
    if (!next || next.actorId !== previous.actorId) return false;
    if (!this.applySession(next)) return false;
    this.setSessionToken(token);
    return true;
  }

  /** Reads /v1/session again with the current token, e.g. after an
   * administrator changed their own roles. */
  async reloadSession(): Promise<boolean> {
    const token = this.credential();
    const generation = this.credentialGeneration();
    const previous = this.verifiedSession();
    if (!token || !previous) return false;
    const next = await this.verifySession(token, new AbortController().signal);
    if (
      !next ||
      generation !== this.credentialGeneration() ||
      token !== this.credential() ||
      next.actorId !== previous.actorId
    )
      return false;
    return this.applySession(next);
  }

  private applySession(next: VerifiedSession): boolean {
    const actorId = next.actorId;
    if (!actorId) return false;
    const selected = this.verifiedGrants()[this.selected()];
    const selectedIndex = selected
      ? next.grants.findIndex(
          (grant) =>
            grant.tenant_id === selected.tenant_id &&
            grant.organization_id === selected.organization_id,
        )
      : 0;
    if (selectedIndex === -1) {
      // Do not redirect in-progress work into a different scope.
      this.clearCredential();
      return false;
    }
    if (
      JSON.stringify(next.grants) !== JSON.stringify(this.verifiedGrants()) ||
      JSON.stringify(next.platform) !== JSON.stringify(this.verifiedPlatform())
    ) {
      this.invalidateDiagnostics();
      this.sessionVersion.update((version) => version + 1);
      this.verifiedGrants.set(next.grants);
      this.verifiedPlatform.set(next.platform);
      this.selected.set(selectedIndex);
    }
    this.verifiedSession.set({ actorId, displayName: next.displayName });
    return true;
  }

  clearCredential() {
    this.invalidateDiagnostics();
    this.pending?.abort();
    clearTimeout(this.expiryTimer);
    this.deadline.set(undefined);
    this.nearingExpiry.set(false);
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
    return this.hasCredential() && Date.now() < (this.deadline() ?? Infinity);
  }

  private setSessionToken(token: string) {
    clearTimeout(this.expiryTimer);
    this.credential.set(token);
    this.deadline.set(accessTokenDeadline(token));
    this.credentialExpired.set(false);
    this.nearingExpiry.set(false);
    this.watchExpiry();
  }

  private watchExpiry() {
    const deadline = this.deadline();
    if (deadline === undefined) return;
    const delay = deadline - Date.now();
    const noticeWindow = 60_000;
    if (delay <= 0) {
      this.credentialExpired.set(true);
      this.nearingExpiry.set(false);
      this.invalidateDiagnostics();
    } else {
      this.nearingExpiry.set(delay <= noticeWindow);
      this.expiryTimer = setTimeout(
        () => this.watchExpiry(),
        Math.min(
          delay > noticeWindow ? delay - noticeWindow : delay,
          2_147_483_647,
        ),
      );
    }
  }
  selectGrant(index: number) {
    if (this.grants()[index] && index !== this.selected()) {
      this.invalidateDiagnostics();
      this.selected.set(index);
    }
  }
  scopeLabel(grant: Pick<Grant, 'tenant_id' | 'organization_id'>) {
    // Neutral word when the session names no company or organization.
    const fallback = this.preferences.t()('shellScopeCompany');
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
    // The ordinal only distinguishes unnamed options in this session.
    const unnamed = grants.length > 1 ? `${fallback} (${index + 1})` : fallback;
    return company ?? organization ?? unnamed;
  }
  requestHeaders(): Record<string, string> {
    const scope =
      this.grant() ?? (this.usingManualCredential() ? fixtureScope : undefined);
    if (!scope) return this.bearerHeaders();
    return {
      ...this.bearerHeaders(),
      'X-Erp4us-Tenant': scope.tenant_id,
      'X-Erp4us-Organization': scope.organization_id,
    };
  }
  bearerHeaders() {
    return {
      Authorization: this.credentialStillCurrent()
        ? `Bearer ${this.credential()}`
        : '',
    };
  }
  private async readGrants(token: string): Promise<boolean> {
    const pending = new AbortController();
    this.pending = pending;
    const session = await this.verifySession(token, pending.signal);
    if (!session || pending.signal.aborted) return false;
    this.verifiedGrants.set(session.grants);
    this.verifiedPlatform.set(session.platform);
    if (session.actorId && this.credentialStillCurrent())
      this.verifiedSession.set({
        actorId: session.actorId,
        displayName: session.displayName,
      });
    return session.grants.length > 0 || session.platform.length > 0;
  }

  private async verifySession(
    token: string,
    lifetime: AbortSignal,
  ): Promise<VerifiedSession | null> {
    const signal = AbortSignal.any([lifetime, AbortSignal.timeout(5000)]);
    try {
      const response = await fetch('/v1/session', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        redirect: 'error',
        signal,
      });
      if (!response.ok) return null;
      const principal: {
        actor_id?: unknown;
        display_name?: unknown;
        grants?: Grant[];
        platform_permissions?: string[];
      } = await response.json();
      if (!signal.aborted && principal && Array.isArray(principal.grants)) {
        return {
          grants: principal.grants
            .filter(
              (grant) =>
                grant &&
                isArticleId(grant.tenant_id) &&
                isArticleId(grant.organization_id) &&
                Array.isArray(grant.permissions) &&
                grant.permissions.every(
                  (permission) => typeof permission === 'string',
                ),
            )
            .map((grant) => ({
              tenant_id: grant.tenant_id,
              organization_id: grant.organization_id,
              permissions: [...grant.permissions].sort(),
              tenant_name: sessionDisplayName(grant.tenant_name),
              organization_name: sessionDisplayName(grant.organization_name),
            })),
          platform: Array.isArray(principal.platform_permissions)
            ? principal.platform_permissions
                .filter((permission) => typeof permission === 'string')
                .sort()
            : [],
          actorId:
            typeof principal.actor_id === 'string' &&
            isArticleId(principal.actor_id)
              ? principal.actor_id.toLowerCase()
              : undefined,
          displayName: sessionDisplayName(principal.display_name),
        };
      }
    } catch {
      // No verified grants are exposed on failure. The original local fixture
      // flow may still display a request error from the owning service.
    }
    return null;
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
