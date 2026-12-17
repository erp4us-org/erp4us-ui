import { Component, computed, inject, linkedSignal } from '@angular/core';
import { LucideRefreshCw, LucideSave } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { Preferences } from './preferences';
import { SearchRanking } from './search-ranking';

@Component({
  selector: 'erp-search-ranking-settings',
  imports: [HlmButton, HlmNativeSelectImports, LucideRefreshCw, LucideSave],
  template: `
    @if (session(); as ranking) {
      @if (ranking.value(); as setting) {
        <label for="ranking-cadence">{{ t()('rankingCadence') }}</label>
        <hlm-native-select
          selectId="ranking-cadence"
          class="block w-full"
          selectClass="max-[761px]:min-h-[44px]"
          [disabled]="ranking.busy()"
          [value]="choice()"
          (valueChange)="choose($event)"
        >
          <option hlmNativeSelectOption value="off">
            {{ t()('rankingOff') }}
          </option>
          <option hlmNativeSelectOption value="daily">
            {{ t()('rankingDaily') }}
          </option>
          <option hlmNativeSelectOption value="weekly">
            {{ t()('rankingWeekly') }}
          </option>
        </hlm-native-select>
        <small>{{ t()('rankingHelp') }}</small>
        @if (choice() !== setting.cadence) {
          <button
            type="button"
            hlmBtn
            variant="outline"
            size="sm"
            [disabled]="ranking.busy()"
            (click)="ranking.load(choice())"
          >
            <svg lucideSave aria-hidden="true"></svg>{{ t()('rankingSave') }}
          </button>
        } @else if (setting.state !== 'off') {
          <small role="status">{{
            t()(
              setting.state === 'ready'
                ? 'rankingReady'
                : setting.state === 'pending'
                  ? 'rankingPending'
                  : 'rankingLocal'
            )
          }}</small>
        }
      } @else if (ranking.error(); as error) {
        <small role="alert">{{ t()(error) }}</small>
        <button
          type="button"
          hlmBtn
          variant="outline"
          size="sm"
          (click)="ranking.load()"
        >
          <svg lucideRefreshCw aria-hidden="true"></svg
          >{{ t()('rankingRetry') }}
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-1);
      margin-block-end: var(--space-2);
    }
    small {
      color: var(--muted);
      line-height: 1.4;
    }
    button {
      justify-self: start;
    }
  `,
})
export class SearchRankingSettings {
  protected readonly t = inject(Preferences).t;
  protected readonly session = inject(SearchRanking).session;
  private readonly saved = computed(() => this.session()?.value()?.cadence);
  protected readonly choice = linkedSignal(() => {
    this.session();
    return this.saved() ?? 'off';
  });
  protected choose(value: string | null | undefined) {
    if (value === 'daily' || value === 'weekly' || value === 'off')
      this.choice.set(value);
  }
}
