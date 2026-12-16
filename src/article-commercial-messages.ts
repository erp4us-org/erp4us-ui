// Article commercial facts (erp4us#647) and the supplier lookup they use.
export const articleCommercialEn = {
  articleCommercial: 'Prices and supplier',
  articleCommercialIntro:
    'What kind of article this is, its sales and purchase price and the preferred supplier.',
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
  articleSerialNumbered: 'Serial numbers',
  articleSerialNumberedYes: 'One per unit, entered at shipment',
  articleSerialNumberedNo: 'No',
  articleSerialNumberedHelp:
    'Each unit ships with its own serial number. The warehouse enters it when shipping, and the delivery note lists it.',
  articleCommercialChanged: 'Last changed',
  articleCommercialNone: 'Prices and preferred supplier are not set yet.',
  articleCommercialUnreadable:
    'Some prices or supplier details cannot be shown here.',
  articleCommercialUnavailable: 'Commercial facts could not be read.',
  articleCommercialNotSet: 'Not set',
  articleSupplierRecorded: 'Supplier recorded',
  articleCommercialEdit: 'Edit prices and supplier',
  articleCommercialSave: 'Save prices and supplier',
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
    'These details were not accepted. Check the prices, the supplier and the lead time.',
  articleCommercialConflict:
    'The article changed in the meantime. Open it again before saving.',
  articleCommercialDenied:
    'The change was refused. You may no longer be allowed to change prices.',
  articleCommercialSaved: 'Prices and supplier saved.',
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
  articleCommercial: 'Preise und Lieferant',
  articleCommercialIntro:
    'Art des Artikels, Verkaufs- und Einkaufspreis und bevorzugter Lieferant.',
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
  articleSerialNumbered: 'Seriennummernpflichtig',
  articleSerialNumberedYes: 'Eine je Stück, beim Versand erfasst',
  articleSerialNumberedNo: 'Nein',
  articleSerialNumberedHelp:
    'Jedes Stück wird mit eigener Seriennummer versandt. Das Lager erfasst sie beim Versand, der Lieferschein führt sie auf.',
  articleCommercialChanged: 'Zuletzt geändert',
  articleCommercialNone:
    'Preise und bevorzugter Lieferant sind noch nicht festgelegt.',
  articleCommercialUnreadable:
    'Einige Preise oder Lieferantenangaben können hier nicht angezeigt werden.',
  articleCommercialUnavailable:
    'Die Handelsdaten konnten nicht gelesen werden.',
  articleCommercialNotSet: 'Nicht gesetzt',
  articleSupplierRecorded: 'Lieferant erfasst',
  articleCommercialEdit: 'Preise und Lieferant bearbeiten',
  articleCommercialSave: 'Preise und Lieferant speichern',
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
    'Diese Angaben wurden nicht angenommen. Prüfen Sie Preise, Lieferant und Lieferzeit.',
  articleCommercialConflict:
    'Der Artikel wurde inzwischen geändert. Öffnen Sie ihn erneut, bevor Sie speichern.',
  articleCommercialDenied:
    'Die Änderung wurde abgelehnt. Möglicherweise dürfen Sie Preise nicht mehr ändern.',
  articleCommercialSaved: 'Preise und Lieferant gespeichert.',
  supplierDiscovery: 'Lieferantenname oder -code',
  supplierFind: 'Lieferant suchen',
  supplierRefine:
    'Weitere Lieferanten passen. Namen oder Code bei Bedarf eingrenzen.',
  supplierNone: 'Keine passenden Lieferanten.',
  supplierDenied:
    'Die Lieferantensuche ist in dieser Organisation nicht erlaubt.',
};
