// Purchasing for a confirmed Sales order (erp4us#660, erp4us-ui#349).
export const orderPurchasingEn = {
  orderPurchaseList: 'Purchase orders for Sales orders and stock',
  orderPurchaseListRetry: 'Read these purchase orders again',
  orderPurchaseListEmpty:
    'No purchase orders were raised for Sales orders or for stock.',
  orderPurchaseListNoOverdue: 'No purchase order is overdue.',
  orderPurchaseListOrder: 'Purchase order',
  orderPurchaseListSupplier: 'Supplier',
  orderPurchaseListSalesOrder: 'Bought for',
  orderPurchaseListForStock: 'For stock',
  orderPurchaseListOpenSalesOrder: 'Open Sales order',
  orderPurchasing: 'What is missing',
  orderPurchasingPart: 'Part',
  orderPurchasingPromised: 'Promised',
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
  orderPurchasingMissingOrder:
    'No purchase has been planned for this order yet.',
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
  orderPurchasingReason_discontinued:
    'Article discontinued. Check the replacement with Sales.',
  orderPurchasingReason_incompatible_version:
    'The current version does not meet the order requirement. Check the promised version with Sales.',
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
  orderPurchasingPartlyReceived: 'Partly received',
  orderPurchasingReceived: 'Received',
  orderPurchasingReceivedOf: 'received {received} of {ordered} EA',
  orderPurchasingOpenOf: '{open} of {ordered} EA open; received now (EA)',
  orderPurchasingConfirm: 'Supplier confirmation',
  orderPurchasingConfirmHelp:
    'Record the delivery date the supplier confirmed for the whole order. A later confirmation replaces this one; the order is overdue once the date has passed.',
  orderPurchasingConfirmedDate: 'Confirmed delivery date',
  orderPurchasingSupplierReference: 'Supplier reference',
  orderPurchasingConfirmSave: 'Save supplier confirmation',
  orderPurchasingConfirmInvalid:
    'Enter a date and a supplier reference of at most 64 characters without line breaks.',
  orderPurchasingReceive: 'Receive goods',
  orderPurchasingReceiveHelp:
    'Enter what arrived per line. Inventory adds it to stock and gives it to waiting orders, earliest delivery date first.',
  orderPurchasingReceiveSave: 'Book goods receipt',
  orderPurchasingReceiveInvalid:
    'Enter whole pieces from 1 up to the open quantity for at least one line.',
  orderPurchasingReceiveTooMuch:
    'Inventory did not accept the receipt: more than is open, or a line not on the order.',
  orderPurchasingReceiveUnknown:
    'Inventory did not confirm the receipt. Book it again; the same receipt is not booked twice.',
  orderPurchasingNotInInventory:
    'The warehouse has not received this purchase order yet. Try again in a moment.',
  orderPurchasingNothingOpen: 'Nothing is open on this purchase order.',
  orderPurchasingReceiptBooked: 'Goods receipt booked',
  orderPurchasingServed: 'These orders received the goods:',
  orderPurchasingServedOrder: 'Open Sales order',
  orderPurchasingServedNone:
    'No waiting order needed these goods; they are in stock.',
  orderPurchasingDeliveryDate: 'delivery date',
  purchasingArea: 'Purchasing',
  orderPurchasingSupplierNumber: 'supplier no.',
  reorder: 'Reorder',
  reorderIntro:
    'Articles whose free stock plus what is on order, less what waiting Sales orders need, is below their minimum stock. The proposal buys each back up to its minimum from its preferred supplier.',
  reorderArticles: 'Below minimum stock',
  reorderArticle: 'Article',
  reorderMinimum: 'Minimum',
  reorderOnOrder: 'On order',
  reorderWaiting: 'Needed',
  reorderQuantity: 'Reorder',
  reorderNothing: 'No article is below its minimum stock.',
  reorderIncomplete:
    'Only the first 200 articles with a minimum stock were checked.',
  reorderProposal: 'Proposed purchase orders',
  reorderCreate: 'Create purchase order drafts',
  reorderCreateHelp:
    'Saves each proposed purchase order as a draft for stock. Nothing is sent to a supplier.',
  reorderChanged:
    'What is on order changed meanwhile. The proposal was read again; check it and create the drafts again.',
  reorderDenied: 'Your role cannot read the reorder proposal.',
  reorderUnavailable: 'The reorder proposal could not be read. Try again.',
  reorderRetry: 'Read the proposal again',
  reorderSetMinimum:
    'Set a minimum stock in an article’s commercial facts to have it reordered.',
  stockOrders: 'Purchase orders for stock',
  stockOrdersCreated: 'Drafts created',
  stockOrderNew: 'New purchase order for stock',
  stockOrderNewIntro:
    'A purchase order without a Sales order, with exactly the lines you enter. Article lines go into the warehouse; text lines are bought but never stocked.',
  stockOrderSupplier: 'Supplier',
  stockOrderSupplierChoose: 'Choose the supplier.',
  stockOrderLines: 'Lines',
  stockOrderLineKind: 'Line kind',
  stockOrderLineArticle: 'Article',
  stockOrderLineText: 'Text line',
  stockOrderSku: 'Article no.',
  stockOrderText: 'Description',
  stockOrderQuantity: 'Quantity (pieces)',
  stockOrderPrice: 'Unit price in EUR per piece',
  stockOrderPriceHelp:
    'Optional for an article: empty uses its purchase price. Required for a text line.',
  stockOrderAddLine: 'Add line',
  stockOrderRemoveLine: 'Remove line',
  stockOrderCreate: 'Create draft',
  stockOrderInvalid:
    'Choose a supplier and enter each line: an article no. or a description, whole pieces and a price of up to 3 decimals.',
  stockOrderRefused:
    'Procurement refused the draft: an unknown article, a missing purchase price, more than one currency or a partner that is not a supplier.',
  stockOrderDenied: 'Your role cannot draft purchase orders.',
  stockOrderCreated: 'The draft was saved. Issue it when it is complete.',
  stockOrderIssued: 'The purchase order was issued.',
};

export const orderPurchasingDe: Record<keyof typeof orderPurchasingEn, string> =
  {
    orderPurchaseList: 'Bestellungen zu Kundenaufträgen und für das Lager',
    orderPurchaseListRetry: 'Diese Bestellungen neu lesen',
    orderPurchaseListEmpty:
      'Für Kundenaufträge und das Lager wurden keine Bestellungen angelegt.',
    orderPurchaseListNoOverdue: 'Keine Bestellung ist überfällig.',
    orderPurchaseListOrder: 'Bestellung',
    orderPurchaseListSupplier: 'Lieferant',
    orderPurchaseListSalesOrder: 'Bestellt für',
    orderPurchaseListForStock: 'Für das Lager',
    orderPurchaseListOpenSalesOrder: 'Kundenauftrag öffnen',
    orderPurchasing: 'Was fehlt',
    orderPurchasingPart: 'Teil',
    orderPurchasingPromised: 'Zugesagt',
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
    orderPurchasingMissingOrder:
      'Für diesen Auftrag ist noch kein Einkauf geplant.',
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
    orderPurchasingReason_discontinued:
      'Artikel abgekündigt. Kläre mit dem Vertrieb, welcher Ersatz passt.',
    orderPurchasingReason_incompatible_version:
      'Die aktuelle Version passt nicht zum Auftrag. Prüfe die zugesagte Version mit dem Vertrieb.',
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
    orderPurchasingPartlyReceived: 'Teilweise eingegangen',
    orderPurchasingReceived: 'Eingegangen',
    orderPurchasingReceivedOf: '{received} von {ordered} EA eingegangen',
    orderPurchasingOpenOf:
      '{open} von {ordered} EA offen; jetzt eingegangen (EA)',
    orderPurchasingConfirm: 'Lieferantenbestätigung',
    orderPurchasingConfirmHelp:
      'Erfasse den Liefertermin, den der Lieferant für die ganze Bestellung bestätigt hat. Eine spätere Bestätigung ersetzt diese; nach dem Termin ist die Bestellung überfällig.',
    orderPurchasingConfirmedDate: 'Bestätigter Liefertermin',
    orderPurchasingSupplierReference: 'Referenz des Lieferanten',
    orderPurchasingConfirmSave: 'Lieferantenbestätigung speichern',
    orderPurchasingConfirmInvalid:
      'Gib ein Datum und eine Referenz mit höchstens 64 Zeichen ohne Zeilenumbruch ein.',
    orderPurchasingReceive: 'Wareneingang',
    orderPurchasingReceiveHelp:
      'Gib je Position ein, was angekommen ist. Das Lager bucht es ein und gibt es wartenden Aufträgen, frühester Liefertermin zuerst.',
    orderPurchasingReceiveSave: 'Wareneingang buchen',
    orderPurchasingReceiveInvalid:
      'Gib für mindestens eine Position ganze Stück von 1 bis zur offenen Menge ein.',
    orderPurchasingReceiveTooMuch:
      'Das Lager hat den Eingang nicht angenommen: mehr als offen oder eine Position, die nicht zur Bestellung gehört.',
    orderPurchasingReceiveUnknown:
      'Das Lager hat den Eingang nicht bestätigt. Buche ihn erneut; derselbe Eingang wird nicht doppelt gebucht.',
    orderPurchasingNotInInventory:
      'Das Lager kennt diese Bestellung noch nicht. Versuche es gleich noch einmal.',
    orderPurchasingNothingOpen: 'Auf dieser Bestellung ist nichts mehr offen.',
    orderPurchasingReceiptBooked: 'Wareneingang gebucht',
    orderPurchasingServed: 'Diese Aufträge haben die Ware erhalten:',
    orderPurchasingServedOrder: 'Kundenauftrag öffnen',
    orderPurchasingServedNone:
      'Kein wartender Auftrag brauchte diese Ware; sie liegt am Lager.',
    orderPurchasingDeliveryDate: 'Liefertermin',
    purchasingArea: 'Einkauf',
    orderPurchasingSupplierNumber: 'Lieferanten-Nr.',
    reorder: 'Nachbestellen',
    reorderIntro:
      'Artikel, deren freier Bestand plus Bestelltes, abzüglich des Bedarfs wartender Kundenaufträge, unter dem Mindestbestand liegt. Der Vorschlag kauft jeden beim bevorzugten Lieferanten wieder bis zum Mindestbestand.',
    reorderArticles: 'Unter Mindestbestand',
    reorderArticle: 'Artikel',
    reorderMinimum: 'Mindestbestand',
    reorderOnOrder: 'Bestellt',
    reorderWaiting: 'Bedarf',
    reorderQuantity: 'Nachbestellen',
    reorderNothing: 'Kein Artikel liegt unter seinem Mindestbestand.',
    reorderIncomplete:
      'Nur die ersten 200 Artikel mit Mindestbestand wurden geprüft.',
    reorderProposal: 'Vorgeschlagene Bestellungen',
    reorderCreate: 'Bestellentwürfe anlegen',
    reorderCreateHelp:
      'Speichert jede vorgeschlagene Bestellung als Entwurf für das Lager. An Lieferanten wird nichts gesendet.',
    reorderChanged:
      'Das Bestellte hat sich inzwischen geändert. Der Vorschlag wurde neu gelesen; prüfen Sie ihn und legen Sie die Entwürfe erneut an.',
    reorderDenied: 'Ihre Rolle darf den Nachbestellvorschlag nicht lesen.',
    reorderUnavailable:
      'Der Nachbestellvorschlag konnte nicht gelesen werden. Versuchen Sie es erneut.',
    reorderRetry: 'Vorschlag neu lesen',
    reorderSetMinimum:
      'Hinterlegen Sie in den kaufmännischen Daten eines Artikels einen Mindestbestand, damit er nachbestellt wird.',
    stockOrders: 'Bestellungen für das Lager',
    stockOrdersCreated: 'Angelegte Entwürfe',
    stockOrderNew: 'Neue Bestellung für das Lager',
    stockOrderNewIntro:
      'Eine Bestellung ohne Kundenauftrag, mit genau den Positionen, die Sie eingeben. Artikelpositionen gehen ins Lager; Textpositionen werden gekauft, aber nie eingelagert.',
    stockOrderSupplier: 'Lieferant',
    stockOrderSupplierChoose: 'Wählen Sie den Lieferanten.',
    stockOrderLines: 'Positionen',
    stockOrderLineKind: 'Positionsart',
    stockOrderLineArticle: 'Artikel',
    stockOrderLineText: 'Textposition',
    stockOrderSku: 'Artikelnr.',
    stockOrderText: 'Beschreibung',
    stockOrderQuantity: 'Menge (Stück)',
    stockOrderPrice: 'Stückpreis in EUR',
    stockOrderPriceHelp:
      'Für einen Artikel optional: leer nimmt seinen Einkaufspreis. Für eine Textposition erforderlich.',
    stockOrderAddLine: 'Position hinzufügen',
    stockOrderRemoveLine: 'Position entfernen',
    stockOrderCreate: 'Entwurf anlegen',
    stockOrderInvalid:
      'Wählen Sie einen Lieferanten und füllen Sie jede Position aus: eine Artikelnummer oder eine Beschreibung, ganze Stück und einen Preis mit höchstens 3 Nachkommastellen.',
    stockOrderRefused:
      'Der Einkauf hat den Entwurf abgelehnt: unbekannter Artikel, fehlender Einkaufspreis, mehr als eine Währung oder ein Partner, der kein Lieferant ist.',
    stockOrderDenied: 'Ihre Rolle darf keine Bestellungen entwerfen.',
    stockOrderCreated:
      'Der Entwurf wurde gespeichert. Lösen Sie ihn aus, wenn er vollständig ist.',
    stockOrderIssued: 'Die Bestellung wurde ausgelöst.',
  };
