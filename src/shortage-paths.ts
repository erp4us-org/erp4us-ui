import { Component, computed, inject, input } from '@angular/core';
import type { Assembly } from './material-shortages-api';
import { Preferences } from './preferences';

interface AssemblyBranch extends Assembly {
  kind: 'assembly';
  initiallyOpen: boolean;
  children: PathEntry[];
}

type PathEntry = AssemblyBranch | { kind: 'leaf'; sku: string };

@Component({
  selector: 'li[erpShortagePathEntry]',
  template: `
    @let node = entry();
    @if (node.kind === 'assembly') {
      <details [open]="node.initiallyOpen">
        <summary>{{ node.sku }} / {{ node.revision }}</summary>
        <ul role="list">
          @for (child of node.children; track child) {
            <li erpShortagePathEntry [entry]="child"></li>
          }
        </ul>
      </details>
    } @else {
      <p>{{ t()('shortagesLeaf') }}: {{ node.sku }}</p>
    }
  `,
  styles: `
    summary {
      cursor: pointer;
      font-weight: 600;
      padding-block: var(--space-1);
    }
    ul {
      list-style: none;
      padding-inline-start: var(--space-2);
      border-inline-start: var(--border-width) solid var(--edge-strong);
    }
    p {
      margin: 0;
      padding-block: var(--space-1);
    }
  `,
})
class ShortagePathEntry {
  readonly entry = input.required<PathEntry>();
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-shortage-paths',
  imports: [ShortagePathEntry],
  template: `
    @let paths = structure();
    <p class="path-title">{{ t()('shortagesPaths') }}</p>
    @if (paths.linear.length > 1) {
      <p class="shared">{{ t()('shortagesShared') }}</p>
    }
    <ul class="hierarchy" role="list" [attr.aria-label]="t()('shortagesPaths')">
      @for (root of paths.roots; track root) {
        <li erpShortagePathEntry [entry]="root"></li>
      }
    </ul>
    <details class="linear">
      <summary>{{ t()('shortagesLinear') }} · {{ sku() }}</summary>
      <ol [attr.aria-label]="t()('shortagesLinear')">
        @for (path of paths.linear; track path) {
          <li>
            <ol>
              @for (assembly of path; track $index) {
                <li>{{ assembly.sku }} / {{ assembly.revision }}</li>
              }
              <li>{{ sku() }}</li>
            </ol>
          </li>
        }
      </ol>
    </details>
  `,
  styles: `
    :host {
      display: block;
    }
    .path-title {
      font-weight: 600;
    }
    .path-title,
    .shared {
      margin-block: var(--space-2);
    }
    .shared {
      color: var(--muted);
    }
    .hierarchy {
      list-style: none;
      margin-block: var(--space-2);
      padding: var(--space-1) var(--space-2);
      border-radius: var(--radius-sm);
      background: var(--bg);
    }
    .linear summary {
      cursor: pointer;
      font-weight: 600;
      padding-block: var(--space-2);
    }
    .linear ol {
      padding-inline-start: var(--space-5);
    }
    .linear ol ol {
      margin-block-end: var(--space-2);
    }
  `,
})
export class ShortagePaths {
  readonly sku = input.required<string>();
  readonly paths = input.required<readonly (readonly Assembly[])[]>();
  protected readonly t = inject(Preferences).t;
  protected readonly structure = computed(() => {
    const roots: PathEntry[] = [];
    const linear: (readonly Assembly[])[] = [];
    for (const path of this.paths()) {
      let siblings = roots;
      for (const assembly of path) {
        // Share prefixes only; matching assemblies under other parents stay distinct.
        let branch = siblings.find(
          (entry): entry is AssemblyBranch =>
            entry.kind === 'assembly' &&
            entry.sku === assembly.sku &&
            entry.revision === assembly.revision,
        );
        if (!branch) {
          branch = {
            kind: 'assembly',
            ...assembly,
            initiallyOpen: linear.length === 0,
            children: [],
          };
          siblings.push(branch);
        }
        siblings = branch.children;
      }
      if (siblings.some((entry) => entry.kind === 'leaf')) continue;
      siblings.push({ kind: 'leaf', sku: this.sku() });
      linear.push(path);
    }
    return { roots, linear };
  });
}
