// Purchasing for a confirmed Sales order (erp4us#660, erp4us-ui#349).
export const orderPurchasingEn = {
  orderPurchaseList: 'Purchase orders for Sales orders',
  orderPurchaseListIntro:
    'Purchase orders Procurement raised for confirmed Sales orders. Overdue means issued, past the expected date and not fully received.',
  orderPurchaseListOverdueOnly: 'Overdue only',
  orderPurchaseListRetry: 'Read purchase orders for Sales orders again',
  orderPurchaseListEmpty: 'No purchase orders were raised for Sales orders.',
  orderPurchaseListNoOverdue: 'No purchase order is overdue.',
  orderPurchaseListOrder: 'Purchase order',
  orderPurchaseListSupplier: 'Supplier',
  orderPurchaseListSalesOrder: 'Sales order',
  orderPurchaseListOpenSalesOrder: 'Open Sales order',
  orderPurchasing: 'What is missing',
  orderPurchasingIntro:
    'Procurement compares what the order needs with the stock reserved for it and the purchase orders raised for it. Nothing is reserved or ordered by reading.',
  orderPurchasingPart: 'Part',
  orderPurchasingNeeded: 'Needed',
  orderPurchasingInStock: 'In stock',
  orderPurchasingAvailable: 'Free',
  orderPurchasingReserved: 'Reserved',
  orderPurchasingDrafted: 'Drafted',
  orderPurchasingOrdered: 'Ordered',
  orderPurchasingMissing: 'Missing',
  orderPurchasingNotTracked: 'not tracked',
  orderPurchasingNothingMissing: 'Nothing is missing for this order.',
  orderPurchasingBlocked:
    'Inventory has a later change of this order that it could not apply yet. The figures show the last applied state.',
  orderPurchasingCancelled:
    'Sales cancelled this order. Its released lines are not shown.',
  orderPurchasingDenied:
    'This organization does not let you read what is missing for this order.',
  orderPurchasingMissingOrder: 'Procurement does not know this order.',
  orderPurchasingUnavailable:
    'Procurement could not report what is missing. Try again later.',
  orderPurchasingPropose: 'Order the missing parts',
  orderPurchasingProposal: 'Proposed purchase orders',
  orderPurchasingProposalIntro:
    'One purchase order per preferred supplier, priced with the article purchase price. Nothing is saved until you create the drafts; no supplier is contacted.',
  orderPurchasingExpected: 'Expected',
  orderPurchasingLeadTime: 'Lead time',
  orderPurchasingDays: 'days',
  orderPurchasingUnitPrice: 'Unit price',
  orderPurchasingNet: 'Net',
  orderPurchasingTotal: 'Total',
  orderPurchasingUnresolved: 'Parts that cannot be proposed',
  orderPurchasingReason_unknown_article: 'No article in Master Data',
  orderPurchasingReason_no_preferred_supplier:
    'No preferred supplier on the article',
  orderPurchasingReason_supplier_unavailable:
    'The preferred supplier is not available',
  orderPurchasingReason_no_purchase_price: 'No purchase price on the article',
  orderPurchasingReason_price_unit_mismatch:
    'The purchase price is not per piece',
  orderPurchasingNoProposal: 'No purchase order can be proposed.',
  orderPurchasingProposalDenied:
    'Proposing purchase orders also needs article and partner read access.',
  orderPurchasingCreate: 'Create draft purchase orders',
  orderPurchasingCreating: 'Creating the drafts…',
  orderPurchasingConflict:
    'Another command changed the purchase orders of this order. The proposal was read again; review it and create the drafts again.',
  orderPurchasingUnknown:
    'Procurement did not confirm the result. Create the drafts again; the same command is not applied twice.',
  orderPurchasingWriteDenied:
    'This organization does not let you create or change these purchase orders.',
  orderPurchasingInvalid: 'Procurement did not accept the command.',
  orderPurchasingOrders: 'Purchase orders for this order',
  orderPurchasingNoOrders: 'No purchase orders were raised for this order.',
  orderPurchasingDraft: 'Draft',
  orderPurchasingIssued: 'Issued',
  orderPurchasingCancelledState: 'Cancelled',
  orderPurchasingOverdue: 'Overdue',
  orderPurchasingIssue: 'Issue',
  orderPurchasingIssueConfirm: 'Issue this purchase order',
  orderPurchasingIssueHelp:
    'Procurement assigns the purchase order number and sets the expected date from today plus the longest lead time. Nothing is sent to the supplier.',
  orderPurchasingCancel: 'Cancel',
  orderPurchasingCancelConfirm: 'Cancel this purchase order',
  orderPurchasingCancelReason: 'Reason',
  orderPurchasingCancelHelp:
    'The quantities count as missing again. The reason is kept with the purchase order.',
  orderPurchasingReasonRequired:
    'Enter a reason of at most 500 characters without line breaks.',
  orderPurchasingStale:
    'The purchase order changed in the meantime. The list was read again.',
};

export const orderPurchasingDe: Record<keyof typeof orderPurchasingEn, string> =
  {
    orderPurchaseList: 'Bestellungen zu Kundenaufträgen',
    orderPurchaseListIntro:
      'Bestellungen, die Procurement für bestätigte Kundenaufträge angelegt hat. Überfällig heißt: ausgelöst, Liefertermin überschritten und nicht vollständig eingegangen.',
    orderPurchaseListOverdueOnly: 'Nur überfällige',
    orderPurchaseListRetry: 'Bestellungen zu Kundenaufträgen neu lesen',
    orderPurchaseListEmpty:
      'Für Kundenaufträge wurden keine Bestellungen angelegt.',
    orderPurchaseListNoOverdue: 'Keine Bestellung ist überfällig.',
    orderPurchaseListOrder: 'Bestellung',
    orderPurchaseListSupplier: 'Lieferant',
    orderPurchaseListSalesOrder: 'Kundenauftrag',
    orderPurchaseListOpenSalesOrder: 'Kundenauftrag öffnen',
    orderPurchasing: 'Was fehlt',
    orderPurchasingIntro:
      'Procurement vergleicht den Bedarf des Auftrags mit dem dafür reservierten Bestand und den dafür angelegten Bestellungen. Das Lesen reserviert und bestellt nichts.',
    orderPurchasingPart: 'Teil',
    orderPurchasingNeeded: 'Bedarf',
    orderPurchasingInStock: 'Am Lager',
    orderPurchasingAvailable: 'Frei',
    orderPurchasingReserved: 'Reserviert',
    orderPurchasingDrafted: 'Im Entwurf',
    orderPurchasingOrdered: 'Bestellt',
    orderPurchasingMissing: 'Fehlt',
    orderPurchasingNotTracked: 'nicht geführt',
    orderPurchasingNothingMissing: 'Für diesen Auftrag fehlt nichts.',
    orderPurchasingBlocked:
      'Inventory hat eine spätere Änderung dieses Auftrags noch nicht übernehmen können. Die Zahlen zeigen den zuletzt übernommenen Stand.',
    orderPurchasingCancelled:
      'Sales hat diesen Auftrag storniert. Freigegebene Positionen werden nicht gezeigt.',
    orderPurchasingDenied:
      'Diese Organisation erlaubt dir nicht zu lesen, was für diesen Auftrag fehlt.',
    orderPurchasingMissingOrder: 'Procurement kennt diesen Auftrag nicht.',
    orderPurchasingUnavailable:
      'Procurement konnte nicht melden, was fehlt. Versuche es später erneut.',
    orderPurchasingPropose: 'Fehlende Teile bestellen',
    orderPurchasingProposal: 'Vorgeschlagene Bestellungen',
    orderPurchasingProposalIntro:
      'Eine Bestellung je bevorzugtem Lieferanten, bepreist mit dem Einkaufspreis des Artikels. Gespeichert wird erst, wenn du die Entwürfe anlegst; kein Lieferant wird kontaktiert.',
    orderPurchasingExpected: 'Erwartet',
    orderPurchasingLeadTime: 'Lieferzeit',
    orderPurchasingDays: 'Tage',
    orderPurchasingUnitPrice: 'Stückpreis',
    orderPurchasingNet: 'Netto',
    orderPurchasingTotal: 'Summe',
    orderPurchasingUnresolved: 'Teile ohne Vorschlag',
    orderPurchasingReason_unknown_article: 'Kein Artikel in Master Data',
    orderPurchasingReason_no_preferred_supplier:
      'Kein bevorzugter Lieferant am Artikel',
    orderPurchasingReason_supplier_unavailable:
      'Der bevorzugte Lieferant ist nicht verfügbar',
    orderPurchasingReason_no_purchase_price: 'Kein Einkaufspreis am Artikel',
    orderPurchasingReason_price_unit_mismatch:
      'Der Einkaufspreis gilt nicht pro Stück',
    orderPurchasingNoProposal: 'Es lässt sich keine Bestellung vorschlagen.',
    orderPurchasingProposalDenied:
      'Für Bestellvorschläge brauchst du zusätzlich Lesezugriff auf Artikel und Partner.',
    orderPurchasingCreate: 'Bestellentwürfe anlegen',
    orderPurchasingCreating: 'Entwürfe werden angelegt…',
    orderPurchasingConflict:
      'Ein anderer Befehl hat die Bestellungen dieses Auftrags geändert. Der Vorschlag wurde neu gelesen; prüfe ihn und lege die Entwürfe erneut an.',
    orderPurchasingUnknown:
      'Procurement hat das Ergebnis nicht bestätigt. Lege die Entwürfe erneut an; derselbe Befehl wird nicht doppelt ausgeführt.',
    orderPurchasingWriteDenied:
      'Diese Organisation erlaubt dir nicht, diese Bestellungen anzulegen oder zu ändern.',
    orderPurchasingInvalid: 'Procurement hat den Befehl nicht angenommen.',
    orderPurchasingOrders: 'Bestellungen zu diesem Auftrag',
    orderPurchasingNoOrders: 'Zu diesem Auftrag gibt es keine Bestellungen.',
    orderPurchasingDraft: 'Entwurf',
    orderPurchasingIssued: 'Ausgelöst',
    orderPurchasingCancelledState: 'Storniert',
    orderPurchasingOverdue: 'Überfällig',
    orderPurchasingIssue: 'Auslösen',
    orderPurchasingIssueConfirm: 'Diese Bestellung auslösen',
    orderPurchasingIssueHelp:
      'Procurement vergibt die Bestellnummer und setzt den Liefertermin auf heute plus die längste Lieferzeit. An den Lieferanten wird nichts gesendet.',
    orderPurchasingCancel: 'Stornieren',
    orderPurchasingCancelConfirm: 'Diese Bestellung stornieren',
    orderPurchasingCancelReason: 'Grund',
    orderPurchasingCancelHelp:
      'Die Mengen zählen wieder als fehlend. Der Grund bleibt an der Bestellung.',
    orderPurchasingReasonRequired:
      'Gib einen Grund mit höchstens 500 Zeichen ohne Zeilenumbruch ein.',
    orderPurchasingStale:
      'Die Bestellung wurde inzwischen geändert. Die Liste wurde neu gelesen.',
  };
