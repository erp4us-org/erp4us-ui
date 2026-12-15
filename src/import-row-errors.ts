import type { ImportKind } from './master-data-import-api';
import type { Message } from './messages';

// Master Data and Inventory explain a rejected row in English and name
// spreadsheet columns by their template names (`code: 1-32 letters…`). The
// page says the same in the person's language with the business name of the
// column; an explanation not listed here is shown as the owner wrote it.

const columns: Record<string, Message> = {
  code: 'importColumnCode',
  name: 'importColumnName',
  roles: 'importColumnRoles',
  contact: 'importColumnContact',
  street: 'importColumnStreet',
  postal_code: 'importColumnPostalCode',
  city: 'importColumnCity',
  country: 'importColumnCountry',
  payment_days: 'importColumnPaymentDays',
  currency: 'importColumnCurrency',
  language: 'importColumnLanguage',
  sku: 'sku',
  kind: 'importColumnKind',
  unit: 'importColumnUnit',
  sales_price: 'importColumnSalesPrice',
  purchase_price: 'importColumnPurchasePrice',
  price_per: 'importColumnPricePer',
  supplier_code: 'importColumnSupplier',
  lead_time_days: 'importColumnLeadTime',
};

type Translate = (message: Message) => string;
type Rule = [RegExp, (match: RegExpMatchArray, t: Translate) => string];

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
const column = (name: string, t: Translate) =>
  columns[name] ? t(columns[name]) : name;
const say =
  (
    message: Message,
    values: (match: RegExpMatchArray) => object = () => ({}),
  ) =>
  (match: RegExpMatchArray, t: Translate) =>
    fill(t(message), values(match) as Record<string, string>);

const rules: Rule[] = [
  [
    /^Repeats (.+) of row (\d+)$/,
    say('importErrorRepeat', ([, key, row]) => ({ key, row })),
  ],
  [/^code: /, say('importErrorCode')],
  [/^sku: /, say('importErrorSku')],
  [/^name: /, say('importErrorName')],
  [/^roles: /, say('importErrorRoles')],
  [/^kind: /, say('importErrorKind')],
  [/^price_per and unit: /, say('importErrorPricePer')],
  [
    /^(sales_price|purchase_price): /,
    (match, t) =>
      fill(t('importErrorPrice'), { column: column(match[1] ?? '', t) }),
  ],
  [
    /^supplier_code: (.+) is not a supplier of this company$/,
    say('importErrorSupplier', ([, code]) => ({ code })),
  ],
  [
    /^(payment_days|lead_time_days): whole days/,
    (match, t) =>
      fill(t('importErrorDays'), { column: column(match[1] ?? '', t) }),
  ],
  [
    /^Give supplier_code and lead_time_days together/,
    say('importErrorSupplierPair'),
  ],
  [
    /^Fill in all of .+; missing (.+)$/,
    (match, t) =>
      fill(t('importErrorProfile'), {
        columns: (match[1] ?? '')
          .split(', ')
          .map((name) => column(name, t))
          .join(', '),
      }),
  ],
  [/^Address: /, say('importErrorAddress')],
  [/^contact up to 120 characters/, say('importErrorContact')],
  [/changed meanwhile; import the file again$/, say('importErrorMeanwhile')],
  [
    /registered meanwhile; import the file again$/,
    say('importErrorRegistered'),
  ],
  [
    /^The preferred supplier is no longer a supplier$/,
    say('importErrorNoSupplier'),
  ],
  [
    /^Set the kind to import prices or a supplier$/,
    say('importErrorNeedsKind'),
  ],
  [/^Master Data (could not save|refused)/, say('importErrorNotSaved')],
  // Inventory stock rows.
  [/^The SKU is missing$/, say('stockErrorSkuMissing')],
  [/^(.+) is not a valid SKU$/, say('stockErrorSku', ([, sku]) => ({ sku }))],
  [/^The product revision is not valid$/, say('stockErrorRevision')],
  [/^The quantity is missing$/, say('stockErrorQuantityMissing')],
  [
    /^The quantity (.*) is not a whole number/,
    say('stockErrorQuantity', ([, value]) => ({ value })),
  ],
  [/^The reason is longer than/, say('stockErrorReason')],
  [/^Reserved pieces held by warehouse work/, say('stockErrorHeld')],
  [/^The stock changed since the check/, say('stockErrorChanged')],
];

/** The row's explanation in the person's words. A missing customer/supplier
 * number or SKU (the row has no key) gets its own sentence. */
export function rowError(
  error: string,
  key: string,
  kind: ImportKind,
  t: Translate,
): string {
  if (!key && /^(code|sku): /.test(error))
    return t(
      kind === 'partners' ? 'importErrorCodeMissing' : 'stockErrorSkuMissing',
    );
  for (const [pattern, text] of rules) {
    const match = error.match(pattern);
    if (match) return text(match, t);
  }
  return error;
}
