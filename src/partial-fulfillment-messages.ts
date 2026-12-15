export const partialFulfillmentEn = {
  partialOrderNew: 'New partial-delivery order',
  partialOrderIntro:
    'Two to eight lines with partial delivery allowed. After confirmation, Inventory allocates and dispatches each line separately.',
  partialOrderNoCustomer: 'Find and select a customer first.',
  partialOrderLine: 'Line',
  partialOrderChooseProduct: 'Choose an article',
  partialOrderPieces: 'Quantity (EA)',
  partialOrderAddLine: 'Add line',
  partialOrderRemoveLine: 'Remove line',
  partialOrderClose: 'Close',
  partialOrderSaving: 'Saving the draft…',
  partialOrderSaved: 'Draft saved. It is not confirmed yet.',
  partialOrderSavedLines: 'Lines as saved by Sales',
  partialOrderConfirm: 'Confirm order',
  partialOrderConfirmHint:
    'Confirmation assigns the order number and freezes the lines. It cannot be undone here.',
  partialOrderConfirming: 'Confirming the order…',
  partialOrderConfirmed: 'Order confirmed',
  partialOrderNoConfirmGrant:
    'Confirming requires the Sales order confirmation permission.',
  partialOrderInvalid:
    'Choose an article for every line and enter whole EA from 1 to 1000.',
  partialOrderRejected:
    'Sales rejected the order: the customer or a line is not eligible.',
  partialOrderDenied: 'Sales denied this action.',
  partialOrderDisabled:
    'Partial-delivery orders are not enabled for this installation.',
  partialOrderConflict:
    'The order changed meanwhile. Open it to see its current state.',
  partialOrderUnavailable:
    'Sales could not be reached. Try again; the same command is reused.',
  partialOrderUnverified:
    'Sales returned a response that does not match the request; it is not shown.',
  partialOrderNoProducts: 'No orderable articles could be loaded.',
  partialDelivery: 'Partial delivery',
  partialDraft:
    'This order is unconfirmed. Confirmation is required before allocating or dispatching stock.',
  partialEvidenceIntro:
    'Sales records the requested quantity. Inventory records current holds and actual dispatches. Remaining includes held and backordered pieces.',
  partialRequested: 'Requested',
  partialHeld: 'Allocated (held)',
  partialDispatched: 'Dispatched',
  partialRemaining: 'Remaining',
  partialBackordered: 'Backordered',
  partialSelectedLine: 'Work on line',
  partialWarehouse: 'Warehouse',
  partialUnknown: 'Unknown — no partial allocation read back.',
  partialOtherClaim:
    'Inventory reports a claim from another reservation workflow.',
  partialStale:
    'Evidence is stale or the owner rejected the reviewed change. Read current evidence before reviewing again.',
  partialRefresh: 'Refresh fulfillment evidence',
  partialCheckOutcome: 'Check recorded outcome',
  partialRefreshJournal: 'Refresh journal entry',
  partialEntryMissing:
    'No matching posting was read back. The outcome is still unknown.',
  partialReadOnly: 'The current scope has read-only access to this line.',
  partialChooseWarehouse: 'Choose a warehouse for this line',
  partialAdmissionMeaning:
    'Choose where to allocate available stock. Any shortage stays open. This action does not dispatch stock.',
  partialApplyAdmission: 'Allocate available stock',
  partialReviewDispatch: 'Review dispatch',
  partialApplyDispatch: 'Post reviewed dispatch',
  partialDispatchQuantity: 'Pieces to dispatch',
  partialDispatchMeaning:
    'Posts a physical outflow from this line’s held stock only. It does not record delivery to the customer.',
  partialReviewAllocate: 'Review allocation of backorder',
  partialApplyAllocate: 'Allocate to backorder',
  partialAllocateMeaning:
    'Inventory holds eligible free stock up to the open shortage. Dispatch requires a separate decision.',
  partialRetryExact: 'Retry exact command',
  partialLayoutRevision: 'Warehouse revision',
  partialOrderRevision: 'Sales revision',
  partialPositionRevision: 'Fulfillment revision',
  partialPositionEvidence: 'Inventory references and evidence',
  partialConfirmationEvent: 'Sales confirmation event',
  partialWarehouseStock: 'Open shipping warehouse stock',
  partialJournal: 'Fulfillment journal entry',
  partialDispatchEntry: 'Recorded dispatch',
  partialAllocationEntry: 'Recorded allocation',
  partialHistorical:
    'Position immediately after this posting. For current quantities, read fulfillment evidence above.',
  partialReceive: 'Receive stock from another warehouse',
  partialReceiptMeaning:
    'An internal transfer posts both the source outflow and the receipt here. Received stock is free until you allocate it to this line.',
  partialSourceWarehouse: 'Source warehouse',
  partialSourceBin: 'Source bin',
  partialDestinationBin: 'Receiving bin',
  partialTransferQuantity: 'Pieces to receive',
  partialInvalidTransfer:
    'Choose both bins and enter whole pieces up to the backordered quantity.',
  partialReviewReceipt: 'Review internal receipt',
  partialApplyReceipt: 'Post reviewed transfer',
  partialReceiptPosted: 'Inventory receipt recorded',
  partialReceiptEntry: 'Inventory transfer journal entry',
  partialReceiptNext:
    'Return to this line to allocate the received stock. The receipt has not allocated or dispatched any pieces.',
  partialReceiptJournal: 'Open receiving warehouse journal',
  partialReturnToLine: 'Return to this order line',
};

export const partialFulfillmentDe = {
  partialOrderNew: 'Neuer Auftrag mit Teillieferung',
  partialOrderIntro:
    'Zwei bis acht Positionen, Teillieferung erlaubt. Nach der Bestätigung reserviert und versendet das Lager jede Position einzeln.',
  partialOrderNoCustomer: 'Suchen und wählen Sie zuerst einen Kunden.',
  partialOrderLine: 'Position',
  partialOrderChooseProduct: 'Artikel wählen',
  partialOrderPieces: 'Menge (EA)',
  partialOrderAddLine: 'Position hinzufügen',
  partialOrderRemoveLine: 'Position entfernen',
  partialOrderClose: 'Schließen',
  partialOrderSaving: 'Entwurf wird gespeichert…',
  partialOrderSaved: 'Entwurf gespeichert. Er ist noch nicht bestätigt.',
  partialOrderSavedLines: 'Positionen, wie Sales sie gespeichert hat',
  partialOrderConfirm: 'Auftrag bestätigen',
  partialOrderConfirmHint:
    'Die Bestätigung vergibt die Auftragsnummer und friert die Positionen ein. Sie kann hier nicht rückgängig gemacht werden.',
  partialOrderConfirming: 'Auftrag wird bestätigt…',
  partialOrderConfirmed: 'Auftrag bestätigt',
  partialOrderNoConfirmGrant:
    'Zum Bestätigen ist die Berechtigung zur Auftragsbestätigung in Sales nötig.',
  partialOrderInvalid:
    'Wählen Sie für jede Position einen Artikel und geben Sie ganze EA von 1 bis 1000 ein.',
  partialOrderRejected:
    'Sales hat den Auftrag abgelehnt: Kunde oder eine Position ist nicht zulässig.',
  partialOrderDenied: 'Sales hat diese Aktion verweigert.',
  partialOrderDisabled:
    'Aufträge mit Teillieferung sind in dieser Installation nicht aktiviert.',
  partialOrderConflict:
    'Der Auftrag wurde inzwischen geändert. Öffnen Sie ihn, um den aktuellen Stand zu sehen.',
  partialOrderUnavailable:
    'Sales ist nicht erreichbar. Versuchen Sie es erneut; derselbe Befehl wird wiederverwendet.',
  partialOrderUnverified:
    'Die Antwort von Sales passt nicht zur Anfrage und wird nicht angezeigt.',
  partialOrderNoProducts:
    'Es konnten keine bestellbaren Artikel geladen werden.',
  partialDelivery: 'Teillieferung',
  partialDraft:
    'Dieser Auftrag ist unbestätigt. Bestand kann erst nach Bestätigung zugeteilt oder versandt werden.',
  partialEvidenceIntro:
    'Der Vertrieb erfasst die angeforderte Menge. Die Lagerverwaltung erfasst aktuelle Zuteilungen und gebuchte Versände. Die Restmenge umfasst zugeteilte und rückständige Stücke.',
  partialRequested: 'Angefordert',
  partialHeld: 'Zugeteilt (reserviert)',
  partialDispatched: 'Versandt',
  partialRemaining: 'Restmenge',
  partialBackordered: 'Rückstand',
  partialSelectedLine: 'Position bearbeiten',
  partialWarehouse: 'Lager',
  partialUnknown: 'Unbekannt — keine Teilzuteilung abrufbar.',
  partialOtherClaim:
    'Die Lagerverwaltung meldet eine Belegung durch einen anderen Reservierungsprozess.',
  partialStale:
    'Der Nachweis ist veraltet oder der Dienst hat die geprüfte Änderung abgelehnt. Rufen Sie den aktuellen Stand vor einer erneuten Prüfung ab.',
  partialRefresh: 'Nachweise aktualisieren',
  partialCheckOutcome: 'Gebuchtes Ergebnis prüfen',
  partialRefreshJournal: 'Journalbeleg aktualisieren',
  partialEntryMissing:
    'Keine passende Buchung abrufbar. Das Ergebnis ist weiterhin unbekannt.',
  partialReadOnly:
    'Im aktuellen Bereich haben Sie für diese Position nur Leserechte.',
  partialChooseWarehouse: 'Lager für diese Position wählen',
  partialAdmissionMeaning:
    'Wählen Sie das Lager für die Zuteilung des verfügbaren Bestands. Die Fehlmenge bleibt offen. Dabei erfolgt kein Versand.',
  partialApplyAdmission: 'Verfügbaren Bestand zuteilen',
  partialReviewDispatch: 'Versand prüfen',
  partialApplyDispatch: 'Geprüften Versand buchen',
  partialDispatchQuantity: 'Stück zum Versand',
  partialDispatchMeaning:
    'Bucht einen physischen Abgang aus dem reservierten Bestand dieser Position. Die Zustellung an den Kunden wird damit nicht erfasst.',
  partialReviewAllocate: 'Zuteilung zum Rückstand prüfen',
  partialApplyAllocate: 'Rückstand zuteilen',
  partialAllocateMeaning:
    'Die Lagerverwaltung reserviert geeigneten freien Bestand bis zur offenen Fehlmenge. Der Versand erfordert eine gesonderte Entscheidung.',
  partialRetryExact: 'Denselben Auftrag erneut senden',
  partialLayoutRevision: 'Lagerrevision',
  partialOrderRevision: 'Vertriebsrevision',
  partialPositionRevision: 'Abwicklungsrevision',
  partialPositionEvidence: 'Lagernachweise und Referenzen',
  partialConfirmationEvent: 'Bestätigungsereignis des Vertriebs',
  partialWarehouseStock: 'Bestand im Versandlager öffnen',
  partialJournal: 'Journalbeleg zur Auftragsabwicklung',
  partialDispatchEntry: 'Gebuchter Versand',
  partialAllocationEntry: 'Gebuchte Zuteilung',
  partialHistorical:
    'Stand direkt nach dieser Buchung. Die aktuellen Mengen stehen in den Nachweisen oben.',
  partialReceive: 'Bestand aus einem anderen Lager empfangen',
  partialReceiptMeaning:
    'Eine Umlagerung bucht den Abgang im Quelllager und den Eingang hier. Der empfangene Bestand bleibt bis zur Zuteilung frei.',
  partialSourceWarehouse: 'Quelllager',
  partialSourceBin: 'Quellplatz',
  partialDestinationBin: 'Empfangsplatz',
  partialTransferQuantity: 'Stück zum Empfang',
  partialInvalidTransfer:
    'Wählen Sie beide Lagerplätze und geben Sie eine ganze Stückzahl bis zur Rückstandsmenge ein.',
  partialReviewReceipt: 'Internen Wareneingang prüfen',
  partialApplyReceipt: 'Geprüfte Umlagerung buchen',
  partialReceiptPosted: 'Wareneingang gebucht',
  partialReceiptEntry: 'Journalbeleg zur Umlagerung',
  partialReceiptNext:
    'Kehren Sie zur Position zurück, um den Bestand zuzuteilen. Durch den Eingang wurde kein Bestand zugeteilt oder versandt.',
  partialReceiptJournal: 'Journal des Empfangslagers öffnen',
  partialReturnToLine: 'Zurück zu dieser Auftragsposition',
} satisfies Record<keyof typeof partialFulfillmentEn, string>;
