// Physical stock counts and their reconciliation (erp4us#574).
export const stockCountEn = {
  stockCounts: 'Stock counts',
  stockCountsIntro:
    'Count what is physically in one bin and compare it with the stock Inventory expects. Recording a count posts no stock; a discrepancy is adjusted in a separate, reviewed step.',
  stockCountsLoading: 'Loading recorded counts…',
  stockCountsEmpty: 'No counts are recorded for this warehouse yet.',
  stockCountsCaption: 'Recorded counts, oldest first',
  stockCountsNext: 'Next counts',
  stockCountsFirst: 'First counts',
  stockCountsDenied: 'Inventory denied access to stock counts in this scope.',
  stockCountsUnavailable:
    'Inventory does not provide stock counts for this warehouse.',
  stockCountRecordedAt: 'Recorded',
  stockCountBin: 'Bin',
  stockCountItem: 'Item',
  stockCountExpected: 'Expected',
  stockCountObserved: 'Counted',
  stockCountVariance: 'Variance',
  stockCountStatus: 'Status',
  stockCountMatched: 'Matches',
  stockCountDiscrepancy: 'Discrepancy',
  stockCountReconciled: 'Adjusted',
  stockCountStart: 'Count a bin',
  stockCountBinInput: 'Bin to count',
  stockCountChooseBin: 'Choose an active bin',
  stockCountReadExpected: 'Read expected stock',
  stockCountNoSnapshot:
    'Inventory has no recorded balance for this item at this bin, so there is nothing to count against.',
  stockCountUnknownPhysical:
    'Inventory does not record physical stock for this item at this bin.',
  stockCountExpectedNote:
    'Inventory expects {physical} EA physically at this bin, {reserved} EA of them reserved. Count without looking at this number if you can.',
  stockCountObservedInput: 'Counted quantity (whole EA)',
  stockCountObservedHelp: 'A whole number from 0 through 2147483647.',
  stockCountReason: 'Reason',
  stockCountReasonHelp: 'Up to 120 characters, for example “Cycle count”.',
  stockCountReview: 'Review count',
  stockCountReviewHeading: 'Review the count before recording it',
  stockCountReviewNote:
    'Inventory records the count against the stock read above and works out the variance. No stock is posted.',
  stockCountRecord: 'Record count',
  stockCountRetry: 'Retry the identical count',
  stockCountInvalid:
    'Enter a whole number from 0 through 2147483647 and a reason of up to 120 characters without leading or trailing spaces.',
  stockCountRecorded: 'Inventory recorded the count.',
  stockCountRecordedAgain:
    'Inventory already had this count and returned it unchanged.',
  stockCountResult: 'Recorded count',
  stockCountUncertain:
    'The outcome is unknown. Retry the identical count; Inventory records it at most once.',
  stockCountStale:
    'Stock at this bin changed since it was read. Read the expected stock again and recount.',
  stockCountInactive: 'This bin or warehouse is no longer active.',
  stockCountReplay:
    'Inventory already holds a different count under this identifier. Start a new count.',
  stockCountReservationConflict:
    'Reservations at this bin no longer fit the counted quantity. The holds and the original count are kept.',
  stockCountNoDiscrepancy: 'This count matches; there is nothing to adjust.',
  stockCountAdjust: 'Adjust stock',
  stockCountAdjustHeading: 'Adjust stock for this count',
  stockCountAdjustNote:
    'Inventory posts one adjustment of {variance} EA at the revisions the count recorded. Holds stay in place; valuation and expected receipts do not change.',
  stockCountPostAdjustment: 'Post adjustment',
  stockCountRetryAdjustment: 'Retry the identical adjustment',
  stockCountAdjusted: 'Inventory posted the adjustment.',
  stockCountAdjustment: 'Posted adjustment',
  stockCountBefore: 'Physical before',
  stockCountAfter: 'Physical after',
  stockCountDelta: 'Change',
  stockCountMovement: 'Movement',
};

export const stockCountDe: Record<keyof typeof stockCountEn, string> = {
  stockCounts: 'Inventurzählungen',
  stockCountsIntro:
    'Zähle, was physisch auf einem Lagerplatz liegt, und vergleiche es mit dem Bestand, den Inventory erwartet. Eine Zählung bucht keinen Bestand; eine Abweichung wird in einem eigenen, geprüften Schritt ausgeglichen.',
  stockCountsLoading: 'Erfasste Zählungen werden geladen …',
  stockCountsEmpty: 'Für dieses Lager sind noch keine Zählungen erfasst.',
  stockCountsCaption: 'Erfasste Zählungen, älteste zuerst',
  stockCountsNext: 'Weitere Zählungen',
  stockCountsFirst: 'Erste Zählungen',
  stockCountsDenied:
    'Inventory verweigert in diesem Bereich den Zugriff auf Zählungen.',
  stockCountsUnavailable:
    'Inventory stellt für dieses Lager keine Zählungen bereit.',
  stockCountRecordedAt: 'Erfasst',
  stockCountBin: 'Lagerplatz',
  stockCountItem: 'Artikel',
  stockCountExpected: 'Erwartet',
  stockCountObserved: 'Gezählt',
  stockCountVariance: 'Abweichung',
  stockCountStatus: 'Status',
  stockCountMatched: 'Stimmt',
  stockCountDiscrepancy: 'Abweichung',
  stockCountReconciled: 'Ausgeglichen',
  stockCountStart: 'Lagerplatz zählen',
  stockCountBinInput: 'Zu zählender Lagerplatz',
  stockCountChooseBin: 'Aktiven Lagerplatz wählen',
  stockCountReadExpected: 'Erwarteten Bestand lesen',
  stockCountNoSnapshot:
    'Inventory hat für diesen Artikel auf diesem Lagerplatz keinen erfassten Bestand, gegen den gezählt werden kann.',
  stockCountUnknownPhysical:
    'Inventory führt für diesen Artikel auf diesem Lagerplatz keinen physischen Bestand.',
  stockCountExpectedNote:
    'Inventory erwartet {physical} EA physisch auf diesem Lagerplatz, davon {reserved} EA reserviert. Zähle möglichst, ohne auf diese Zahl zu schauen.',
  stockCountObservedInput: 'Gezählte Menge (ganze EA)',
  stockCountObservedHelp: 'Eine ganze Zahl von 0 bis 2147483647.',
  stockCountReason: 'Grund',
  stockCountReasonHelp:
    'Bis zu 120 Zeichen, zum Beispiel „Permanente Inventur“.',
  stockCountReview: 'Zählung prüfen',
  stockCountReviewHeading: 'Zählung vor dem Erfassen prüfen',
  stockCountReviewNote:
    'Inventory erfasst die Zählung gegen den oben gelesenen Bestand und ermittelt die Abweichung. Es wird kein Bestand gebucht.',
  stockCountRecord: 'Zählung erfassen',
  stockCountRetry: 'Dieselbe Zählung erneut senden',
  stockCountInvalid:
    'Gib eine ganze Zahl von 0 bis 2147483647 und einen Grund mit bis zu 120 Zeichen ohne Leerzeichen am Anfang oder Ende ein.',
  stockCountRecorded: 'Inventory hat die Zählung erfasst.',
  stockCountRecordedAgain:
    'Inventory hatte diese Zählung bereits und hat sie unverändert zurückgegeben.',
  stockCountResult: 'Erfasste Zählung',
  stockCountUncertain:
    'Das Ergebnis ist unbekannt. Sende dieselbe Zählung erneut; Inventory erfasst sie höchstens einmal.',
  stockCountStale:
    'Der Bestand auf diesem Lagerplatz hat sich seit dem Lesen geändert. Lies den erwarteten Bestand erneut und zähle noch einmal.',
  stockCountInactive:
    'Dieser Lagerplatz oder dieses Lager ist nicht mehr aktiv.',
  stockCountReplay:
    'Inventory führt unter dieser Kennung bereits eine andere Zählung. Beginne eine neue Zählung.',
  stockCountReservationConflict:
    'Die Reservierungen auf diesem Lagerplatz passen nicht mehr zur gezählten Menge. Reservierungen und ursprüngliche Zählung bleiben erhalten.',
  stockCountNoDiscrepancy:
    'Diese Zählung stimmt; es gibt nichts auszugleichen.',
  stockCountAdjust: 'Bestand ausgleichen',
  stockCountAdjustHeading: 'Bestand für diese Zählung ausgleichen',
  stockCountAdjustNote:
    'Inventory bucht eine Korrektur von {variance} EA zu den Revisionen, die die Zählung erfasst hat. Reservierungen bleiben bestehen; Bewertung und erwartete Zugänge ändern sich nicht.',
  stockCountPostAdjustment: 'Korrektur buchen',
  stockCountRetryAdjustment: 'Dieselbe Korrektur erneut senden',
  stockCountAdjusted: 'Inventory hat die Korrektur gebucht.',
  stockCountAdjustment: 'Gebuchte Korrektur',
  stockCountBefore: 'Physisch vorher',
  stockCountAfter: 'Physisch nachher',
  stockCountDelta: 'Änderung',
  stockCountMovement: 'Bewegung',
};
