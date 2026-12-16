import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { FocusMonitor } from '@angular/cdk/a11y';
import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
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
  LucideListChecks,
  LucideListTree,
  LucideLogIn,
  LucideLogOut,
  LucidePanelLeftClose,
  LucidePanelLeftOpen,
  LucideSearch,
  LucideShoppingCart,
  LucideTag,
  LucideX,
} from '@lucide/angular';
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
import { SystemBanner } from './system-banner';
import { recordReturnTarget } from './record-links';
import { extendedSearchRoute } from './workspace-search-state';
import { simulatedWorkspace } from './loopback-profile';
import { LayoutPreview } from './layout-preview';
import { ShellSidebar } from './shell-sidebar';

const narrowScreen = '(max-width: 760px)';

@Component({
  selector: 'app-root',
  host: {
    '(document:keydown)': 'identity.onActivity($event)',
    '(document:pointerdown)': 'identity.onActivity($event)',
  },
  imports: [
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
    LucideListChecks,
    LucideListTree,
    LucideLogIn,
    LucideLogOut,
    LucidePanelLeftClose,
    LucidePanelLeftOpen,
    LucideSearch,
    LucideShoppingCart,
    LucideTag,
    LucideX,
    ShellSidebar,
    WorkspaceGoalInput,
    WorkspaceStatus,
  ],
  templateUrl: './shell.html',
})
export class Shell {
  private readonly registration = inject(SHELL_REGISTRATION);
  readonly prefs = inject(Preferences);
  readonly layout = inject(LayoutPreview);
  readonly loopback = this.registration.localSetup;
  readonly simulatedWorkspace = simulatedWorkspace;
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
  readonly visible = computed(() =>
    visibleModules(this.registration.modules, {
      ...this.registration.access,
      permissions: new Set([
        ...(this.api.grant()?.permissions ?? []).filter(
          (permission) => !permission.startsWith('platform.'),
        ),
        ...this.api.diagnosticsPermissions(),
      ]),
    }),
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
  private readonly mobileNav = signal(false);
  private readonly narrow = toSignal(
    this.breakpoints.observe(narrowScreen).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(narrowScreen) },
  );
  readonly secondaryOpen = computed(() =>
    this.narrow() ? this.mobileNav() : this.prefs.secondary() === 'open',
  );
  readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  readonly panelButton =
    viewChild<ElementRef<HTMLButtonElement>>('panelButton');
  readonly panelTitle = viewChild<ElementRef<HTMLElement>>('panelTitle');
  readonly secondaryNav = viewChild<ElementRef<HTMLElement>>('secondaryNav');
  readonly secondaryToggle =
    viewChild<ElementRef<HTMLButtonElement>>('secondaryToggle');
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
  // the full breadcrumb in layout preview B.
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
        panel.id === this.routeData()['panel'] &&
        permits(this.registration.access, panel),
    ),
  );
  readonly panelOpen = computed(
    () => Boolean(this.contextPanel()) && this.prefs.panel() === 'open',
  );
  readonly groups = signal<ReadonlySet<string>>(new Set());
  readonly menuOpen = signal(false);
  private readonly url = signal('');
  // Flattened module entries for the compact select on narrow screens.
  readonly moduleEntries = computed(() => {
    const rows: { label: Message; route: string; depth: number }[] = [];
    const walk = (
      entries: readonly {
        label: Message;
        route: string;
        children?: readonly unknown[];
      }[],
      depth: number,
    ) => {
      for (const entry of entries) {
        rows.push({ label: entry.label, route: entry.route, depth });
        if (entry.children?.length)
          walk(entry.children as typeof entries, depth + 1);
      }
    };
    for (const group of this.current()?.groups ?? []) walk(group.entries, 0);
    return rows;
  });
  readonly activeRoute = computed(() => {
    const path = this.url().split(/[?#]/u)[0];
    return this.moduleEntries()
      .map(({ route }) => route)
      .filter((route) => path === route || path.startsWith(route + '/'))
      .sort((a, b) => b.length - a.length)[0];
  });
  private readonly router = inject(Router);
  readonly accessQuery = computed(() => ({
    returnTo: recordReturnTarget(
      this.router.lastSuccessfulNavigation()?.finalUrl?.toString(),
    ),
  }));
  private readonly focus = inject(FocusMonitor);

  constructor() {
    const currentModule = inject(CurrentModule);
    effect(() => {
      const module = this.current();
      currentModule.crumb.set(
        module && module.route !== this.routePath()
          ? { label: module.label, route: module.route }
          : undefined,
      );
      currentModule.trail.set(this.entryTrail());
    });
    // Let the callback remove the authorization code before loading config.
    if (location.pathname !== authCallbackPath)
      void this.identity.restore(
        location.pathname + location.search + location.hash,
      );
    this.router.events
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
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
        this.mobileNav.set(false);
        this.menuOpen.set(false);
        this.url.set(this.router.url);
        this.layout.read(this.router.url.split('?')[1] ?? '');
        const previous =
          this.router.lastSuccessfulNavigation()?.previousNavigation;
        const searchControlsChanged =
          route.routeConfig?.path === extendedSearchRoute.slice(1) &&
          previous?.finalUrl?.root.children['primary']?.segments
            .map(({ path }) => path)
            .join('/') === extendedSearchRoute.slice(1);
        if (previous && !searchControlsChanged) {
          this.focus.focusVia(this.main().nativeElement, 'program');
          this.main().nativeElement.scrollIntoView({ block: 'start' });
        }
      });
  }

  toggleNavigation() {
    this.setNavigation(!this.secondaryOpen());
    if (this.secondaryOpen())
      requestAnimationFrame(() =>
        this.secondaryNav()?.nativeElement.querySelector('button')?.focus(),
      );
  }

  private setNavigation(open: boolean) {
    if (this.narrow()) this.mobileNav.set(open);
    else this.prefs.secondary.set(open ? 'open' : 'closed');
  }

  openEntry(route: string) {
    if (route) void this.router.navigateByUrl(route);
  }

  toggleRail() {
    this.prefs.rail.update((value) => (value === 'open' ? 'closed' : 'open'));
  }

  skipToContent(event: Event) {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  toggleGroup(id: string) {
    this.groups.update((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  closePanel() {
    this.prefs.panel.set('closed');
    this.panelButton()?.nativeElement.focus();
  }

  togglePanel() {
    if (this.panelOpen()) this.closePanel();
    else {
      this.prefs.panel.set('open');
      requestAnimationFrame(() => this.panelTitle()?.nativeElement.focus());
    }
  }

  closeNavigation(event: Event) {
    event.preventDefault();
    this.setNavigation(false);
    this.secondaryToggle()?.nativeElement.focus();
  }
}
