export const supplierConfirmationEn = {
  supplierConfirmationEntry: 'Supplier confirmation date',
  supplierConfirmationTitle: 'Update the supplier-confirmed delivery date',
  supplierConfirmationIntro:
    'Review a pasted confirmation for one issued purchase line in the selected organization. Only an explicit confirmation records the date.',
  supplierConfirmationEvidence: 'Supplier confirmation evidence',
  supplierConfirmationPlan: 'Plan ID',
  supplierConfirmationExcerpt: 'Source excerpt',
  supplierConfirmationFormat:
    'Use the five English labels shown below with the actual issued IDs and quantity. Limit: 4096 UTF-8 bytes and 32 lines. The excerpt does not authenticate the supplier.',
  supplierConfirmationPreview: 'Preview evidence',
  supplierConfirmationLoading:
    'Checking the issued line and its current date …',
  supplierConfirmationReview: 'Review the supplier confirmation',
  supplierConfirmationMatched:
    'An exact issued purchase line matched the references.',
  supplierConfirmationOrder: 'Purchase order ID',
  supplierConfirmationLine: 'Purchase line ID',
  supplierConfirmationOrderedPieces: 'Ordered quantity',
  supplierConfirmationProposedPieces: 'Confirmed quantity in evidence',
  supplierConfirmationProposedDate: 'Proposed confirmed date',
  supplierConfirmationCurrentDate: 'Current confirmed date',
  supplierConfirmationRequestedDate: 'Requested delivery date',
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
    'Check the exact excerpt and dates before applying. Procurement retains the excerpt as evidence for your change.',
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
};

export const supplierConfirmationDe: typeof supplierConfirmationEn = {
  supplierConfirmationEntry: 'Lieferbestätigung',
  supplierConfirmationTitle:
    'Vom Lieferanten bestätigten Liefertermin aktualisieren',
  supplierConfirmationIntro:
    'Prüfe eine eingefügte Bestätigung für eine bereits erteilte Bestellposition in der ausgewählten Organisation. Der Termin wird erst nach ausdrücklicher Bestätigung erfasst.',
  supplierConfirmationEvidence: 'Beleg zur Lieferbestätigung',
  supplierConfirmationPlan: 'Plan-ID',
  supplierConfirmationExcerpt: 'Quellauszug',
  supplierConfirmationFormat:
    'Verwende die fünf englischen Feldnamen aus dem Beispiel mit den IDs und der Menge der erteilten Bestellung. Höchstens 4096 UTF-8-Bytes und 32 Zeilen. Der Auszug bestätigt nicht die Identität des Lieferanten.',
  supplierConfirmationPreview: 'Belegvorschau anzeigen',
  supplierConfirmationLoading:
    'Bestellposition und aktueller Liefertermin werden geprüft …',
  supplierConfirmationReview: 'Lieferbestätigung prüfen',
  supplierConfirmationMatched:
    'Die Angaben stimmen genau mit einer erteilten Bestellposition überein.',
  supplierConfirmationOrder: 'Bestell-ID',
  supplierConfirmationLine: 'Positions-ID',
  supplierConfirmationOrderedPieces: 'Bestellte Menge',
  supplierConfirmationProposedPieces: 'Bestätigte Menge laut Beleg',
  supplierConfirmationProposedDate: 'Vorgeschlagener bestätigter Liefertermin',
  supplierConfirmationCurrentDate: 'Aktuell bestätigter Liefertermin',
  supplierConfirmationRequestedDate: 'Gewünschter Liefertermin',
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
    'Prüfe den genauen Quellauszug und die Termine vor der Übernahme. Der Einkauf speichert den Auszug als Beleg zu deiner Änderung.',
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
};
