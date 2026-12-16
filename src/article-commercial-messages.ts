// Article commercial facts (erp4us#647) and the supplier lookup they use.
export const articleCommercialEn = {
  articleCommercial: 'Commercial facts',
  articleCommercialIntro:
    'Master Data keeps what kind of Article this is, its sales and purchase price and the preferred supplier.',
  articleKind: 'Article kind',
  articleKindMachine: 'Machine',
  articleKindSparePart: 'Spare part',
  articleKindBoughtInPart: 'Bought-in part',
  articleSalesPrice: 'Sales price',
  articlePurchasePrice: 'Purchase price',
  articlePricePer: 'per',
  articlePreferredSupplier: 'Preferred supplier',
  articleLeadTime: 'Lead time',
  articleLeadTimeDays: 'days',
  articleLeadTimeInput: 'Lead time in days',
  articleSupplierArticleNumber: 'Supplier article number',
  articleSupplierArticleNumberInput: 'Supplier article number (optional)',
  articleSupplierArticleNumberHelp:
    'The preferred supplier’s own number for this article, up to 64 characters. It is copied onto purchase order lines.',
  articleMinimumStock: 'Minimum stock',
  articleMinimumStockInput: 'Minimum stock in pieces (optional)',
  articleMinimumStockHelp:
    'Below this stock, Reorder in Purchasing proposes to buy up to it again. Leave empty for none.',
  articleLeadTimeHelp:
    'Whole calendar days from ordering until arrival, 0 to 365.',
  articleCommercialChanged: 'Last changed',
  articleCommercialNone:
    'Master Data reports no commercial facts for this Article.',
  articleCommercialUnreadable:
    'Master Data reported commercial facts this Workspace cannot show.',
  articleCommercialUnavailable: 'Commercial facts could not be read.',
  articleCommercialNotSet: 'Not set',
  articleSupplierRecorded: 'Supplier recorded',
  articleCommercialEdit: 'Edit commercial facts',
  articleCommercialSave: 'Save commercial facts',
  articleSalesPriceInput: 'Sales price in EUR per EA (optional)',
  articlePurchasePriceInput: 'Purchase price in EUR per EA (optional)',
  articlePriceHelp: 'Up to six decimals. Empty removes the price.',
  articlePriceKept:
    'This price uses another currency or basis and is kept as saved.',
  articleSupplierChoose: 'Choose a supplier below or keep none.',
  articleSupplierRemove: 'Remove supplier',
  articleCommercialReplaces:
    'Saving replaces all commercial facts at the revision you reviewed.',
  articleCommercialInvalid:
    'Master Data did not accept these facts. Check the prices, the supplier role and the lead time.',
  articleCommercialConflict:
    'The Article changed in the meantime. Read it again before saving.',
  articleCommercialDenied:
    'Master Data refused the change. Your permission for commercial facts may have changed.',
  articleCommercialSaved: 'Master Data saved the commercial facts.',
  supplierDiscovery: 'Supplier name or code',
  supplierFind: 'Find supplier',
  supplierRefine: 'More suppliers match. Narrow the name or code if needed.',
  supplierNone: 'No matching suppliers.',
  supplierDenied: 'Supplier lookup is denied in this organization.',
};

export const articleCommercialDe: Record<
  keyof typeof articleCommercialEn,
  string
> = {
  articleCommercial: 'Handelsdaten',
  articleCommercialIntro:
    'Die Stammdaten führen, was für ein Artikel dies ist, seinen Verkaufs- und Einkaufspreis und den bevorzugten Lieferanten.',
  articleKind: 'Artikelart',
  articleKindMachine: 'Maschine',
  articleKindSparePart: 'Ersatzteil',
  articleKindBoughtInPart: 'Zukaufteil',
  articleSalesPrice: 'Verkaufspreis',
  articlePurchasePrice: 'Einkaufspreis',
  articlePricePer: 'pro',
  articlePreferredSupplier: 'Bevorzugter Lieferant',
  articleLeadTime: 'Lieferzeit',
  articleLeadTimeDays: 'Tage',
  articleLeadTimeInput: 'Lieferzeit in Tagen',
  articleSupplierArticleNumber: 'Lieferantenartikelnummer',
  articleSupplierArticleNumberInput: 'Lieferantenartikelnummer (optional)',
  articleSupplierArticleNumberHelp:
    'Die eigene Nummer des bevorzugten Lieferanten für diesen Artikel, bis 64 Zeichen. Sie wird in Bestellpositionen übernommen.',
  articleMinimumStock: 'Mindestbestand',
  articleMinimumStockInput: 'Mindestbestand in Stück (optional)',
  articleMinimumStockHelp:
    'Unter diesem Bestand schlägt Nachbestellen im Einkauf vor, wieder bis dorthin zu kaufen. Leer lassen für keinen.',
  articleLeadTimeHelp:
    'Ganze Kalendertage von der Bestellung bis zum Eintreffen, 0 bis 365.',
  articleCommercialChanged: 'Zuletzt geändert',
  articleCommercialNone:
    'Die Stammdaten melden für diesen Artikel keine Handelsdaten.',
  articleCommercialUnreadable:
    'Die Stammdaten melden Handelsdaten, die dieser Arbeitsbereich nicht anzeigen kann.',
  articleCommercialUnavailable:
    'Die Handelsdaten konnten nicht gelesen werden.',
  articleCommercialNotSet: 'Nicht gesetzt',
  articleSupplierRecorded: 'Lieferant erfasst',
  articleCommercialEdit: 'Handelsdaten bearbeiten',
  articleCommercialSave: 'Handelsdaten speichern',
  articleSalesPriceInput: 'Verkaufspreis in EUR pro EA (optional)',
  articlePurchasePriceInput: 'Einkaufspreis in EUR pro EA (optional)',
  articlePriceHelp: 'Bis zu sechs Nachkommastellen. Leer entfernt den Preis.',
  articlePriceKept:
    'Dieser Preis nutzt eine andere Währung oder Basis und bleibt wie gespeichert.',
  articleSupplierChoose:
    'Unten einen Lieferanten wählen oder keinen festlegen.',
  articleSupplierRemove: 'Lieferanten entfernen',
  articleCommercialReplaces:
    'Speichern ersetzt alle Handelsdaten zur geprüften Revision.',
  articleCommercialInvalid:
    'Die Stammdaten haben diese Angaben nicht angenommen. Preise, Lieferantenrolle und Lieferzeit prüfen.',
  articleCommercialConflict:
    'Der Artikel wurde inzwischen geändert. Vor dem Speichern erneut lesen.',
  articleCommercialDenied:
    'Die Stammdaten haben die Änderung abgelehnt. Die Berechtigung für Handelsdaten hat sich möglicherweise geändert.',
  articleCommercialSaved: 'Die Stammdaten haben die Handelsdaten gespeichert.',
  supplierDiscovery: 'Lieferantenname oder -code',
  supplierFind: 'Lieferant suchen',
  supplierRefine:
    'Weitere Lieferanten passen. Namen oder Code bei Bedarf eingrenzen.',
  supplierNone: 'Keine passenden Lieferanten.',
  supplierDenied:
    'Die Lieferantensuche ist in dieser Organisation nicht erlaubt.',
};
