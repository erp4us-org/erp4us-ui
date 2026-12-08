export const supplierConfirmationEn = {
  supplierConfirmationEntry: 'Supplier confirmation date',
  supplierConfirmationLineEntry: 'Review delivery dates',
  supplierConfirmationTitle: 'Update the supplier-confirmed delivery date',
  supplierConfirmationIntro:
    'Enter or paste a confirmation for one issued purchase line in the selected organization. Only an explicit confirmation records the date.',
  supplierConfirmationEvidence: 'Supplier confirmation evidence',
  supplierConfirmationPlan: 'Plan ID',
  supplierConfirmationMode: 'How to enter the confirmation',
  supplierConfirmationPaste: 'Paste a source excerpt',
  supplierConfirmationDirect: 'Enter the details directly',
  supplierConfirmationDirectFormat:
    'Use the supplier code (for example SUP-1042), the full purchase order and line IDs, a whole quantity from 1 to 1,000,000 pieces (EA), and the confirmed delivery date.',
  supplierConfirmationDirectInvalid: 'Enter a valid value for this field.',
  supplierConfirmationPlanInvalid: 'Enter a valid plan ID.',
  supplierConfirmationSupplierCode: 'Supplier code',
  supplierConfirmationEnteredPieces: 'Entered quantity',
  supplierConfirmationDirectSource:
    'Source: User-entered details. The supplier’s identity has not been verified.',
  supplierConfirmationPasteSource:
    'Source: Pasted excerpt. The supplier’s identity has not been verified.',
  supplierConfirmationGeneratedExcerpt: 'Evidence generated from your entries',
  supplierConfirmationExcerpt: 'Source excerpt',
  supplierConfirmationFormat:
    'Use the five English labels shown below with the actual issued IDs and quantity. Limit: 4096 UTF-8 bytes and 32 lines. The excerpt does not authenticate the supplier.',
  supplierConfirmationPreview: 'Preview evidence',
  supplierConfirmationLoading:
    'Checking the issued line and its current date …',
  supplierConfirmationReview: 'Review the supplier confirmation',
  supplierConfirmationMatched: 'Matched issued purchase line',
  supplierConfirmationOrder: 'Purchase order ID',
  supplierConfirmationLine: 'Purchase line ID',
  supplierConfirmationOrderedPieces: 'Ordered quantity',
  supplierConfirmationProposedPieces: 'Quantity in excerpt',
  supplierConfirmationProposedDate: 'Proposed confirmed date',
  supplierConfirmationCurrentDate: 'Current confirmed date',
  supplierConfirmationRequestedDate: 'Requested delivery date',
  supplierConfirmationDateDifference: 'Proposed versus requested',
  supplierConfirmationSameDay: 'Same day',
  supplierConfirmationOneDayLater: '1 day later',
  supplierConfirmationOneDayEarlier: '1 day earlier',
  supplierConfirmationDaysLater: '{days} days later',
  supplierConfirmationDaysEarlier: '{days} days earlier',
  supplierConfirmationRequestedSource:
    'Verified against approved purchase terms',
  supplierConfirmationTermsRevision: 'Terms revision of the request',
  supplierConfirmationRequestActor: 'Recorded by (actor ID)',
  supplierConfirmationPreviousDate: 'Previous confirmed date',
  supplierConfirmationNewDate: 'Recorded confirmed date',
  supplierConfirmationRevision: 'Confirmation revision',
  supplierConfirmationUnknown: 'Unknown',
  supplierConfirmationNone: 'None recorded',
  supplierConfirmationExtracted: 'Extracted evidence',
  supplierConfirmationSourceDetails: 'Issued line details and source excerpt',
  supplierConfirmationSourceLines: 'Source lines',
  supplierConfirmationUnrecognized: 'Unrecognized source lines',
  supplierConfirmationMissing: 'Missing',
  supplierConfirmationAmbiguous: 'Ambiguous',
  supplierConfirmationInvalid: 'Invalid',
  supplierConfirmationIncomplete:
    'Review only: correct missing, invalid, ambiguous or unrecognized evidence, then preview again.',
  supplierConfirmationNoMatch:
    'Review only: no issued purchase line matches these references in this plan and organization.',
  supplierConfirmationMismatch:
    'Review only: the confirmed quantity differs from the issued quantity.',
  supplierConfirmationReadOnly:
    'Review only: you do not have permission to apply the date in this organization.',
  supplierConfirmationExplicit:
    'Preview records nothing. Check the evidence before confirming. Procurement keeps the source text as evidence.',
  supplierConfirmationApply: 'Confirm and apply date',
  supplierConfirmationSaving: 'Recording the reviewed date …',
  supplierConfirmationSaved: 'Supplier confirmation date recorded.',
  supplierConfirmationResult: 'Recorded supplier confirmation',
  supplierConfirmationDenied:
    'Access denied for this action in the selected organization.',
  supplierConfirmationNotFound:
    'The issued purchase evidence was not found in the selected organization.',
  supplierConfirmationInputInvalid:
    'Enter a valid plan ID and a non-blank excerpt within the stated limits.',
  supplierConfirmationRejected:
    'Procurement rejected the request. Check the evidence and preview again.',
  supplierConfirmationUnavailable:
    'Procurement could not complete the review. Try the preview again.',
  supplierConfirmationInvalidEvidence:
    'Procurement returned invalid or inconsistent evidence. Try the preview again.',
  supplierConfirmationScopeChanged:
    'The access context changed. Enter evidence and review again.',
  supplierConfirmationConflict:
    'The reviewed change conflicts with the current purchase confirmation. Reload the evidence and current date, then review again.',
  supplierConfirmationReviewAgain: 'Reload and review again',
  supplierConfirmationUncertain:
    'The outcome is unknown. Retry the identical change to avoid a duplicate.',
  supplierConfirmationRetryDenied:
    'The retry was denied. The original outcome is still unknown.',
  supplierConfirmationRetry: 'Retry the same change',
  deliveryReliabilityTitle: 'Supplier commitment evidence',
  deliveryReliabilityFixture: 'Synthetic browser fixture for development only.',
  deliveryReliabilityRead: 'Check recorded commitments',
  deliveryReliabilityLoading: 'Checking commitments for this issued line …',
  deliveryReliabilityInvalid:
    'The commitment evidence is invalid or does not match this issued line.',
  deliveryReliabilityStale:
    'The latest commitment differs from the reviewed confirmation. Reload the confirmation preview before comparing the dates.',
  deliveryReliabilityUnavailable: 'The commitment fixture is unavailable.',
  deliveryReliabilityUnknown: 'Delivery reliability: Unknown',
  deliveryReliabilityMissingSources:
    'The timeline of accepted receipts through the cutoff and the business-day cutoff (including its time zone) are unavailable.',
  deliveryReliabilityBuyerRequest: 'Original buyer request',
  deliveryReliabilityOriginal: 'Original supplier commitment',
  deliveryReliabilityLatest: 'Latest supplier commitment',
  deliveryReliabilityProvenance: 'Recording provenance',
  deliveryReliabilityRecordedByBuyer:
    'The timestamp shows when a buyer recorded the commitment. It does not show when the supplier made it or verify the supplier’s identity.',
  deliveryReliabilityBatch: 'Issued batch ID',
  deliveryReliabilityCommand: 'Recording command ID',
  purchaseReceiptTimingRead: 'Check commitments and receipt timing',
  purchaseReceiptTimingLoading:
    'Checking commitments and receipt timing for this issued line …',
  purchaseReceiptTimingDenied: 'Access denied. Receipt timing is unknown.',
  purchaseReceiptTimingInvalid:
    'Receipt timing is unknown. The response is invalid or does not match this issued line.',
  purchaseReceiptTimingUnavailable:
    'Receipt timing is unknown. The joined read is unavailable for this line.',
  purchaseReceiptTimingTitle: 'Recorded receipt timing',
  purchaseReceiptTimingSource: 'Source: Inventory confirmed purchase receipts',
  purchaseReceiptTimingObserved: 'Snapshot observed at (UTC):',
  purchaseReceiptTimingLot: 'Posting',
  purchaseReceiptTimingAccepted: 'Physical acceptance (receiver-attested, UTC)',
  purchaseReceiptTimingPosted: 'ERP posting (UTC)',
  purchaseReceiptTimingEmpty:
    'No ERP postings in this snapshot. Physical acceptance is unknown.',
  purchaseReceiptTimingUnknown:
    'Receipt timing is unknown. Inventory supplied no verified snapshot.',
};

export const supplierConfirmationDe: typeof supplierConfirmationEn = {
  supplierConfirmationEntry: 'Lieferbestätigung',
  supplierConfirmationLineEntry: 'Liefertermine prüfen',
  supplierConfirmationTitle:
    'Vom Lieferanten bestätigten Liefertermin aktualisieren',
  supplierConfirmationIntro:
    'Gib eine Bestätigung für eine erteilte Bestellposition in der ausgewählten Organisation ein oder füge sie ein. Der Termin wird erst nach ausdrücklicher Bestätigung erfasst.',
  supplierConfirmationEvidence: 'Beleg zur Lieferbestätigung',
  supplierConfirmationPlan: 'Plan-ID',
  supplierConfirmationMode: 'Art der Erfassung',
  supplierConfirmationPaste: 'Quellauszug einfügen',
  supplierConfirmationDirect: 'Angaben direkt eingeben',
  supplierConfirmationDirectFormat:
    'Verwende den Lieferantencode (z. B. SUP-1042), die vollständigen Bestell- und Positions-IDs, eine ganze Menge von 1 bis 1.000.000 Stück (EA) und den bestätigten Liefertermin.',
  supplierConfirmationDirectInvalid:
    'Gib für dieses Feld einen gültigen Wert ein.',
  supplierConfirmationPlanInvalid: 'Gib eine gültige Plan-ID ein.',
  supplierConfirmationSupplierCode: 'Lieferantencode',
  supplierConfirmationEnteredPieces: 'Eingegebene Menge',
  supplierConfirmationDirectSource:
    'Quelle: Manuell erfasste Angaben. Die Identität des Lieferanten wurde nicht geprüft.',
  supplierConfirmationPasteSource:
    'Quelle: Eingefügter Auszug. Die Identität des Lieferanten wurde nicht geprüft.',
  supplierConfirmationGeneratedExcerpt: 'Aus deinen Angaben erzeugter Beleg',
  supplierConfirmationExcerpt: 'Quellauszug',
  supplierConfirmationFormat:
    'Verwende die fünf englischen Feldnamen aus dem Beispiel mit den IDs und der Menge der erteilten Bestellung. Höchstens 4096 UTF-8-Bytes und 32 Zeilen. Der Auszug bestätigt nicht die Identität des Lieferanten.',
  supplierConfirmationPreview: 'Belegvorschau anzeigen',
  supplierConfirmationLoading:
    'Bestellposition und aktueller Liefertermin werden geprüft …',
  supplierConfirmationReview: 'Lieferbestätigung prüfen',
  supplierConfirmationMatched: 'Zugeordnete erteilte Bestellposition',
  supplierConfirmationOrder: 'Bestell-ID',
  supplierConfirmationLine: 'Positions-ID',
  supplierConfirmationOrderedPieces: 'Bestellte Menge',
  supplierConfirmationProposedPieces: 'Menge laut Auszug',
  supplierConfirmationProposedDate: 'Vorgeschlagener bestätigter Liefertermin',
  supplierConfirmationCurrentDate: 'Aktuell bestätigter Liefertermin',
  supplierConfirmationRequestedDate: 'Gewünschter Liefertermin',
  supplierConfirmationDateDifference: 'Vorschlag gegenüber Wunsch',
  supplierConfirmationSameDay: 'Am selben Tag',
  supplierConfirmationOneDayLater: '1 Tag später',
  supplierConfirmationOneDayEarlier: '1 Tag früher',
  supplierConfirmationDaysLater: '{days} Tage später',
  supplierConfirmationDaysEarlier: '{days} Tage früher',
  supplierConfirmationRequestedSource:
    'Anhand der genehmigten Einkaufsbedingungen geprüft',
  supplierConfirmationTermsRevision:
    'Revision der Bedingungen zum Wunschtermin',
  supplierConfirmationRequestActor: 'Erfasst von (Akteur-ID)',
  supplierConfirmationPreviousDate: 'Bisher bestätigter Liefertermin',
  supplierConfirmationNewDate: 'Erfasster bestätigter Liefertermin',
  supplierConfirmationRevision: 'Revision der Bestätigung',
  supplierConfirmationUnknown: 'Unbekannt',
  supplierConfirmationNone: 'Nicht erfasst',
  supplierConfirmationExtracted: 'Erkannte Angaben',
  supplierConfirmationSourceDetails:
    'Details zur erteilten Position und Quellauszug',
  supplierConfirmationSourceLines: 'Quellzeilen',
  supplierConfirmationUnrecognized: 'Nicht erkannte Quellzeilen',
  supplierConfirmationMissing: 'Fehlt',
  supplierConfirmationAmbiguous: 'Mehrdeutig',
  supplierConfirmationInvalid: 'Ungültig',
  supplierConfirmationIncomplete:
    'Nur zur Prüfung: Korrigiere fehlende, ungültige, mehrdeutige oder nicht erkannte Angaben und öffne die Vorschau erneut.',
  supplierConfirmationNoMatch:
    'Nur zur Prüfung: In diesem Plan und dieser Organisation stimmt keine erteilte Bestellposition mit den Angaben überein.',
  supplierConfirmationMismatch:
    'Nur zur Prüfung: Die bestätigte Menge weicht von der bestellten Menge ab.',
  supplierConfirmationReadOnly:
    'Nur zur Prüfung: Du hast keine Berechtigung, den Liefertermin in dieser Organisation zu übernehmen.',
  supplierConfirmationExplicit:
    'Die Vorschau speichert nichts. Prüfe den Beleg vor der Bestätigung. Der Einkauf speichert den Quelltext als Beleg.',
  supplierConfirmationApply: 'Liefertermin bestätigen und übernehmen',
  supplierConfirmationSaving: 'Der geprüfte Liefertermin wird erfasst …',
  supplierConfirmationSaved: 'Der bestätigte Liefertermin wurde erfasst.',
  supplierConfirmationResult: 'Erfasste Lieferbestätigung',
  supplierConfirmationDenied:
    'Kein Zugriff für diese Aktion in der ausgewählten Organisation.',
  supplierConfirmationNotFound:
    'Die erteilte Bestellposition wurde in der ausgewählten Organisation nicht gefunden.',
  supplierConfirmationInputInvalid:
    'Gib eine gültige Plan-ID und einen nicht leeren Auszug innerhalb der angegebenen Grenzen ein.',
  supplierConfirmationRejected:
    'Der Einkauf hat die Anfrage abgelehnt. Prüfe den Beleg und öffne die Vorschau erneut.',
  supplierConfirmationUnavailable:
    'Der Einkauf konnte die Prüfung nicht abschließen. Wiederhole die Vorschau.',
  supplierConfirmationInvalidEvidence:
    'Der Einkauf hat ungültige oder widersprüchliche Belege geliefert. Wiederhole die Vorschau.',
  supplierConfirmationScopeChanged:
    'Der Zugriffskontext hat sich geändert. Gib den Beleg ein und prüfe ihn erneut.',
  supplierConfirmationConflict:
    'Die geprüfte Änderung steht im Konflikt mit der aktuellen Lieferbestätigung. Lade den Beleg und den aktuellen Termin neu und prüfe beides erneut.',
  supplierConfirmationReviewAgain: 'Neu laden und erneut prüfen',
  supplierConfirmationUncertain:
    'Das Ergebnis ist unbekannt. Wiederhole dieselbe Änderung, um eine doppelte Erfassung zu vermeiden.',
  supplierConfirmationRetryDenied:
    'Die Wiederholung wurde abgelehnt. Das ursprüngliche Ergebnis ist weiterhin unbekannt.',
  supplierConfirmationRetry: 'Dieselbe Änderung erneut versuchen',
  deliveryReliabilityTitle: 'Belege zu Lieferzusagen',
  deliveryReliabilityFixture:
    'Synthetische Browser-Testdaten, nur für die Entwicklung.',
  deliveryReliabilityRead: 'Erfasste Lieferzusagen prüfen',
  deliveryReliabilityLoading:
    'Lieferzusagen für diese erteilte Bestellposition werden geprüft …',
  deliveryReliabilityInvalid:
    'Die Belege zu den Lieferzusagen sind ungültig oder passen nicht zu dieser erteilten Bestellposition.',
  deliveryReliabilityStale:
    'Die letzte Lieferzusage weicht von der geprüften Bestätigung ab. Lade die Vorschau der Bestätigung neu, bevor du die Termine vergleichst.',
  deliveryReliabilityUnavailable:
    'Die Testdaten zu den Lieferzusagen sind nicht verfügbar.',
  deliveryReliabilityUnknown: 'Lieferzuverlässigkeit: Unbekannt',
  deliveryReliabilityMissingSources:
    'Der zeitliche Verlauf der angenommenen Wareneingänge bis zum Stichtag und die geschäftliche Stichtagsregel samt Zeitzone sind nicht verfügbar.',
  deliveryReliabilityBuyerRequest: 'Ursprünglicher Wunschtermin des Einkaufs',
  deliveryReliabilityOriginal: 'Ursprüngliche Lieferzusage',
  deliveryReliabilityLatest: 'Letzte Lieferzusage',
  deliveryReliabilityProvenance: 'Herkunft der erfassten Angaben',
  deliveryReliabilityRecordedByBuyer:
    'Der Zeitstempel zeigt, wann der Einkauf die Zusage erfasst hat. Er belegt weder den Zeitpunkt der Zusage durch den Lieferanten noch dessen Identität.',
  deliveryReliabilityBatch: 'ID des erteilten Bestellpakets',
  deliveryReliabilityCommand: 'Befehls-ID der Erfassung',
  purchaseReceiptTimingRead: 'Lieferzusagen und Wareneingangszeiten prüfen',
  purchaseReceiptTimingLoading:
    'Lieferzusagen und Wareneingangszeiten für diese Bestellzeile werden geprüft …',
  purchaseReceiptTimingDenied:
    'Zugriff verweigert. Die Wareneingangszeiten sind unbekannt.',
  purchaseReceiptTimingInvalid:
    'Die Wareneingangszeiten sind unbekannt. Die Antwort ist ungültig oder passt nicht zu dieser erteilten Bestellposition.',
  purchaseReceiptTimingUnavailable:
    'Die Wareneingangszeiten sind unbekannt. Die verknüpfte Abfrage ist für diese Zeile nicht verfügbar.',
  purchaseReceiptTimingTitle: 'Erfasste Wareneingangszeiten',
  purchaseReceiptTimingSource:
    'Quelle: Bestätigte Wareneingänge der Lagerverwaltung',
  purchaseReceiptTimingObserved: 'Momentaufnahme beobachtet am (UTC):',
  purchaseReceiptTimingLot: 'Buchung',
  purchaseReceiptTimingAccepted:
    'Physische Annahme (vom Wareneingang bestätigt, UTC)',
  purchaseReceiptTimingPosted: 'ERP-Buchung (UTC)',
  purchaseReceiptTimingEmpty:
    'Keine ERP-Buchungen in dieser Momentaufnahme. Die physische Annahme ist unbekannt.',
  purchaseReceiptTimingUnknown:
    'Die Wareneingangszeiten sind unbekannt. Die Lagerverwaltung lieferte keine verifizierte Momentaufnahme.',
};
