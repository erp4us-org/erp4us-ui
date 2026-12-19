import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { AbsenceEntry } from './workspace-tasks';
import { FocusMonitor } from '@angular/cdk/a11y';
import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterOutlet,
} from '@angular/router';
import {
  LucideBuilding2,
  LucideCalendarCheck,
  LucideFileCheck,
  LucideChevronDown,
  LucideCircleHelp,
  LucideCircleUserRound,
  LucideColumns3Cog,
  LucidePanelRightClose,
  LucidePanelRightOpen,
  LucideSettings,
  LucideListChecks,
  LucideListTree,
  LucideLogIn,
  LucideLogOut,
  LucideSearch,
  LucideShoppingCart,
  LucideTag,
  LucideX,
} from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { map } from 'rxjs';
import {
  CurrentModule,
  type ModuleManifest,
  SHELL_REGISTRATION,
  permits,
  visibleModules,
} from './navigation';

type NavEntry = ModuleManifest['groups'][number]['entries'][number];
import type { Message } from './messages';
import { Preferences } from './preferences';
import { ArticleApi } from './article-api';
import { classificationRoute } from './article-classification-api';
import { authCallbackPath, BrowserIdentity } from './browser-identity';
import { manualDraftRoute } from './manual-purchase-api';
import { supplierConfirmationRoute } from './supplier-confirmation-api';
import { supplierPricesRoute } from './supplier-prices-api';
import {
  configuredSupplierQuoteWrite,
  supplierQuoteRead,
  supplierQuoteRoute,
  supplierQuoteWrite,
} from './supplier-quote-api';
import { materialShortagesRoute } from './material-shortages-api';
import { bomRevisionRoute } from './bom-revision-api';
import { stockThresholdRoute } from './stock-threshold-api';
import { WorkspaceGoalInput } from './workspace-goal-input';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { WorkspaceStatus } from './workspace-status';
import { HlmToaster } from '@spartan-ng/helm/sonner';
import { toasterStyle, toastOptions } from './severity';
import { SystemBanner } from './system-banner';
import { recordReturnTarget } from './record-links';
import { extendedSearchRoute } from './workspace-search-state';
import { simulatedWorkspace } from './loopback-profile';
import { BreadcrumbBar, PageCrumbs } from './breadcrumb-bar';
import { DirectoryColumns } from './list-columns';
import { ShellSidebar } from './shell-sidebar';
import { SearchRankingSettings } from './search-ranking-settings';

const narrowScreen = '(max-width: 760px)';

@Component({
  selector: 'app-root',
  host: {
    '(document:keydown)': 'identity.onActivity($event)',
    '(document:pointerdown)': 'identity.onActivity($event)',
    '(document:visibilitychange)': 'identity.onActivity($event)',
    // Only the plain message and its retry remain when sign-in is unreachable.
    '[class.provider-unreachable]': 'identity.unreachable()',
  },
  imports: [
    HlmButton,
    HlmToaster,
    SystemBanner,
    RouterLink,
    RouterOutlet,
    NgComponentOutlet,
    NgTemplateOutlet,
    LucideBuilding2,
    LucideCalendarCheck,
    LucideFileCheck,
    LucideChevronDown,
    LucideCircleHelp,
    LucideCircleUserRound,
    LucideColumns3Cog,
    LucidePanelRightClose,
    LucidePanelRightOpen,
    LucideSettings,
    LucideListChecks,
    LucideListTree,
    LucideLogIn,
    LucideLogOut,
    LucideSearch,
    LucideShoppingCart,
    LucideTag,
    LucideX,
    BreadcrumbBar,
    ShellSidebar,
    SearchRankingSettings,
    WorkspaceGoalInput,
    WorkspaceStatus,
    AbsenceEntry,
  ],
  templateUrl: './shell.html',
})
export class Shell {
  private readonly registration = inject(SHELL_REGISTRATION);
  readonly prefs = inject(Preferences);
  protected readonly page = inject(PageCrumbs).current;
  readonly loopback = this.registration.localSetup;
  readonly simulatedWorkspace = simulatedWorkspace;
  protected readonly toasterStyle = toasterStyle;
  protected readonly toastOptions = toastOptions;
  readonly t = this.prefs.t;
  readonly api = inject(ArticleApi);
  readonly identity = inject(BrowserIdentity);
  readonly goalNavigation = inject(WorkspaceGoalNavigation);
  readonly classificationRoute = classificationRoute;
  readonly manualDraftRoute = manualDraftRoute;
  readonly supplierConfirmationRoute = supplierConfirmationRoute;
  readonly supplierPricesRoute = supplierPricesRoute;
  readonly bomRevisionRoute = bomRevisionRoute;
  readonly supplierQuoteRoute = supplierQuoteRoute;
  // Opt-in quote review needs its read grant or a complete write grant.
  readonly supplierQuotesEnabled = computed(() => {
    const permissions = this.api.grant()?.permissions ?? [];
    const config = this.identity.available();
    const all = (required: readonly string[]) =>
      required.every((permission) => permissions.includes(permission));
    return (
      config?.supplierQuoteDrafts === true &&
      (permissions.includes(supplierQuoteRead) ||
        all(supplierQuoteWrite) ||
        (config.supplierQuoteConfiguredUnits &&
          all(configuredSupplierQuoteWrite)))
    );
  });
  readonly materialShortagesRoute = materialShortagesRoute;
  readonly stockThresholdRoute = stockThresholdRoute;
  private readonly access = computed(() => ({
    ...this.registration.access,
    permissions: new Set([
      ...(this.api.grant()?.permissions ?? []).filter(
        (permission) => !permission.startsWith('platform.'),
      ),
      ...this.api.diagnosticsPermissions(),
    ]),
  }));
  readonly visible = computed(() =>
    visibleModules(this.registration.modules, this.access()),
  );
  readonly initials = computed(() => {
    const name = this.api.signedIn() ? this.api.displayName() : null;
    const words = name?.trim().split(/\s+/u).filter(Boolean) ?? [];
    const [first, ...rest] = words;
    return first
      ? (first[0] + (rest.at(-1)?.[0] ?? '')).toLocaleUpperCase()
      : null;
  });
  // Summarizes the verified grant per business area; no role names are inferred.
  readonly accessSummary = computed(() => {
    const areas: Record<string, Message> = {
      'master-data': 'masterData',
      inventory: 'warehouseWorkspace',
      manufacturing: 'manufacturing',
      procurement: 'purchaseDirectory',
      sales: 'salesModule',
      platform: 'administration',
    };
    const summary = new Map<string, boolean>();
    const permissions = [
      ...(this.api.grant()?.permissions ?? []),
      ...this.api.diagnosticsPermissions(),
    ];
    for (const permission of permissions) {
      const area = permission.split('.')[0];
      if (!(area in areas)) continue;
      const change = !/\.(read|list|search|preview)$/u.test(permission);
      summary.set(area, (summary.get(area) ?? false) || change);
    }
    return [...summary].map(([area, change]) => ({
      area,
      label: areas[area],
      change,
    }));
  });
  readonly routeData = signal<Record<string, unknown>>({});
  private readonly routePath = signal('/');
  private readonly breakpoints = inject(BreakpointObserver);
  readonly narrow = toSignal(
    this.breakpoints.observe(narrowScreen).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(narrowScreen) },
  );
  readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly scroller =
    viewChild.required<ElementRef<HTMLElement>>('scroller');
  readonly panelButton =
    viewChild<ElementRef<HTMLButtonElement>>('panelButton');
  readonly settingsButton =
    viewChild<ElementRef<HTMLButtonElement>>('settingsButton');
  readonly panelTitle = viewChild<ElementRef<HTMLElement>>('panelTitle');
  readonly current = computed(() =>
    this.visible().find((module) => module.id === this.routeData()['module']),
  );
  // The module entry with the longest route that holds this page, so
  // Kanban (/warehouses/kanban) does not also mark Warehouses.
  readonly activeEntry = computed(() => {
    const path = this.routePath();
    let best: { id: string; length: number } | undefined;
    const visit = (entries: readonly NavEntry[]) => {
      for (const entry of entries) {
        const route = entry.route;
        if (
          (path === route || path.startsWith(`${route}/`)) &&
          route.length > (best?.length ?? -1)
        )
          best = { id: entry.id, length: route.length };
        if (entry.children) visit(entry.children);
      }
    };
    for (const group of this.current()?.groups ?? []) visit(group.entries);
    return best?.id;
  });
  // Module, then the nav entries down to the active one: the route part of
  // the breadcrumb bar.
  readonly entryTrail = computed(() => {
    const module = this.current();
    if (!module) return [];
    const target = this.activeEntry();
    const find = (
      entries: readonly NavEntry[],
      path: readonly NavEntry[],
    ): readonly NavEntry[] | undefined => {
      for (const entry of entries) {
        const next = [...path, entry];
        if (entry.id === target) return next;
        const found = entry.children && find(entry.children, next);
        if (found) return found;
      }
      return undefined;
    };
    const chain = target
      ? module.groups
          .map((group) => find(group.entries, []))
          .find((found) => found)
      : undefined;
    return [
      { label: module.label, route: module.route },
      ...(chain ?? [])
        .filter((entry) => entry.route !== module.route)
        .map(({ label, route }) => ({ label, route })),
    ];
  });
  readonly contextPanel = computed(() =>
    this.registration.panels.find(
      (panel) =>
        panel.id === this.routeData()['panel'] && permits(this.access(), panel),
    ),
  );
  protected readonly directorySettings = inject(DirectoryColumns).settings;
  protected readonly pageSettings = computed(() => this.page()?.settings());
  protected readonly hasSettings = computed(
    () => !!this.pageSettings() || !!this.directorySettings().length,
  );
  protected readonly settingsLabel = computed(() =>
    !this.pageSettings() && this.directorySettings().length
      ? 'catalogColumns'
      : (this.page()?.settingsLabel() ?? 'pageSettings'),
  );
  protected readonly hasTools = computed(
    () => !!this.contextPanel() || this.hasSettings(),
  );
  protected readonly toolsVisible = computed(
    () => this.prefs.tools() === 'open',
  );
  protected readonly settingsOpen = linkedSignal({
    source: () => this.pageSettings() ?? this.directorySettings()[0],
    computation: () => false,
  });
  protected readonly helpOpen = computed(
    () => !!this.contextPanel() && this.prefs.panel() === 'open',
  );
  readonly panelOpen = computed(
    () => this.toolsVisible() && (this.settingsOpen() || this.helpOpen()),
  );
  readonly menuOpen = signal(false);
  private readonly router = inject(Router);
  readonly accessQuery = computed(() => ({
    returnTo: recordReturnTarget(
      this.router.lastSuccessfulNavigation()?.finalUrl?.toString(),
    ),
  }));
  private readonly focus = inject(FocusMonitor);
  private panelReturnTop?: number;

  constructor() {
    const currentModule = inject(CurrentModule);
    effect(() => {
      currentModule.trail.set(this.entryTrail());
    });
    // The Menu drawer exists only on phones; a wider window closes it.
    effect(() => {
      if (!this.narrow()) this.menuOpen.set(false);
    });
    // The sticky sidebar may scroll on its own when it is taller than the
    // scroll area below the header and the breadcrumb bar.
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const scroller = this.scroller().nativeElement;
      const observer = new ResizeObserver(() =>
        scroller.style.setProperty(
          '--shell-scroll-height',
          `${scroller.clientHeight}px`,
        ),
      );
      observer.observe(scroller);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // Let the callback remove the authorization code before loading config.
    if (location.pathname !== authCallbackPath)
      void this.identity.restore(
        location.pathname + location.search + location.hash,
      );
    this.router.events
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        let route = this.router.routerState.snapshot.root;
        let data = route.data;
        while (route.firstChild) {
          route = route.firstChild;
          data = { ...data, ...route.data };
        }
        this.routeData.set(data);
        this.routePath.set(
          this.router.url.split(/[?#]/u)[0].replace(/\/$/u, '') || '/',
        );
        this.menuOpen.set(false);
        this.panelReturnTop = undefined;
        const previous =
          this.router.lastSuccessfulNavigation()?.previousNavigation;
        // A section change keeps the reader on the same record. Scope and
        // record changes still move focus to main.
        const sectionChanged =
          this.narrow() &&
          data['sectionTabs'] === true &&
          previous?.finalUrl?.toString().split('#')[0] ===
            event.urlAfterRedirects.split('#')[0];
        const searchControlsChanged =
          route.routeConfig?.path === extendedSearchRoute.slice(1) &&
          previous?.finalUrl?.root.children['primary']?.segments
            .map(({ path }) => path)
            .join('/') === extendedSearchRoute.slice(1);
        if (previous && !sectionChanged && !searchControlsChanged) {
          this.focus.focusVia(this.main().nativeElement, 'program');
          this.main().nativeElement.scrollIntoView({ block: 'start' });
        }
      });
  }

  toggleRail() {
    this.prefs.rail.update((value) => (value === 'open' ? 'closed' : 'open'));
  }

  retrySignIn() {
    location.reload();
  }

  skipToContent(event: Event) {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  toggleTools() {
    if (this.toolsVisible()) {
      this.closePanel(false);
      this.prefs.tools.set('closed');
    } else this.prefs.tools.set('open');
  }

  closePanel(returnFocus = true) {
    const trigger = this.settingsOpen()
      ? this.settingsButton()
      : this.panelButton();
    this.settingsOpen.set(false);
    this.prefs.panel.set('closed');
    if (returnFocus) trigger?.nativeElement.focus({ preventScroll: true });
    const top = this.panelReturnTop;
    this.panelReturnTop = undefined;
    const scroller = this.scroller().nativeElement;
    if (top !== undefined && this.narrow() && scroller.scrollTop === 0) {
      requestAnimationFrame(() => scroller.scrollTo(0, top));
    }
  }

  togglePanel(tool: 'settings' | 'help') {
    if (tool === 'settings' ? this.settingsOpen() : this.helpOpen())
      this.closePanel();
    else {
      // On phones the panel is above the record. Focusing its title scrolls
      // the shared viewport away from the row that the reader was comparing.
      if (this.narrow() && !this.panelOpen())
        this.panelReturnTop = this.scroller().nativeElement.scrollTop;
      this.settingsOpen.set(tool === 'settings');
      this.prefs.panel.set(tool === 'help' ? 'open' : 'closed');
      requestAnimationFrame(() => this.panelTitle()?.nativeElement.focus());
    }
  }
}
