// Shared presentation for owner-reported administration values. Formatting
// never derives, sums or rounds away the reported value: bytes keep the exact
// count next to the readable size.

export interface ObservedTime {
  readonly iso: string;
  readonly label: string;
}

export function observedTime(locale: string, ms: number): ObservedTime {
  return {
    iso: new Date(ms).toISOString(),
    label: new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(ms),
  };
}

export function formatCount(locale: string, value: number): string {
  return new Intl.NumberFormat(locale).format(value);
}

const BYTE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];

export function formatBytes(locale: string, bytes: number): string {
  const exact = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'byte',
    unitDisplay: 'long',
  }).format(bytes);
  const exponent = Math.min(
    BYTE_UNITS.length - 1,
    bytes > 0 ? Math.floor(Math.log10(bytes) / 3) : 0,
  );
  if (exponent === 0) return exact;
  const readable = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: BYTE_UNITS[exponent],
    maximumFractionDigits: 1,
  }).format(bytes / 1000 ** exponent);
  return `${readable} (${exact})`;
}

// Long translated labels must not squeeze values on narrow screens. Tables keep
// whole words and scroll horizontally in TableScroll instead.
export const ADMINISTRATION_DETAILS_STYLE = `
  .entity-details {
    grid-template-columns: fit-content(40%) minmax(0, 1fr);
    overflow-wrap: anywhere;
  }
  .workspace-table :is(th, td) {
    overflow-wrap: normal;
  }
  erp-status-label {
    white-space: nowrap;
  }
`;
