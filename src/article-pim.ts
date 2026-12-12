import type { Message } from './messages';

export const lifecycleLabels = {
  draft: 'pimDraft',
  active: 'pimActive',
  phase_out: 'pimPhaseOut',
  obsolete: 'pimObsolete',
  blocked: 'pimBlocked',
} as const satisfies Record<string, Message>;

export const standardLabels = {
  regular: 'pimRegular',
  standard_part: 'pimStandard',
  company_standard: 'pimCompanyStandard',
} as const satisfies Record<string, Message>;

export type Lifecycle = keyof typeof lifecycleLabels;
export type StandardKind = keyof typeof standardLabels;

export const lifecycles = Object.keys(lifecycleLabels) as Lifecycle[];
export const standardKinds = Object.keys(standardLabels) as StandardKind[];
