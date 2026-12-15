import type { Movement } from './warehouse-api';

export const warehouseEn = {
  admissionTitle: 'Allocate confirmed line in a warehouse',
  admissionIntro:
    'Choose one warehouse. Inventory holds free whole EA in its active bins in location-code order and records any shortage.',
  admissionLine: 'Confirmed Sales line',
  admissionWrongLine: 'Sales did not return this confirmed, eligible line.',
  admissionOrderRevision: 'Confirmed order revision',
  admissionWarehouseRevision: 'Reviewed warehouse revision',
  admissionReferences: 'Record references',
  admissionLineId: 'Sales line ID',
  admissionEvent: 'Confirmation event ID',
  admissionOriginal: 'Original warehouse commitment',
  admissionOriginalFound:
    'The reviewed request conflicted. The saved original commitment is shown here.',
  admissionBins: 'Original holds by bin',
  admissionNoBins: 'No bin stock was committed.',
  admissionPhysical:
    'Allocation holds stock without reducing physical stock. This snapshot records the original hold, not today’s balance. It does not record a shipment or production posting.',
  admissionWarehouseLink: 'Open scoped warehouse for current stock',
  admissionReadFailed:
    'Inventory did not return usable commitment evidence. Read again before preparing a decision.',
  admissionMissing:
    'No located commitment was returned. This owner may be older; a missing read does not resolve an uncertain submission.',
  admissionUnsupported:
    'This Inventory owner does not support reading located order commitments.',
  admissionReview: 'Review warehouse allocation',
  admissionSubmit: 'Submit reviewed allocation',
  admissionReplayHint:
    'Read again or replay the exact reviewed request in this session. Keep this link for readback after leaving.',
  admissionDestination: 'Destination warehouse',
  admissionChoose: 'Choose an active warehouse',
  admissionEmpty: 'No active warehouses on this page.',
  admissionReadOnly:
    'This scope allows reading the commitment only. Allocating requires warehouse layout and allocation permissions.',
  admissionRefresh: 'Read order and commitment again',
  admissionWarehouseChanged:
    'The chosen warehouse is no longer available as an active destination. Read again before reviewing.',
  admissionConflict:
    'Inventory rejected the decision. The order or layout revision may be stale, the line or stock ineligible, or a legacy reservation or other admission may already exist. Read again before reviewing.',
  admissionWriteMissing:
    'Inventory did not find the order, line, warehouse or allocation operation. Check the current records and owner version.',
  admissionUncertain:
    'The exact request is still unconfirmed. Keep the original review for recovery.',
  orderSettlementTitle: 'Settle the warehouse commitment',
  orderSettlementBoundary:
    'This decision changes Inventory stock only. It does not record a Sales shipment, cancel the order, or record Manufacturing actuals.',
  orderSettlementOpen: 'The original commitment is open.',
  orderSettlementCurrentRevision: 'Current warehouse revision',
  orderSettlementReadOnly:
    'You can read this commitment. Settling requires the Inventory settlement permission.',
  orderSettlementZero:
    'No stock was held. Release can close the commitment without a stock change.',
  orderSettlementReasonInvalid:
    'Enter a reason of 1–120 characters without control characters or surrounding whitespace.',
  orderSettlementMissing:
    'Inventory did not return this settlement. The record may be missing, or the owner may be older. The current hold status is unknown.',
  orderSettlementLegacy:
    'A legacy reservation owns this line. Open its original reservation workflow.',
  orderSettlementReadFailed:
    'Inventory did not return usable settlement evidence. Read again before reviewing.',
  orderSettlementStale:
    'Inventory rejected the settlement. Read again and review the current revision before preparing a new decision.',
  orderSettlementOtherDecision:
    'The saved decision differs from the one you reviewed. Inventory has already closed this commitment.',
  orderSettlementTime: 'Recorded time',
  orderSettlementProposedEffects: 'Proposed stock changes',
  orderSettlementRecordedEffects: 'Recorded stock changes',
  orderSettlementHeldChange: 'Held stock change',
  orderSettlementFreeChange: 'Free stock change',
  warehouseBackToWarehouse: 'Back to warehouse',
  locatedStock: 'Reserve stock in a bin',
  locatedCommitment: 'Located stock commitment',
  locatedIntro:
    'Inventory holds whole EA of one Article in one bin. This does not post a Sales or Manufacturing transaction.',
  locatedChooseBin: 'Choose an active bin',
  locatedNoBins: 'No verified active bin is available for this warehouse.',
  locatedNoBalance:
    'No balance is recorded for this item in this bin. Inventory can still record a request and its shortage.',
  locatedQuantity: 'Requested quantity (whole EA)',
  locatedReviewReserve: 'Review reservation',
  locatedSubmit: 'Submit reviewed reservation',
  locatedPartialHint:
    'Inventory holds up to the free stock in this bin at submission and records any shortage. It does not look in other bins.',
  locatedId: 'Reservation ID',
  locatedAllocation: 'Recorded allocation',
  locatedAllocated: 'Originally allocated',
  locatedHeld: 'Held at readback',
  locatedShortage: 'Shortage',
  locatedRecorded: 'Inventory recorded the reviewed decision.',
  locatedReplayed: 'Inventory confirmed the original decision on exact replay.',
  locatedUncertain: 'The result of the original decision is still unconfirmed.',
  locatedReplayHint:
    'Keep this review open in the original company and organization to replay the same decision. Save the reservation link for readback after leaving. A missing readback does not establish that the decision failed.',
  locatedReplay: 'Replay exact decision',
  locatedOpenCommitment: 'Open scoped commitment',
  locatedCheckCommitment: 'Read saved commitment',
  locatedStartAnother: 'Prepare another reservation',
  locatedMissing:
    'Inventory did not return this reservation operation or record in the selected scope. An older owner may support only the existing stock, placement and movement views.',
  locatedNoReadback:
    'Current hold status is unknown without a saved commitment read.',
  locatedOwnerDetails: 'Owner commitment details',
  locatedReason: 'Settlement reason',
  locatedReviewRelease: 'Review release',
  locatedReviewConsume: 'Review consumption',
  locatedConfirmSettlement: 'Submit reviewed settlement',
  locatedReleaseHint:
    'Release closes the reservation and makes the allocated stock free again in this bin.',
  locatedConsumeHint:
    'Consumption closes the reservation and removes the allocated quantity from physical stock in this bin.',
  locatedReleased: 'Released',
  locatedConsumed: 'Consumed',
  locatedPhysicalChange: 'Physical stock change',
  warehouseWorkspace: 'Warehouses',
  warehouseIntro:
    'Choose your company and organization in the header, then open a warehouse to check its layout, stock and postings.',
  warehouseSignIn:
    'Sign in through Workspace access to read warehouses in your verified scope.',
  warehouseCatalog: 'Warehouse catalog',
  warehouseGoalExample: 'Find warehouses CENTRAL',
  warehouseStatus: 'Status',
  warehouseRecordDetails: 'Warehouse record details',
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
  warehouseRefresh: 'Reload view',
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
  warehouseAdoptExisting: 'Link an existing Inventory warehouse',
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
  warehouseStockArticle: 'Article',
  warehouseStockActions: 'Actions',
  warehouseStockLoading: 'Loading stock…',
  warehouseStockEmpty: 'No stock is recorded in this warehouse yet.',
  warehouseStockNoMatch: 'No stock in this warehouse matches the search.',
  warehouseStockShow: 'Show',
  warehouseStockReserve: 'Reserve',
  warehouseStockMore: 'Show more',
  warehouseStockNoList:
    'Your role cannot list the stock of this warehouse. Ask an administrator for stock list access.',
  locatedChooseRow: 'Choose Reserve on a stock row to reserve from that bin.',
  warehouseStock: 'Recorded stock',
  warehouseStockMeaning:
    'Only free stock in the unlocated pool is eligible for legacy allocation. Located free stock is outside that pool. Expected receipts are excluded.',
  warehouseSku: 'Exact item SKU',
  warehouseLocation: 'Location',
  warehouseAllLocations: 'Entire warehouse',
  warehousePool: 'Unlocated warehouse pool',
  warehouseFree: 'Free',
  warehouseTotal: 'Warehouse total',
  warehouseStockMissing:
    'No stock evidence was returned for this reference. The warehouse or item may be unknown, or this owner may not support stock reads.',
  warehouseNoBalance:
    'No balance evidence for this selection. The quantities are unknown.',
  warehouseJournal: 'Movement journal',
  warehouseJournalDetails: 'Actor and record IDs',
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
  admissionTitle: 'Bestätigte Position in einem Lager zuteilen',
  admissionIntro:
    'Wählen Sie ein Lager. Inventory reserviert freie ganze Stück in aktiven Lagerplätzen nach Platzcode und erfasst die Fehlmenge.',
  admissionLine: 'Bestätigte Auftragsposition',
  admissionWrongLine:
    'Sales hat diese bestätigte, zuteilbare Position nicht zurückgegeben.',
  admissionOrderRevision: 'Bestätigte Auftragsrevision',
  admissionWarehouseRevision: 'Geprüfte Lagerrevision',
  admissionReferences: 'Datensatzreferenzen',
  admissionLineId: 'Auftragspositions-ID',
  admissionEvent: 'ID des Bestätigungsereignisses',
  admissionOriginal: 'Ursprüngliche Lagerreservierung',
  admissionOriginalFound:
    'Die geprüfte Anfrage führte zu einem Konflikt. Hier sehen Sie die gespeicherte ursprüngliche Reservierung.',
  admissionBins: 'Ursprüngliche Reservierung nach Lagerplatz',
  admissionNoBins: 'An keinem Lagerplatz wurde Bestand reserviert.',
  admissionPhysical:
    'Die Zuteilung bindet Bestand, ohne den physischen Bestand zu verringern. Diese Momentaufnahme zeigt die ursprüngliche Reservierung und keinen aktuellen Bestand. Sie erfasst weder einen Versand noch eine Fertigungsbuchung.',
  admissionWarehouseLink:
    'Lager im bestätigten Bereich für den aktuellen Bestand öffnen',
  admissionReadFailed:
    'Inventory hat keine auswertbaren Reservierungsdaten zurückgegeben. Lesen Sie erneut, bevor Sie eine Entscheidung vorbereiten.',
  admissionMissing:
    'Es wurde keine Lagerplatzreservierung zurückgegeben. Der Dienst kann älter sein; eine fehlende Antwort klärt eine unbestätigte Anfrage nicht.',
  admissionUnsupported:
    'Dieser Inventory-Dienst unterstützt das Lesen von Auftragsreservierungen nach Lagerplatz nicht.',
  admissionReview: 'Lagerzuteilung prüfen',
  admissionSubmit: 'Geprüfte Zuteilung senden',
  admissionReplayHint:
    'Lesen Sie erneut oder wiederholen Sie in dieser Sitzung genau dieselbe geprüfte Anfrage. Bewahren Sie den Link zum späteren Nachlesen auf.',
  admissionDestination: 'Ziellager',
  admissionChoose: 'Aktives Lager auswählen',
  admissionEmpty: 'Auf dieser Seite gibt es keine aktiven Lager.',
  admissionReadOnly:
    'In diesem Bereich können Sie die Reservierung lesen. Für die Zuteilung benötigen Sie Berechtigungen für Lagerlayout und Reservierung.',
  admissionRefresh: 'Auftrag und Reservierung erneut lesen',
  admissionWarehouseChanged:
    'Das ausgewählte Lager steht nicht mehr als aktives Ziel zur Verfügung. Lesen Sie die Daten vor der Prüfung erneut.',
  admissionConflict:
    'Inventory hat die Entscheidung abgelehnt. Auftrag oder Lagerlayout können veraltet sein, Position oder Bestand ungeeignet, oder es besteht bereits eine ältere Reservierung oder andere Zuteilung. Lesen Sie die Daten vor einer erneuten Prüfung.',
  admissionWriteMissing:
    'Inventory konnte Auftrag, Position, Lager oder Zuteilungsfunktion nicht finden. Prüfen Sie die aktuellen Datensätze und die Dienstversion.',
  admissionUncertain:
    'Die genaue Anfrage ist weiterhin unbestätigt. Behalten Sie die ursprüngliche Prüfung zur Klärung bei.',
  orderSettlementTitle: 'Lagerzuteilung abschließen',
  orderSettlementBoundary:
    'Dieser Abschluss ändert nur den Lagerbestand. Er erfasst keinen Versand, storniert keinen Auftrag und bucht keine Fertigungs-Istwerte.',
  orderSettlementOpen: 'Die ursprüngliche Zuteilung ist offen.',
  orderSettlementCurrentRevision: 'Aktuelle Lagerrevision',
  orderSettlementReadOnly:
    'Sie können diese Zuteilung lesen. Zum Abschließen benötigen Sie die entsprechende Lagerberechtigung.',
  orderSettlementZero:
    'Es wurde kein Bestand gebunden. Die Freigabe schließt die Zuteilung ohne Bestandsänderung.',
  orderSettlementReasonInvalid:
    'Geben Sie einen Grund mit 1–120 Zeichen ohne Steuerzeichen oder Leerraum am Anfang oder Ende ein.',
  orderSettlementMissing:
    'Das Lager hat keinen Abschluss geliefert. Der Datensatz könnte fehlen oder der Lagerdienst älter sein. Der aktuelle Bindungsstatus ist unbekannt.',
  orderSettlementLegacy:
    'Für diese Position ist eine frühere Reservierung maßgeblich. Öffnen Sie deren ursprünglichen Ablauf.',
  orderSettlementReadFailed:
    'Das Lager hat keinen verwertbaren Abschlussstatus geliefert. Lesen Sie ihn vor der Prüfung erneut.',
  orderSettlementStale:
    'Das Lager hat den Abschluss abgelehnt. Lesen und prüfen Sie die aktuelle Revision, bevor Sie einen neuen Abschluss vorbereiten.',
  orderSettlementOtherDecision:
    'Der gespeicherte Abschluss weicht von Ihrer geprüften Entscheidung ab. Das Lager hat die Zuteilung bereits abgeschlossen.',
  orderSettlementTime: 'Erfassungszeitpunkt',
  orderSettlementProposedEffects: 'Vorgesehene Bestandsänderungen',
  orderSettlementRecordedEffects: 'Gebuchte Bestandsänderungen',
  orderSettlementHeldChange: 'Änderung des gebundenen Bestands',
  orderSettlementFreeChange: 'Änderung des freien Bestands',
  warehouseBackToWarehouse: 'Zurück zum Lager',
  locatedStock: 'Bestand am Lagerplatz reservieren',
  locatedCommitment: 'Bestandszusage am Lagerplatz',
  locatedIntro:
    'Inventory reserviert ganze Stück eines Artikels an einem Lagerplatz. Vertrieb und Fertigung werden dadurch nicht gebucht.',
  locatedChooseBin: 'Aktiven Lagerplatz wählen',
  locatedNoBins:
    'Für dieses Lager ist kein bestätigter aktiver Lagerplatz verfügbar.',
  locatedNoBalance:
    'Für diesen Artikel ist am Lagerplatz kein Bestand erfasst. Inventory kann den Bedarf dennoch mit seiner Fehlmenge erfassen.',
  locatedQuantity: 'Angeforderte Menge (ganze Stück, EA)',
  locatedReviewReserve: 'Reservierung prüfen',
  locatedSubmit: 'Geprüfte Reservierung senden',
  locatedPartialHint:
    'Inventory reserviert bei der Buchung höchstens den freien Bestand an diesem Lagerplatz und erfasst die Fehlmenge. Andere Lagerplätze werden nicht herangezogen.',
  locatedId: 'Reservierungs-ID',
  locatedAllocation: 'Erfasste Zuteilung',
  locatedAllocated: 'Ursprünglich zugeteilt',
  locatedHeld: 'Beim Nachlesen gebunden',
  locatedShortage: 'Fehlmenge',
  locatedRecorded: 'Inventory hat die geprüfte Entscheidung erfasst.',
  locatedReplayed:
    'Inventory hat die ursprüngliche Entscheidung bei identischer Wiederholung bestätigt.',
  locatedUncertain:
    'Das Ergebnis der ursprünglichen Entscheidung ist noch unbestätigt.',
  locatedReplayHint:
    'Lassen Sie diese Prüfung im ursprünglichen Unternehmen und in der ursprünglichen Organisation offen, um dieselbe Entscheidung erneut zu senden. Speichern Sie den Link zum späteren Nachlesen. Fehlende Rücklesedaten beweisen keinen Fehlschlag.',
  locatedReplay: 'Dieselbe Entscheidung erneut senden',
  locatedOpenCommitment: 'Bestandszusage im zugehörigen Bereich öffnen',
  locatedCheckCommitment: 'Gespeicherte Bestandszusage lesen',
  locatedStartAnother: 'Weitere Reservierung vorbereiten',
  locatedMissing:
    'Inventory liefert diese Reservierungsfunktion oder diesen Datensatz im gewählten Bereich nicht. Ältere Versionen unterstützen gegebenenfalls nur Bestand, Einlagerung und Bewegungen.',
  locatedNoReadback:
    'Ohne gespeicherte Bestandszusage ist der aktuelle Reservierungsstatus unbekannt.',
  locatedOwnerDetails: 'Details der Bestandszusage von Inventory',
  locatedReason: 'Abschlussgrund',
  locatedReviewRelease: 'Freigabe prüfen',
  locatedReviewConsume: 'Verbrauch prüfen',
  locatedConfirmSettlement: 'Geprüften Abschluss senden',
  locatedReleaseHint:
    'Die Freigabe schließt die Reservierung ab und gibt die zugeteilte Menge am selben Lagerplatz wieder frei.',
  locatedConsumeHint:
    'Der Verbrauch schließt die Reservierung ab und bucht die zugeteilte Menge aus dem physischen Bestand am selben Lagerplatz aus.',
  locatedReleased: 'Freigegeben',
  locatedConsumed: 'Verbraucht',
  locatedPhysicalChange: 'Änderung des physischen Bestands',
  warehouseWorkspace: 'Lagerverwaltung',
  warehouseIntro:
    'Wählen Sie Firma und Organisation in der Kopfzeile. Öffnen Sie dann ein Lager für Struktur, Bestand und Buchungen.',
  warehouseSignIn:
    'Melden Sie sich über den Workspace-Zugang an, um Lager im bestätigten Bereich zu lesen.',
  warehouseCatalog: 'Lagerverzeichnis',
  warehouseGoalExample: 'Lager finden CENTRAL',
  warehouseStatus: 'Status',
  warehouseRecordDetails: 'Details zum Lagerdatensatz',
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
  warehouseRefresh: 'Ansicht neu laden',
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
  warehouseAdoptExisting: 'Vorhandenes Inventory-Lager verknüpfen',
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
  warehouseStockArticle: 'Artikel',
  warehouseStockActions: 'Aktionen',
  warehouseStockLoading: 'Bestand wird geladen …',
  warehouseStockEmpty: 'In diesem Lager ist noch kein Bestand erfasst.',
  warehouseStockNoMatch: 'Kein Bestand in diesem Lager passt zur Suche.',
  warehouseStockShow: 'Anzeigen',
  warehouseStockReserve: 'Reservieren',
  warehouseStockMore: 'Mehr anzeigen',
  warehouseStockNoList:
    'Ihre Rolle darf den Bestand dieses Lagers nicht auflisten. Bitten Sie eine Administratorin oder einen Administrator um Zugriff auf die Bestandsliste.',
  locatedChooseRow:
    'Wählen Sie „Reservieren“ in einer Bestandszeile, um von diesem Lagerplatz zu reservieren.',
  warehouseStock: 'Erfasster Bestand',
  warehouseStockMeaning:
    'Nur freier Bestand im Lagerpool ohne Platzzuordnung ist für bestehende Reservierungen nutzbar. Freier Bestand auf einem Lagerplatz gehört nicht dazu. Erwartete Eingänge sind ausgeschlossen.',
  warehouseSku: 'Exakte Artikelnummer (SKU)',
  warehouseLocation: 'Lagerplatz',
  warehouseAllLocations: 'Gesamtes Lager',
  warehousePool: 'Lagerpool ohne Platzzuordnung',
  warehouseFree: 'Frei',
  warehouseTotal: 'Lagergesamtbestand',
  warehouseStockMissing:
    'Kein Bestandsnachweis für diese Referenz. Lager oder Artikel sind möglicherweise unbekannt oder der Dienst unterstützt die Abfrage nicht.',
  warehouseNoBalance:
    'Kein Bestandsnachweis für diese Auswahl. Die Mengen sind unbekannt.',
  warehouseJournal: 'Bewegungsjournal',
  warehouseJournalDetails: 'Akteur und Datensatz-IDs',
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
  'location-transfer-receipt': 'warehouseTransfer',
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
