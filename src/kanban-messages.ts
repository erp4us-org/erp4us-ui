import type { WarehouseResult } from './warehouse-api';

export const kanbanEn = {
  kanbanTitle: 'Kanban replenishment',
  kanbanGoal: 'Open Kanban replenishment',
  kanbanIntro:
    'Signal an empty container and move one full container between managed bins. A refill does not record consumption.',
  kanbanRequests: 'Replenishment requests',
  kanbanPoint: 'Replenishment point',
  kanbanSearchInvalid:
    'Search Kanban by the ID of a replenishment point, or use the filters.',
  kanbanNew: 'Set up a replenishment point',
  kanbanEdit: 'Edit replenishment point',
  kanbanPointLink: 'Open replenishment point',
  kanbanLookup: 'Open a point by reference',
  kanbanPointId: 'Point ID',
  kanbanPointRevision: 'Point revision',
  kanbanRequestId: 'Request ID',
  kanbanContainer: 'Container size (whole EA)',
  kanbanSourceWarehouse: 'Source warehouse',
  kanbanDestinationWarehouse: 'Destination warehouse',
  kanbanSource: 'Source bin',
  kanbanDestination: 'Destination bin',
  kanbanUnnamedBin: 'Bin name and code unavailable',
  kanbanCurrentBin: 'Current bin',
  kanbanReviewPoint: 'Review point settings',
  kanbanSavePoint: 'Save reviewed point',
  kanbanPointPaused:
    'This point is paused. New signals and outstanding refills are blocked.',
  kanbanPointActive: 'Point is active',
  kanbanPointChange:
    'Changes apply to later signals. Outstanding requests keep their original item, bins and container size.',
  kanbanSignal: 'Signal empty container',
  kanbanSignalReview: 'Review empty-container signal',
  kanbanSignalHint:
    'Record one occurrence of an empty container. Signaling does not hold or move stock.',
  kanbanOutstanding: 'Outstanding',
  kanbanCompleted: 'Completed',
  kanbanAllStatuses: 'All statuses',
  kanbanStatus: 'Status',
  kanbanSignaled: 'Signaled at',
  kanbanRequest: 'Replenishment request',
  kanbanEmpty: 'No requests match these filters.',
  kanbanCurrentBalances: 'Current bin stock',
  kanbanPosted: 'Recorded movement',
  kanbanPostedAt: 'Posted at',
  kanbanMovementId: 'Movement ID',
  kanbanFrozen: 'Terms recorded at the empty signal',
  kanbanReviewBins: 'Review current bin snapshots',
  kanbanReviewRefill: 'Review refill',
  kanbanSelectSnapshot: 'Select this snapshot for fulfillment',
  kanbanFulfill: 'Post reviewed refill',
  kanbanStockRevision: 'Stock revision',
  kanbanAbsentBalance: 'No balance is recorded for this item in the bin.',
  kanbanAbsentDestination:
    'Inventory can receive into this active bin using stock revision 0. No balance is recorded yet.',
  kanbanIncompleteEvidence:
    'The available stock or layout evidence is insufficient to prepare this refill.',
  kanbanInactiveBin: 'This warehouse or bin is inactive.',
  kanbanNotEnough:
    'The source does not have enough verified free stock for a full container. Held stock cannot be moved.',
  kanbanCheck: 'Check owner readback',
  kanbanReplay: 'Retry the exact reviewed command',
  kanbanReadAgain: 'Read again',
  kanbanDenied:
    'Inventory denied access to this operation in the selected scope.',
  kanbanMissing:
    'Inventory did not return this record or operation in the selected scope. The owner may be older.',
  kanbanJournalMissing: 'The matching journal entry could not be read.',
  kanbanJournalIncomplete:
    'No matching posting was found in the latest 250 entries. Open the warehouse journal to browse older entries.',
  kanbanStale:
    'Inventory rejected the review. The terms, layout or stock may have changed, or the operation may no longer be allowed. Read current evidence before reviewing again.',
  kanbanUncertain:
    'The write is unconfirmed. Keep the original reference. Missing or denied readback does not establish that the write failed.',
  kanbanUseSameSignal:
    'For the same empty container, check the original request or retry this exact signal. Create a new request only for a later empty-container occurrence.',
  kanbanAnotherPosting:
    'Inventory returned a recorded decision that differs from your review. Use the saved evidence.',
  kanbanRecorded: 'Inventory confirmed the reviewed decision.',
  kanbanReadOnly:
    'This scope allows reading the request. Fulfillment also needs layout, stock read and Kanban fulfillment permissions.',
  kanbanNoLayout:
    'Warehouse layout access is needed to choose bins for a point.',
};

export const kanbanDe: Record<keyof typeof kanbanEn, string> = {
  kanbanTitle: 'Kanban-Nachschub',
  kanbanGoal: 'Kanban-Nachschub öffnen',
  kanbanIntro:
    'Einen leeren Behälter melden und einen vollen Behälter zwischen geführten Lagerplätzen umbuchen. Das Auffüllen bucht keinen Verbrauch.',
  kanbanRequests: 'Nachschubanforderungen',
  kanbanPoint: 'Nachschubpunkt',
  kanbanSearchInvalid:
    'Suchen Sie in Kanban nach der ID eines Nachschubpunkts oder verwenden Sie die Filter.',
  kanbanNew: 'Nachschubpunkt einrichten',
  kanbanEdit: 'Nachschubpunkt bearbeiten',
  kanbanPointLink: 'Nachschubpunkt öffnen',
  kanbanLookup: 'Punkt über Referenz öffnen',
  kanbanPointId: 'Punkt-ID',
  kanbanPointRevision: 'Punktrevision',
  kanbanRequestId: 'Anforderungs-ID',
  kanbanContainer: 'Behältergröße (ganze Stück)',
  kanbanSourceWarehouse: 'Quelllager',
  kanbanDestinationWarehouse: 'Ziellager',
  kanbanSource: 'Quelllagerplatz',
  kanbanDestination: 'Ziellagerplatz',
  kanbanUnnamedBin: 'Name und Code des Lagerplatzes nicht verfügbar',
  kanbanCurrentBin: 'Aktueller Lagerplatz',
  kanbanReviewPoint: 'Punkteinstellungen prüfen',
  kanbanSavePoint: 'Geprüften Punkt speichern',
  kanbanPointPaused:
    'Dieser Punkt ist pausiert. Neue Leermeldungen und offene Auffüllungen sind gesperrt.',
  kanbanPointActive: 'Punkt ist aktiv',
  kanbanPointChange:
    'Änderungen gelten für spätere Meldungen. Offene Anforderungen behalten Artikel, Lagerplätze und Behältergröße.',
  kanbanSignal: 'Leeren Behälter melden',
  kanbanSignalReview: 'Leermeldung prüfen',
  kanbanSignalHint:
    'Eine Leerung erfassen. Die Meldung reserviert und bewegt keinen Bestand.',
  kanbanOutstanding: 'Offen',
  kanbanCompleted: 'Abgeschlossen',
  kanbanAllStatuses: 'Alle Status',
  kanbanStatus: 'Status',
  kanbanSignaled: 'Gemeldet am',
  kanbanRequest: 'Nachschubanforderung',
  kanbanEmpty: 'Keine Anforderungen entsprechen diesen Filtern.',
  kanbanCurrentBalances: 'Aktueller Lagerplatzbestand',
  kanbanPosted: 'Gebuchte Bewegung',
  kanbanPostedAt: 'Gebucht am',
  kanbanMovementId: 'Bewegungs-ID',
  kanbanFrozen: 'Bedingungen zum Zeitpunkt der Leermeldung',
  kanbanReviewBins: 'Aktuelle Lagerplatzstände prüfen',
  kanbanReviewRefill: 'Auffüllung prüfen',
  kanbanSelectSnapshot: 'Diesen Stand zum Auffüllen auswählen',
  kanbanFulfill: 'Geprüfte Auffüllung buchen',
  kanbanStockRevision: 'Bestandsrevision',
  kanbanAbsentBalance:
    'Für diesen Artikel ist am Lagerplatz kein Bestand erfasst.',
  kanbanAbsentDestination:
    'Dieser aktive Lagerplatz kann mit Bestandsrevision 0 beliefert werden. Es ist noch kein Bestand erfasst.',
  kanbanIncompleteEvidence:
    'Die vorliegenden Bestands- oder Layoutdaten reichen zur Vorbereitung der Auffüllung nicht aus.',
  kanbanInactiveBin: 'Dieses Lager oder dieser Lagerplatz ist inaktiv.',
  kanbanNotEnough:
    'Am Quelllagerplatz ist nicht genug nachgewiesener freier Bestand für einen vollen Behälter vorhanden. Reservierter Bestand bleibt liegen.',
  kanbanCheck: 'Gespeicherten Stand prüfen',
  kanbanReplay: 'Exakt geprüften Auftrag wiederholen',
  kanbanReadAgain: 'Erneut lesen',
  kanbanDenied:
    'Inventory hat den Zugriff auf diesen Vorgang im gewählten Bereich verweigert.',
  kanbanMissing:
    'Inventory hat diesen Datensatz oder Vorgang im gewählten Bereich nicht geliefert. Der Dienst kann älter sein.',
  kanbanJournalMissing:
    'Der passende Journaleintrag konnte nicht gelesen werden.',
  kanbanJournalIncomplete:
    'Unter den letzten 250 Einträgen wurde keine passende Buchung gefunden. Ältere Einträge stehen im Lagerjournal.',
  kanbanStale:
    'Inventory hat den Auftrag abgelehnt. Bedingungen, Layout, Bestand oder Berechtigung können sich geändert haben. Aktuelle Daten vor der nächsten Prüfung lesen.',
  kanbanUncertain:
    'Der Schreibvorgang ist unbestätigt. Die ursprüngliche Referenz aufbewahren. Fehlende oder verweigerte Lesedaten belegen keinen Fehlschlag.',
  kanbanUseSameSignal:
    'Für denselben leeren Behälter die ursprüngliche Anforderung prüfen oder exakt diese Meldung wiederholen. Erst für eine spätere Leerung eine neue Anforderung anlegen.',
  kanbanAnotherPosting:
    'Inventory meldet eine gespeicherte Entscheidung, die von der Prüfung abweicht. Die gespeicherten Daten verwenden.',
  kanbanRecorded: 'Inventory hat die geprüfte Entscheidung bestätigt.',
  kanbanReadOnly:
    'In diesem Bereich ist die Anforderung lesbar. Zum Auffüllen sind außerdem Rechte für Layout, Bestandslesen und Kanban-Auffüllung erforderlich.',
  kanbanNoLayout:
    'Zum Auswählen von Lagerplätzen ist Lesezugriff auf das Lagerlayout erforderlich.',
};

export const kanbanReadNotice = {
  denied: 'kanbanDenied',
  missing: 'kanbanMissing',
  unavailable: 'stockOwnerUnavailable',
  invalid: 'warehouseInvalid',
  failed: 'warehouseReadFailed',
  stale: 'warehouseStale',
  conflict: 'kanbanStale',
} as const satisfies Record<
  Exclude<WarehouseResult<unknown>['kind'], 'ok'>,
  string
>;
