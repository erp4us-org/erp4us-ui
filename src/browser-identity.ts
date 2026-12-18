import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ArticleApi, isLoopback } from './article-api';
import { readBoundedJson } from './bounded-json';
import { browserFixtureAccess } from './browser-fixture-profile';
import {
  loopbackPreviewIssuer,
  loopbackPreviewOrigin,
} from './loopback-profile';
import { recordReturnTarget } from './record-links';
import {
  decodeStockWarehouse,
  type StockWarehouse,
} from './stock-threshold-api';

interface Settings {
  issuer: string;
  workspaceOrigin: string;
  executionPreview: boolean;
  currentLeafAllocation: boolean;
  purchaseSupplyEvidence: boolean;
  purchaseReceiptCheckpointFixture: boolean;
  deliveryReliabilityFixture: boolean;
  purchaseReceiptTiming: boolean;
  automationPurchaseReceiptStatus: boolean;
  quantityPriceFixture: boolean;
  supplierQuoteDrafts: boolean;
  supplierQuoteReviewedSave: boolean;
  supplierQuoteConfiguredUnits: boolean;
  plannedQuoteSelection: boolean;
  supplierQuoteModelAssistance: boolean;
  supplierPricePreview: boolean;
  bomRevisionAuthoring: boolean;
  articleUnitRoles: boolean;
  workspaceArticleSearch: boolean;
  stockThresholdWarehouse: StockWarehouse | null;
  workspaceIntentFixture: boolean;
  workspaceIntentGateway: boolean;
  workspaceAssistant: boolean;
  workspaceNotifications: boolean;
  workspacePreferences: boolean;
  workspaceAttention: boolean;
}
interface Pending {
  issuer: string;
  workspaceOrigin: string;
  verifier: string;
  state: string;
  created: number;
  returnTarget: string | null;
  silent?: boolean;
  // Signing in again after the session ended returns to the app's own page.
  resume?: boolean;
}
const PENDING = 'erp4us.preview-pkce';
// Non-secret, tab-scoped hints. Tokens stay in memory only.
const SIGNED_IN = 'erp4us.workspace-signed-in';
const SILENT_ATTEMPT = 'erp4us.workspace-silent-sign-in';
const SILENT_RETRY_MS = 60_000;
// The access page goes straight to the provider's login form when signed out.
// Coming back to it again within this window (Back, a cancelled or failed
// login) shows the page with its button instead of looping.
const ACCESS_ATTEMPT = 'erp4us.workspace-access-sign-in';
const ACCESS_RETRY_MS = 30_000;
// When the session ends (expired, signed out elsewhere) the provider's login
// form opens directly. A token that is already expired on arrival, e.g. with
// a skewed clock, must not loop through the provider: at most once a minute.
const RESUME_ATTEMPT = 'erp4us.workspace-resume-sign-in';
const RESUME_RETRY_MS = 60_000;

const CLIENT_ID = 'erp4us-workspace';
export const authCallbackPath = '/auth/callback';
const LOGOUT_RETURN = '/local-access';
// A silent attempt returns to the app's own current location, which was never
// supplied through a returnTo link. Keep it a same-origin path.
function currentLocation(value: unknown): string | null {
  return typeof value === 'string' &&
    value.length <= 2048 &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !value.startsWith(authCallbackPath)
    ? value
    : null;
}
const currentPage = () => location.pathname + location.search + location.hash;
const DNS_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HTTPS_ORIGIN = new RegExp(
  `^https://(?:${DNS_LABEL}\\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?(?::[0-9]+)?$`,
);
const REALM_PATH = /^\/realms\/[A-Za-z0-9][A-Za-z0-9_-]*$/;
const HTTPS_METADATA_FIELDS = new Set([
  'issuer',
  'clientId',
  'workspaceOrigin',
  'workspaceAssistant',
  'workspaceNotifications',
  'workspacePreferences',
  'workspaceAttention',
]);

function isHttpsOrigin(value: string): boolean {
  return HTTPS_ORIGIN.test(value) && new URL(value).origin === value;
}

function isHttpsIssuer(value: string): boolean {
  const url = new URL(value);
  return (
    isHttpsOrigin(url.origin) &&
    REALM_PATH.test(url.pathname) &&
    value === url.origin + url.pathname
  );
}

export const supportsBrowserSignIn = () =>
  isLoopback() || location.protocol === 'https:';

const validRandom = (value: unknown) =>
  typeof value === 'string' && /^[\w-]{43}$/.test(value);
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));

@Injectable({ providedIn: 'root' })
export class BrowserIdentity {
  private readonly api = inject(ArticleApi);
  private readonly configuration = signal<Settings | null>(null);
  private loading: Promise<Settings | null> | null = null;
  private renewal: {
    token: string;
    settings: Settings;
    generation: number;
  } | null = null;
  private renewing?: AbortController;
  // Only in memory: the hint for ending the provider session on sign-out.
  private idToken: string | null = null;
  private retryRenewalAt = 0;
  private readonly refreshAvailable = signal(false);
  private readonly renewalRefused = signal(false);
  private readonly providerUnreachable = signal(false);
  /** The provider did not answer before its login form would open. */
  readonly unreachable = this.providerUnreachable.asReadonly();
  readonly canRenew = this.refreshAvailable.asReadonly();
  readonly available = this.configuration.asReadonly();
  readonly executionPreview = computed(
    () => this.configuration()?.executionPreview === true,
  );
  readonly currentLeafAllocation = computed(
    () => this.configuration()?.currentLeafAllocation === true,
  );
  readonly purchaseSupplyEvidence = computed(
    () => this.configuration()?.purchaseSupplyEvidence === true,
  );
  readonly purchaseReceiptCheckpointFixture = computed(
    () => this.configuration()?.purchaseReceiptCheckpointFixture === true,
  );
  readonly deliveryReliabilityFixture = computed(
    () => this.configuration()?.deliveryReliabilityFixture === true,
  );
  readonly purchaseReceiptTiming = computed(
    () => this.configuration()?.purchaseReceiptTiming === true,
  );
  readonly automationPurchaseReceiptStatus = computed(
    () => this.configuration()?.automationPurchaseReceiptStatus === true,
  );

  constructor() {
    // Expired access whose renewal the provider refused means the session
    // ended: go straight to the provider's login form instead of showing a
    // signed-out Workspace page. Renewable access waits for activity.
    effect(() => {
      if (
        this.api.accessExpired() &&
        this.renewalRefused() &&
        !this.api.usingManualCredential() &&
        this.configuration() &&
        location.pathname !== authCallbackPath
      )
        untracked(() => void this.resume(currentPage()));
    });
  }

  configure(): Promise<Settings | null> {
    return (this.loading ??= this.load().then((settings) => {
      this.configuration.set(settings);
      this.loading = null;
      return settings;
    }));
  }

  private async load(): Promise<Settings | null> {
    if (!supportsBrowserSignIn()) return null;
    try {
      const response = await fetch('/demo-oidc.json', {
        signal: AbortSignal.timeout(5000),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        mode: 'same-origin',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) return null;
      const config = await readBoundedJson(response, 4096);
      if (
        !config ||
        typeof config !== 'object' ||
        !('issuer' in config) ||
        typeof config.issuer !== 'string' ||
        !('clientId' in config) ||
        config.clientId !== CLIENT_ID
      )
        return null;
      const { issuer } = config;
      const workspaceOrigin = location.origin;
      const executionFlag =
        'executionPreview' in config ? config.executionPreview : undefined;
      const executionPreview = executionFlag === true;
      const httpsMetadata = 'workspaceOrigin' in config;
      const assistantFlag =
        'workspaceAssistant' in config ? config.workspaceAssistant : undefined;
      const notificationsFlag =
        'workspaceNotifications' in config
          ? config.workspaceNotifications
          : undefined;
      const preferencesFlag =
        'workspacePreferences' in config
          ? config.workspacePreferences
          : undefined;
      const attentionFlag =
        'workspaceAttention' in config ? config.workspaceAttention : undefined;
      if (httpsMetadata) {
        // The ingress serves this file from an administrator-owned read-only mount.
        // HTTPS installations cannot activate any loopback preview or fixture flags.
        if (
          config.workspaceOrigin !== workspaceOrigin ||
          !isHttpsOrigin(workspaceOrigin) ||
          !isHttpsIssuer(issuer) ||
          Object.keys(config).some((key) => !HTTPS_METADATA_FIELDS.has(key)) ||
          (assistantFlag !== undefined && typeof assistantFlag !== 'boolean') ||
          (attentionFlag !== undefined && typeof attentionFlag !== 'boolean') ||
          (preferencesFlag !== undefined &&
            typeof preferencesFlag !== 'boolean') ||
          (notificationsFlag !== undefined &&
            typeof notificationsFlag !== 'boolean')
        )
          return null;
      } else {
        const [origin, reviewedIssuer] = executionPreview
          ? [
              'http://127.0.0.1:14200',
              'https://127.0.0.1:19443/realms/erp4us-execution',
            ]
          : [loopbackPreviewOrigin, loopbackPreviewIssuer];
        if (
          workspaceOrigin !== origin ||
          issuer !== reviewedIssuer ||
          (executionFlag !== undefined && typeof executionFlag !== 'boolean')
        )
          return null;
      }
      return {
        issuer,
        workspaceOrigin,
        executionPreview,
        currentLeafAllocation:
          'currentLeafAllocation' in config &&
          config.currentLeafAllocation === true,
        purchaseSupplyEvidence:
          'purchaseSupplyEvidence' in config &&
          config.purchaseSupplyEvidence === true,
        purchaseReceiptCheckpointFixture:
          'purchaseReceiptCheckpointFixture' in config &&
          config.purchaseReceiptCheckpointFixture === true,
        deliveryReliabilityFixture:
          'deliveryReliabilityFixture' in config &&
          config.deliveryReliabilityFixture === true,
        purchaseReceiptTiming:
          !executionPreview &&
          'purchaseReceiptTiming' in config &&
          config.purchaseReceiptTiming === true,
        automationPurchaseReceiptStatus:
          !executionPreview &&
          'automationPurchaseReceiptStatus' in config &&
          config.automationPurchaseReceiptStatus === true,
        quantityPriceFixture:
          !executionPreview &&
          'quantityPriceFixture' in config &&
          config.quantityPriceFixture === true,
        supplierQuoteDrafts:
          !executionPreview &&
          'supplierQuoteDrafts' in config &&
          config.supplierQuoteDrafts === true,
        supplierQuoteReviewedSave:
          !executionPreview &&
          'supplierQuoteDrafts' in config &&
          config.supplierQuoteDrafts === true &&
          'supplierQuoteReviewedSave' in config &&
          config.supplierQuoteReviewedSave === true,
        supplierQuoteConfiguredUnits:
          !executionPreview &&
          'supplierQuoteDrafts' in config &&
          config.supplierQuoteDrafts === true &&
          'supplierQuoteConfiguredUnits' in config &&
          config.supplierQuoteConfiguredUnits === true,
        plannedQuoteSelection:
          isLoopback() &&
          !executionPreview &&
          'plannedQuoteSelection' in config &&
          config.plannedQuoteSelection === true,
        supplierQuoteModelAssistance:
          'supplierQuoteModelAssistance' in config &&
          config.supplierQuoteModelAssistance === true,
        supplierPricePreview:
          'supplierPricePreview' in config &&
          config.supplierPricePreview === true,
        bomRevisionAuthoring:
          isLoopback() &&
          !executionPreview &&
          'bomRevisionAuthoring' in config &&
          config.bomRevisionAuthoring === true,
        articleUnitRoles:
          isLoopback() &&
          !executionPreview &&
          'articleUnitRoles' in config &&
          config.articleUnitRoles === true,
        workspaceArticleSearch:
          isLoopback() &&
          !executionPreview &&
          'workspaceArticleSearch' in config &&
          config.workspaceArticleSearch === true,
        workspaceIntentFixture:
          'workspaceIntentFixture' in config &&
          config.workspaceIntentFixture === true,
        workspaceIntentGateway:
          'workspaceIntentGateway' in config &&
          config.workspaceIntentGateway === true,
        workspaceAssistant:
          (httpsMetadata || isLoopback()) &&
          !executionPreview &&
          assistantFlag === true,
        workspaceNotifications: !executionPreview && notificationsFlag === true,
        workspacePreferences: !executionPreview && preferencesFlag === true,
        workspaceAttention: !executionPreview && attentionFlag === true,
        stockThresholdWarehouse: decodeStockWarehouse(
          'stockThresholdWarehouse' in config
            ? config.stockThresholdWarehouse
            : null,
        ),
      };
    } catch {
      return null;
    }
  }

  /** Open the provider's interactive login for a signed-out visitor of the
   * access page, at most once per retry window. Never silent. */
  async startFromAccessPage(returnTarget: string | null): Promise<boolean> {
    if (this.api.hasCredential() || !(await this.configure())) return false;
    const last = Number(sessionStorage.getItem(ACCESS_ATTEMPT));
    if (Number.isFinite(last) && Math.abs(Date.now() - last) < ACCESS_RETRY_MS)
      return false;
    sessionStorage.setItem(ACCESS_ATTEMPT, String(Date.now()));
    return this.start(returnTarget, { replace: true });
  }

  /** Open the provider's login form after the session ended, returning to
   * the given page of the app. At most once per retry window. */
  private async resume(
    returnTarget: string,
    { probe = false } = {},
  ): Promise<boolean> {
    const config = await this.configure();
    if (!config) return false;
    // A provider that has not answered yet in this tab is checked first: when
    // unreachable, the app shows a plain message with a retry instead of the
    // browser's error page, and the retry window is not spent on it.
    if (probe && !(await this.reachable(config))) {
      this.providerUnreachable.set(true);
      return false;
    }
    const last = Number(sessionStorage.getItem(RESUME_ATTEMPT));
    if (Number.isFinite(last) && Math.abs(Date.now() - last) < RESUME_RETRY_MS)
      return false;
    sessionStorage.setItem(RESUME_ATTEMPT, String(Date.now()));
    sessionStorage.removeItem(SIGNED_IN);
    return this.start(returnTarget, { resume: true, replace: true });
  }

  private async reachable(config: Settings): Promise<boolean> {
    try {
      // An opaque response is enough: it proves the provider answers.
      await fetch(`${config.issuer}/.well-known/openid-configuration`, {
        mode: 'no-cors',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(5000),
      });
      return true;
    } catch {
      return false;
    }
  }

  async start(
    returnTarget: string | null,
    { silent = false, replace = false, resume = false } = {},
  ): Promise<boolean> {
    const config = this.configuration();
    if (!config) return false;
    try {
      const verifier = random();
      const state = random();
      const challenge = encode(
        new Uint8Array(
          await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(verifier),
          ),
        ),
      );
      sessionStorage.setItem(
        PENDING,
        JSON.stringify({
          verifier,
          state,
          created: Date.now(),
          issuer: config.issuer,
          workspaceOrigin: config.workspaceOrigin,
          returnTarget:
            silent || resume
              ? currentLocation(returnTarget)
              : recordReturnTarget(returnTarget),
          silent,
          resume,
        } satisfies Pending),
      );
      const url = new URL(config.issuer + '/protocol/openid-connect/auth');
      url.search = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: config.workspaceOrigin + authCallbackPath,
        response_type: 'code',
        scope: 'openid',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        ...(silent ? { prompt: 'none' } : {}),
      }).toString();
      // A silent attempt replaces the reloaded page so Back keeps its history;
      // so do the access page and an ended session, which only forward to
      // the login form.
      if (silent || replace) location.replace(url);
      else location.assign(url);
      return true;
    } catch {
      return false;
    }
  }

  /** Finish the provider round trip: the app path to open, `false` while
   * the browser leaves for the provider's login form, or `null` on failure. */
  async complete(params: URLSearchParams): Promise<string | false | null> {
    try {
      const saved = sessionStorage.getItem(PENDING);
      sessionStorage.removeItem(PENDING);
      if (!saved) return null;
      const pending: Pending = JSON.parse(saved);
      if (params.has('error')) {
        if (pending.silent !== true) return null;
        // The provider session ended: go straight to its login form, without
        // an error page, and come back to the same page afterwards.
        const page = currentLocation(pending.returnTarget) ?? '/';
        sessionStorage.removeItem(SIGNED_IN);
        if (await this.resume(page)) return false;
        return page;
      }
      const code = params.get('code');
      const age = Date.now() - pending.created;
      if (
        !code ||
        code.length > 2048 ||
        !validRandom(pending.state) ||
        !validRandom(pending.verifier) ||
        !Number.isFinite(age) ||
        age < 0 ||
        age > 300000 ||
        params.get('state') !== pending.state
      )
        return null;
      const config = await this.configure();
      if (
        !config ||
        pending.issuer !== config.issuer ||
        pending.workspaceOrigin !== config.workspaceOrigin ||
        ((config.workspaceOrigin.startsWith('https:') || params.has('iss')) &&
          params.get('iss') !== config.issuer)
      )
        return null;
      const result = await this.requestToken(
        config,
        new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: CLIENT_ID,
          code,
          code_verifier: pending.verifier,
          redirect_uri: config.workspaceOrigin + authCallbackPath,
        }),
        AbortSignal.timeout(15000),
      );
      if (
        result.kind !== 'ok' ||
        !(await this.api.acceptAccessToken(result.accessToken))
      )
        return null;
      this.rememberRenewal(config, result.refreshToken);
      this.idToken = result.idToken ?? null;
      sessionStorage.setItem(SIGNED_IN, '1');
      sessionStorage.removeItem(SILENT_ATTEMPT);
      sessionStorage.removeItem(ACCESS_ATTEMPT);
      return (
        (pending.silent === true || pending.resume === true
          ? currentLocation(pending.returnTarget)
          : recordReturnTarget(pending.returnTarget)) ?? '/'
      );
    } catch {
      return null;
    }
  }

  private async requestToken(
    settings: Settings,
    body: URLSearchParams,
    signal: AbortSignal,
  ) {
    const response = await fetch(
      `${settings.issuer}/protocol/openid-connect/token`,
      {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        signal,
        body,
      },
    );
    if (!response.ok) {
      if (response.status === 400) {
        const error = await readBoundedJson(response, 4096);
        if (
          error &&
          typeof error === 'object' &&
          'error' in error &&
          error.error === 'invalid_grant'
        )
          return { kind: 'invalid-grant' } as const;
      }
      return { kind: 'unavailable' } as const;
    }
    const result = await readBoundedJson(response, 32768);
    if (
      !result ||
      typeof result !== 'object' ||
      !('access_token' in result) ||
      typeof result.access_token !== 'string' ||
      !result.access_token ||
      result.access_token.length > 8192 ||
      !('token_type' in result) ||
      typeof result.token_type !== 'string' ||
      result.token_type.toLowerCase() !== 'bearer'
    )
      return { kind: 'unavailable' } as const;
    const refresh =
      'refresh_token' in result ? result.refresh_token : undefined;
    const id = 'id_token' in result ? result.id_token : undefined;
    return {
      kind: 'ok',
      accessToken: result.access_token,
      idToken: typeof id === 'string' && id.length <= 8192 ? id : undefined,
      refreshToken:
        typeof refresh === 'string' && refresh.length <= 8192
          ? refresh
          : undefined,
    } as const;
  }

  private rememberRenewal(settings: Settings, token?: string) {
    this.renewal = token
      ? { token, settings, generation: this.api.credentialGeneration() }
      : null;
    this.refreshAvailable.set(!!this.renewal);
    this.renewalRefused.set(false);
  }

  // Renew on the user's own activity; an idle tab never extends its session.
  // Returning to the tab also renews access that expired meanwhile (a click
  // would restore the page under the pointer before the click lands).
  onActivity(event: Event) {
    if (
      event.isTrusted &&
      !document.hidden &&
      (this.api.accessExpiring() ||
        (event.type === 'visibilitychange' && this.api.accessExpired()))
    )
      void this.renew();
  }

  async renew(): Promise<void> {
    const renewal = this.renewal;
    if (
      !renewal ||
      renewal.generation !== this.api.credentialGeneration() ||
      this.renewing ||
      Date.now() < this.retryRenewalAt
    )
      return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    this.renewing = controller;
    this.retryRenewalAt = Date.now() + 10_000;
    try {
      const result = await this.requestToken(
        renewal.settings,
        new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: CLIENT_ID,
          refresh_token: renewal.token,
        }),
        signal,
      );
      if (result.kind === 'unavailable') return;
      if (result.kind === 'invalid-grant') {
        if (this.renewal === renewal) {
          this.rememberRenewal(renewal.settings);
          this.renewalRefused.set(true);
        }
        return;
      }
      const renewed = await this.api.renewAccessToken(
        result.accessToken,
        renewal.generation,
        signal,
      );
      if (this.renewal === renewal)
        this.rememberRenewal(
          renewal.settings,
          renewed ? (result.refreshToken ?? renewal.token) : undefined,
        );
      if (renewed && result.idToken) this.idToken = result.idToken;
    } catch {
      // Transport failures leave the existing access credential on its own expiry.
    } finally {
      if (this.renewing === controller) this.renewing = undefined;
    }
  }

  // After a reload the in-memory credential is gone. While the provider's SSO
  // session lasts, a prompt=none request restores access without a login form.
  async restore(returnTarget: string): Promise<void> {
    if (
      // The access page is where a user deliberately signs in or switches accounts.
      returnTarget.split(/[?#]/)[0] === LOGOUT_RETURN ||
      this.api.hasCredential() ||
      // Load the provider first: a signed-out visitor needs it for the
      // header's Workspace access link on a hosted Workspace.
      !(await this.configure())
    )
      return;
    if (sessionStorage.getItem(SIGNED_IN) !== '1') {
      // A new tab without a session, e.g. the next day, opens the login form
      // directly and returns to the requested page. Browser fixture origins
      // keep their signed-out views for tests and screenshots.
      if (!browserFixtureAccess())
        await this.resume(returnTarget, { probe: true });
      return;
    }
    const last = Number(sessionStorage.getItem(SILENT_ATTEMPT));
    if (Number.isFinite(last) && Math.abs(Date.now() - last) < SILENT_RETRY_MS)
      return;
    sessionStorage.setItem(SILENT_ATTEMPT, String(Date.now()));
    await this.start(returnTarget, { silent: true });
  }

  signOut() {
    // With the ID token as hint the provider ends the session without
    // asking for confirmation and returns straight to the access page.
    const hint = this.idToken;
    this.idToken = null;
    sessionStorage.removeItem(SIGNED_IN);
    sessionStorage.removeItem(SILENT_ATTEMPT);
    // After signing out the access page shows the login form again.
    sessionStorage.removeItem(ACCESS_ATTEMPT);
    this.renewing?.abort();
    this.renewal = null;
    this.refreshAvailable.set(false);
    this.api.clearCredential();
    sessionStorage.removeItem(PENDING);
    const config = this.configuration();
    if (config) {
      const url = new URL(`${config.issuer}/protocol/openid-connect/logout`);
      const query = new URLSearchParams({
        client_id: CLIENT_ID,
        post_logout_redirect_uri: config.workspaceOrigin + LOGOUT_RETURN,
      });
      if (hint) query.set('id_token_hint', hint);
      url.search = query.toString();
      location.assign(url);
    }
  }
}
