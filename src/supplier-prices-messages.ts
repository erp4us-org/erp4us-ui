export const supplierPricesEn = {
  supplierPricesGoal: 'Preview supplier prices',
  supplierPricesEntry: 'Supplier price-list preview',
  supplierPricesIntro:
    'Review a supplier’s proposed prices before taking them into account. Current catalogue prices are unknown. This preview does not save or approve changes.',
  supplierPricesDisabled: 'Supplier price-list preview is not enabled.',
  supplierPricesDenied:
    'You do not have access to this preview in the selected organization.',
  supplierPricesInput: 'Choose a supplier and provide CSV',
  supplierPricesChoose: 'Choose a supplier',
  supplierPricesSuppliersLoading: 'Loading suppliers …',
  supplierPricesSuppliersFailed: 'The supplier list is unavailable. Try again.',
  supplierPricesEmpty: 'No suppliers on this page.',
  supplierPricesFirstPage: 'First supplier page',
  supplierPricesRetry: 'Retry supplier list',
  supplierPricesCsv: 'Price-list CSV',
  supplierPricesInputError:
    'Check the CSV header, row count and total request size.',
  supplierPricesFormat:
    'Use the exact header below and 1–20 unquoted data rows. The request, including its JSON wrapper, must fit in {bytes} UTF-8 bytes.',
  supplierPricesSubmit: 'Preview CSV',
  supplierPricesLoading: 'Checking supplier prices …',
  supplierPricesReady: 'Preview ready. No current prices were verified.',
  supplierPricesFailed: 'The price preview is unavailable. Try again.',
  supplierPricesScopeChanged:
    'The access context changed. Choose a supplier and enter CSV again.',
  supplierPricesResults: 'Source rows and preview outcomes',
  supplierPricesLine: 'CSV line',
  supplierPricesSource: 'Source row',
  supplierPricesProposal: 'Proposed price and date',
  supplierPricesOutcome: 'Outcome',
  supplierPricesArticle: 'Mapped article ID',
  supplierPricesUnknown: 'Mapping found; current price unknown',
  supplierPricesDuplicate: 'Duplicate row',
  supplierPricesConflict: 'Conflicting rows',
  supplierPricesInvalid: 'Invalid row',
  supplierPricesUnavailable: 'Mapping lookup unavailable',
  supplierPricesNotFound: 'No supplier item mapping',
  supplierPricesColumns: 'Unexpected columns',
  supplierPricesItem: 'Invalid supplier item ID',
  supplierPricesPrice: 'Invalid price',
  supplierPricesCurrency: 'Invalid currency code',
  supplierPricesUnit: 'Invalid unit code',
  supplierPricesDate: 'Invalid effective date',
  supplierBinding: 'Bind supplier items to articles',
  supplierBindingIntro:
    'Enter the article no. for each unmapped supplier item and check it. Recording a binding is permanent: it cannot be changed or removed here.',
  supplierBindingLimit:
    'Only the first 20 unmapped items are shown; bind them first.',
  supplierBindingCaption: 'Unmapped supplier items',
  supplierBindingItem: 'Supplier item',
  supplierBindingSku: 'Article no.',
  supplierBindingArticle: 'Article',
  supplierBindingCheck: 'Check articles',
  supplierBindingRecord: 'Record bindings',
  supplierBindingNoSku: 'Enter at least one article no.',
  supplierBindingNoArticle: 'No article with this article no.',
  supplierBindingArticleDenied: 'Article read denied',
  supplierBindingSkuInvalid: 'Invalid article no.',
  supplierBindingArticleUnavailable: 'Article could not be read',
  supplierBindingRecorded: 'Bindings recorded.',
  supplierBindingReread:
    'Bindings recorded. The preview was read again with the current bindings.',
  supplierBindingConflict:
    'Master data rejected the batch: an item or article is already bound differently. Nothing was recorded.',
  supplierBindingRejected: 'Master data rejected the bindings as invalid.',
  supplierBindingNotFound:
    'The supplier or an article is not available in this organization.',
  supplierBindingDenied: 'You may not record supplier catalogue bindings here.',
  supplierBindingUnavailable:
    'Master data could not be reached. Check again; identical retries do not write twice.',
};

export const supplierPricesDe: typeof supplierPricesEn = {
  supplierPricesGoal: 'Lieferantenpreise prüfen',
  supplierPricesEntry: 'Vorschau für Lieferantenpreislisten',
  supplierPricesIntro:
    'Prüfe die vorgeschlagenen Preise eines Lieferanten. Aktuelle Katalogpreise sind unbekannt. Die Vorschau speichert keine Änderungen und erteilt keine Freigabe.',
  supplierPricesDisabled:
    'Die Vorschau für Lieferantenpreislisten ist nicht aktiviert.',
  supplierPricesDenied:
    'Du hast in der ausgewählten Organisation keinen Zugriff auf diese Vorschau.',
  supplierPricesInput: 'Lieferanten auswählen und CSV eingeben',
  supplierPricesChoose: 'Lieferanten auswählen',
  supplierPricesSuppliersLoading: 'Lieferanten werden geladen …',
  supplierPricesSuppliersFailed:
    'Die Lieferantenliste ist nicht verfügbar. Versuche es erneut.',
  supplierPricesEmpty: 'Auf dieser Seite sind keine Lieferanten vorhanden.',
  supplierPricesFirstPage: 'Erste Lieferantenseite',
  supplierPricesRetry: 'Lieferanten erneut laden',
  supplierPricesCsv: 'Preislisten-CSV',
  supplierPricesInputError:
    'Prüfe die Kopfzeile, die Zeilenanzahl und die Gesamtgröße der Anfrage.',
  supplierPricesFormat:
    'Nutze genau diese Kopfzeile und 1–20 Datenzeilen ohne Anführungszeichen. Die Anfrage einschließlich JSON-Struktur darf höchstens {bytes} UTF-8-Bytes umfassen.',
  supplierPricesSubmit: 'CSV-Vorschau anzeigen',
  supplierPricesLoading: 'Lieferantenpreise werden geprüft …',
  supplierPricesReady:
    'Vorschau verfügbar. Aktuelle Preise wurden nicht überprüft.',
  supplierPricesFailed:
    'Die Preisvorschau ist nicht verfügbar. Versuche es erneut.',
  supplierPricesScopeChanged:
    'Der Zugriffskontext hat sich geändert. Wähle den Lieferanten und gib die CSV erneut ein.',
  supplierPricesResults: 'Quellzeilen und Vorschauergebnisse',
  supplierPricesLine: 'CSV-Zeile',
  supplierPricesSource: 'Quellzeile',
  supplierPricesProposal: 'Preisvorschlag und Gültigkeitsdatum',
  supplierPricesOutcome: 'Ergebnis',
  supplierPricesArticle: 'Zugeordnete Artikel-ID',
  supplierPricesUnknown: 'Zuordnung gefunden; aktueller Preis unbekannt',
  supplierPricesDuplicate: 'Doppelte Zeile',
  supplierPricesConflict: 'Widersprüchliche Zeilen',
  supplierPricesInvalid: 'Ungültige Zeile',
  supplierPricesUnavailable: 'Zuordnung kann derzeit nicht geprüft werden',
  supplierPricesNotFound: 'Keine Zuordnung zum Lieferantenartikel',
  supplierPricesColumns: 'Unerwartete Spalten',
  supplierPricesItem: 'Ungültige Lieferantenartikel-ID',
  supplierPricesPrice: 'Ungültiger Preis',
  supplierPricesCurrency: 'Ungültiger Währungscode',
  supplierPricesUnit: 'Ungültiger Einheitencode',
  supplierPricesDate: 'Ungültiges Gültigkeitsdatum',
  supplierBinding: 'Lieferantenartikel Artikeln zuordnen',
  supplierBindingIntro:
    'Gib für jeden nicht zugeordneten Lieferantenartikel die Artikelnummer ein und prüfe sie. Eine Zuordnung ist dauerhaft: Sie kann hier weder geändert noch entfernt werden.',
  supplierBindingLimit:
    'Es werden nur die ersten 20 nicht zugeordneten Artikel gezeigt; ordne sie zuerst zu.',
  supplierBindingCaption: 'Nicht zugeordnete Lieferantenartikel',
  supplierBindingItem: 'Lieferantenartikel',
  supplierBindingSku: 'Artikelnummer',
  supplierBindingArticle: 'Artikel',
  supplierBindingCheck: 'Artikel prüfen',
  supplierBindingRecord: 'Zuordnungen speichern',
  supplierBindingNoSku: 'Gib mindestens eine Artikelnummer ein.',
  supplierBindingNoArticle: 'Kein Artikel mit dieser Artikelnummer',
  supplierBindingArticleDenied: 'Lesen des Artikels verweigert',
  supplierBindingSkuInvalid: 'Ungültige Artikelnummer',
  supplierBindingArticleUnavailable: 'Artikel konnte nicht gelesen werden',
  supplierBindingRecorded: 'Zuordnungen gespeichert.',
  supplierBindingReread:
    'Zuordnungen gespeichert. Die Vorschau wurde mit den aktuellen Zuordnungen neu gelesen.',
  supplierBindingConflict:
    'Die Stammdaten haben den Stapel abgelehnt: Ein Artikel ist bereits anders zugeordnet. Es wurde nichts gespeichert.',
  supplierBindingRejected:
    'Die Stammdaten haben die Zuordnungen als ungültig abgelehnt.',
  supplierBindingNotFound:
    'Der Lieferant oder ein Artikel ist in dieser Organisation nicht verfügbar.',
  supplierBindingDenied:
    'Du darfst hier keine Lieferantenkatalog-Zuordnungen speichern.',
  supplierBindingUnavailable:
    'Die Stammdaten sind nicht erreichbar. Prüfe erneut; identische Wiederholungen schreiben nicht doppelt.',
};
