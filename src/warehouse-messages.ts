import type { Movement } from './warehouse-api';

export const warehouseEn = {
  warehouseWorkspace: 'Warehouses',
  warehouseIntro:
    'Choose your company and organization in the header, then open a warehouse to check its layout, stock and postings.',
  warehouseSignIn:
    'Sign in through Workspace access to read warehouses in your verified scope.',
  warehouseCatalog: 'Warehouse catalog',
  warehousePrefix: 'Start of warehouse code',
  warehouseSearch: 'Find by code prefix',
  warehouseFilter: 'Filter this page by name or code',
  warehouseEmpty: 'No warehouse layouts in this selection.',
  warehouseNoMatch: 'No matching warehouse on this page.',
  warehouseExactId: 'Known Inventory warehouse UUID',
  warehouseId: 'Warehouse ID',
  warehouseNoCatalogGrant:
    'Your scope does not grant catalog access. Open a known warehouse directly.',
  warehouseOpen: 'Open warehouse',
  warehouseLegacy:
    'This Inventory owner does not expose the warehouse catalog. The older stock threshold, where enabled, is a separate read.',
  warehouseNoLayout:
    'No layout was returned for this warehouse. It may be unconfigured, or this owner may not support layouts.',
  warehouseMissing:
    'Inventory did not return this resource. The reference may be missing or the owner may not support this operation.',
  warehouseReadFailed:
    'Inventory returned no usable result. Refresh Inventory to try the read again.',
  warehouseInvalid:
    'Check the identifiers and fields. Use an uppercase code and enter names without surrounding whitespace.',
  warehouseConflict:
    'Inventory reported a conflict, such as a changed layout revision, duplicate code or ineligible stock or location. Review the refreshed evidence before trying a new change.',
  warehouseStale:
    'The layout changed while loading its locations. Refresh Inventory before editing or moving stock.',
  warehouseRefresh: 'Refresh Inventory',
  warehouseNext: 'Next page',
  warehousePrevious: 'Previous page',
  warehouseCreate: 'Create or adopt warehouse',
  warehouseEdit: 'Edit warehouse',
  warehouseEditLocation: 'Edit location',
  warehouseAddLocation: 'Add location',
  warehouseCode: 'Code',
  warehouseName: 'Name',
  warehouseActive: 'Active',
  warehouseInactive: 'Inactive',
  warehouseAdoptId: 'Existing warehouse UUID (optional)',
  warehouseAdoptHint:
    'Leave the UUID blank to create a warehouse. Enter an existing scoped Inventory UUID to adopt it. GENERAL starts without stock; adoption does not place stock.',
  warehouseAdopted: 'Linked to existing Inventory warehouse',
  warehouseParent: 'Parent location',
  warehouseRoot: 'Top level',
  warehouseLayout: 'Layout and locations',
  warehouseLayoutRevision: 'Layout revision',
  warehouseSave: 'Save layout change',
  warehouseSaved:
    'Inventory saved the layout change and returned it on readback.',
  warehouseLayoutUnconfirmed:
    'The layout change could not be confirmed. Inspect the refreshed record by code or ID before making another change.',
  warehouseCancel: 'Cancel',
  warehouseStock: 'Recorded stock',
  warehouseStockMeaning:
    'Only free stock in the unlocated pool is eligible for legacy allocation. Located free stock is outside that pool. Expected receipts are excluded.',
  warehouseSku: 'Exact item SKU',
  warehouseLocation: 'Location',
  warehouseAllLocations: 'Entire warehouse',
  warehousePool: 'Unlocated warehouse pool',
  warehouseFree: 'Free',
  warehouseTotal: 'Warehouse total',
  warehouseReadStock: 'Read stock',
  warehouseStockMissing:
    'No stock evidence was returned for this reference. The warehouse or item may be unknown, or this owner may not support stock reads.',
  warehouseNoBalance:
    'No balance evidence for this selection. The quantities are unknown.',
  warehouseJournal: 'Movement journal',
  warehouseJournalMeaning:
    'Posted movements only, newest first. Internal moves show the quantity moved and zero warehouse change. The journal does not reconstruct holds or availability.',
  warehouseNoMovements: 'No posted movements on this page.',
  warehouseOpening: 'Opening balance',
  warehouseReceipt: 'Purchase receipt',
  warehouseProduction: 'Production posting',
  warehouseDispatch: 'Dispatch posting',
  warehousePlacement: 'Placement',
  warehouseTransfer: 'Transfer between locations',
  warehouseReverse: 'Reverse the full transfer',
  warehouseActor: 'Recorded actor',
  warehouseDelta: 'Warehouse change',
  warehouseSource: 'From',
  warehouseDestination: 'To',
  warehouseNoEndpoint: 'No warehouse endpoint',
  warehouseMovementId: 'Movement ID',
  warehouseReceiptId: 'Receipt ID',
  warehousePlanId: 'Plan ID',
  warehousePostingId: 'Posting ID',
  warehouseDispatchId: 'Dispatch ID',
  warehouseReverses: 'Reverses movement',
  warehouseReference: 'Business reference',
  warehouseReason: 'Correction reason',
  warehousePrepare: 'Prepare a stock movement',
  warehousePutAway: 'Put away from the pool',
  warehouseReturn: 'Return to the pool',
  warehouseAction: 'Movement type',
  warehouseQuantity: 'Quantity (whole EA)',
  warehouseChooseLocation: 'Select a location',
  warehouseMoveHint:
    'Read stock for the entire warehouse and check the source’s free quantity before reviewing a move. Inventory checks the layout revision and current stock when you post.',
  warehouseMoveEvidence:
    'Choose distinct active endpoints, enter a valid quantity and any required reference or reason. The source must have enough verified physical and free stock in the warehouse read.',
  warehouseReview: 'Review movement',
  warehouseSelectReversal: 'Prepare full reversal',
  warehousePost: 'Post reviewed movement',
  warehousePosted:
    'Inventory acknowledged the posting. Stock and the journal are read again below where granted.',
  warehouseReplayed:
    'Inventory confirmed the original posting on exact replay. Stock and the journal are read again where granted.',
  warehouseMoveUncertain:
    'Inventory did not confirm the posting. Keep this review open and replay the exact movement to resolve it.',
  warehouseReplayHint:
    'Replay keeps the same movement ID and reviewed inputs in this session. Opening a different scope or leaving this page clears the review.',
  warehouseReplay: 'Replay exact movement',
};

export const warehouseDe: typeof warehouseEn = {
  warehouseWorkspace: 'Lagerverwaltung',
  warehouseIntro:
    'Wählen Sie Firma und Organisation in der Kopfzeile. Öffnen Sie dann ein Lager für Struktur, Bestand und Buchungen.',
  warehouseSignIn:
    'Melden Sie sich über den Workspace-Zugang an, um Lager im bestätigten Bereich zu lesen.',
  warehouseCatalog: 'Lagerverzeichnis',
  warehousePrefix: 'Anfang des Lagercodes',
  warehouseSearch: 'Nach Codeanfang suchen',
  warehouseFilter: 'Diese Seite nach Name oder Code filtern',
  warehouseEmpty: 'Keine Lagereinrichtungen in dieser Auswahl.',
  warehouseNoMatch: 'Kein passendes Lager auf dieser Seite.',
  warehouseExactId: 'Bekannte Lager-UUID aus Inventory',
  warehouseId: 'Lager-ID',
  warehouseNoCatalogGrant:
    'Für das Verzeichnis fehlt die Berechtigung. Ein bekanntes Lager kann direkt geöffnet werden.',
  warehouseOpen: 'Lager öffnen',
  warehouseLegacy:
    'Dieser Inventory-Dienst bietet kein Lagerverzeichnis an. Die ältere Bestandsgrenze ist, sofern aktiviert, eine separate Abfrage.',
  warehouseNoLayout:
    'Für dieses Lager wurde keine Struktur geliefert. Das Lager ist möglicherweise nicht eingerichtet oder der Dienst unterstützt keine Lagerstruktur.',
  warehouseMissing:
    'Inventory hat diese Ressource nicht geliefert. Die Referenz fehlt möglicherweise oder der Dienst unterstützt den Vorgang nicht.',
  warehouseReadFailed:
    'Inventory hat kein verwendbares Ergebnis geliefert. Aktualisieren Sie die Daten, um erneut zu lesen.',
  warehouseInvalid:
    'Prüfen Sie Kennungen und Felder. Verwenden Sie einen Großbuchstabencode und Namen ohne Leerzeichen am Rand.',
  warehouseConflict:
    'Inventory meldet einen Konflikt, etwa eine geänderte Strukturrevision, einen doppelten Code oder ungeeigneten Bestand oder Lagerplatz. Prüfen Sie die aktualisierten Daten vor einer neuen Änderung.',
  warehouseStale:
    'Die Lagerstruktur hat sich beim Laden der Plätze geändert. Aktualisieren Sie die Daten vor einer Änderung oder Umbuchung.',
  warehouseRefresh: 'Lagerdaten aktualisieren',
  warehouseNext: 'Nächste Seite',
  warehousePrevious: 'Vorherige Seite',
  warehouseCreate: 'Lager anlegen oder übernehmen',
  warehouseEdit: 'Lager bearbeiten',
  warehouseEditLocation: 'Platz bearbeiten',
  warehouseAddLocation: 'Platz hinzufügen',
  warehouseCode: 'Code',
  warehouseName: 'Name',
  warehouseActive: 'Aktiv',
  warehouseInactive: 'Inaktiv',
  warehouseAdoptId: 'Vorhandene Lager-UUID (optional)',
  warehouseAdoptHint:
    'Lassen Sie die UUID für ein neues Lager leer. Geben Sie zur Übernahme die vorhandene Inventory-UUID im gewählten Bereich an. GENERAL startet ohne Bestand; die Übernahme lagert nichts ein.',
  warehouseAdopted: 'Mit vorhandenem Inventory-Lager verknüpft',
  warehouseParent: 'Übergeordneter Platz',
  warehouseRoot: 'Oberste Ebene',
  warehouseLayout: 'Struktur und Lagerplätze',
  warehouseLayoutRevision: 'Strukturrevision',
  warehouseSave: 'Strukturänderung speichern',
  warehouseSaved:
    'Inventory hat die Strukturänderung gespeichert und beim erneuten Lesen geliefert.',
  warehouseLayoutUnconfirmed:
    'Die Strukturänderung konnte nicht bestätigt werden. Prüfen Sie den aktualisierten Eintrag anhand von Code oder ID vor einer neuen Änderung.',
  warehouseCancel: 'Abbrechen',
  warehouseStock: 'Erfasster Bestand',
  warehouseStockMeaning:
    'Nur freier Bestand im Lagerpool ohne Platzzuordnung ist für bestehende Reservierungen nutzbar. Freier Bestand auf einem Lagerplatz gehört nicht dazu. Erwartete Eingänge sind ausgeschlossen.',
  warehouseSku: 'Exakte Artikelnummer (SKU)',
  warehouseLocation: 'Lagerplatz',
  warehouseAllLocations: 'Gesamtes Lager',
  warehousePool: 'Lagerpool ohne Platzzuordnung',
  warehouseFree: 'Frei',
  warehouseTotal: 'Lagergesamtbestand',
  warehouseReadStock: 'Bestand abfragen',
  warehouseStockMissing:
    'Kein Bestandsnachweis für diese Referenz. Lager oder Artikel sind möglicherweise unbekannt oder der Dienst unterstützt die Abfrage nicht.',
  warehouseNoBalance:
    'Kein Bestandsnachweis für diese Auswahl. Die Mengen sind unbekannt.',
  warehouseJournal: 'Bewegungsjournal',
  warehouseJournalMeaning:
    'Gebuchte Bewegungen, neueste zuerst. Interne Bewegungen zeigen die umgelagerte Menge und eine Lageränderung von null. Das Journal ermittelt keine Bindungen oder Verfügbarkeit.',
  warehouseNoMovements: 'Keine gebuchten Bewegungen auf dieser Seite.',
  warehouseOpening: 'Anfangsbestand',
  warehouseReceipt: 'Einkaufswareneingang',
  warehouseProduction: 'Produktionsbuchung',
  warehouseDispatch: 'Versandbuchung',
  warehousePlacement: 'Ein- oder Rücklagerung',
  warehouseTransfer: 'Zwischen Lagerplätzen umlagern',
  warehouseReverse: 'Umlagerung vollständig stornieren',
  warehouseActor: 'Erfasster Akteur',
  warehouseDelta: 'Lageränderung',
  warehouseSource: 'Von',
  warehouseDestination: 'Nach',
  warehouseNoEndpoint: 'Keine Lagergegenstelle',
  warehouseMovementId: 'Bewegungs-ID',
  warehouseReceiptId: 'Wareneingangs-ID',
  warehousePlanId: 'Plan-ID',
  warehousePostingId: 'Buchungs-ID',
  warehouseDispatchId: 'Versand-ID',
  warehouseReverses: 'Storniert Bewegung',
  warehouseReference: 'Geschäftsreferenz',
  warehouseReason: 'Korrekturgrund',
  warehousePrepare: 'Bestandsbewegung vorbereiten',
  warehousePutAway: 'Aus dem Pool einlagern',
  warehouseReturn: 'In den Pool zurücklagern',
  warehouseAction: 'Bewegungsart',
  warehouseQuantity: 'Menge (ganze Stück, EA)',
  warehouseChooseLocation: 'Lagerplatz auswählen',
  warehouseMoveHint:
    'Lesen Sie den Bestand des gesamten Lagers und prüfen Sie die freie Menge an der Quelle. Inventory prüft beim Buchen die Strukturrevision und den aktuellen Bestand.',
  warehouseMoveEvidence:
    'Wählen Sie unterschiedliche aktive Endpunkte und geben Sie eine gültige Menge sowie nötige Referenz oder Grund an. Die Quelle benötigt genügend nachgewiesenen physischen und freien Bestand.',
  warehouseReview: 'Bewegung prüfen',
  warehouseSelectReversal: 'Vollständige Stornierung vorbereiten',
  warehousePost: 'Geprüfte Bewegung buchen',
  warehousePosted:
    'Inventory hat die Buchung bestätigt. Bestand und Journal werden mit entsprechender Berechtigung erneut gelesen.',
  warehouseReplayed:
    'Inventory hat die ursprüngliche Buchung bei exakter Wiederholung bestätigt. Bestand und Journal werden mit entsprechender Berechtigung erneut gelesen.',
  warehouseMoveUncertain:
    'Inventory hat die Buchung nicht bestätigt. Lassen Sie die Prüfung geöffnet und wiederholen Sie exakt dieselbe Bewegung.',
  warehouseReplayHint:
    'Die Wiederholung verwendet dieselbe Bewegungs-ID und dieselben Prüfdaten dieser Sitzung. Ein Bereichs- oder Seitenwechsel verwirft die Prüfung.',
  warehouseReplay: 'Bewegung exakt wiederholen',
};

export const movementLabel = {
  'preview-opening': 'warehouseOpening',
  'purchase-receipt': 'warehouseReceipt',
  'production-posting': 'warehouseProduction',
  'dispatch-posting': 'warehouseDispatch',
  'location-placement': 'warehousePlacement',
  'location-transfer': 'warehouseTransfer',
  'location-transfer-reversal': 'warehouseReverse',
} as const satisfies Record<Movement['kind'], keyof typeof warehouseEn>;

export const referenceLabels = [
  { key: 'movement_id', label: 'warehouseMovementId' },
  { key: 'receipt_id', label: 'warehouseReceiptId' },
  { key: 'plan_id', label: 'warehousePlanId' },
  { key: 'posting_id', label: 'warehousePostingId' },
  { key: 'dispatch_id', label: 'warehouseDispatchId' },
  { key: 'reverses', label: 'warehouseReverses' },
  { key: 'business_reference', label: 'warehouseReference' },
  { key: 'reason', label: 'warehouseReason' },
] as const satisfies readonly {
  key: keyof Movement['references'];
  label: keyof typeof warehouseEn;
}[];
