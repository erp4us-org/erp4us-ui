// Shipping a confirmed Sales order with delivery notes (erp4us#641,
// erp4us-ui#360).
export const orderShippingEn = {
  orderShipping: 'Shipping',
  orderShippingNotShipped: 'Not shipped',
  orderShippingPartlyShipped: 'Partly shipped',
  orderShippingShipped: 'Shipped',
  orderShippingNoFulfillment:
    'Sales reports no shipped quantities for this order yet.',
  orderShippingLine: 'Line',
  orderShippingOrdered: 'Ordered',
  orderShippingDone: 'Shipped',
  orderShippingOpen: 'Open',
  orderShippingReady: 'Ready to ship',
  orderShippingWaiting: 'Waiting for stock',
  orderShippingNow: 'Ship now',
  orderShippingShipments: 'Shipments',
  orderShippingVersions: 'Versions shipped',
  orderShippingHistoryDenied:
    'You may not read shipped versions for this order.',
  orderShippingHistoryMissing:
    'The warehouse has no shipment record for this order. Check the delivery note.',
  orderShippingHistoryStale:
    'Some deliveries do not match the warehouse records. Check the delivery notes and try again.',
  orderShippingHistoryUnavailable:
    'The shipped versions could not be verified. Try again.',
  orderShippingNoShipments: 'Nothing has shipped yet.',
  orderShippingNote: 'Delivery note {note}',
  orderShippingShippedAt: 'shipped {date}',
  orderShippingOpenNote: 'Open delivery note {note}',
  orderShippingNoteMissing:
    'Sales has not received this shipment yet. Try again in a moment.',
  orderShippingNoteDenied: 'You may not read delivery notes of this order.',
  orderShippingNoteUnavailable: 'Sales could not provide the delivery note.',
  orderShippingStart: 'Ship…',
  orderShippingPanel: 'Ship from reserved stock',
  orderShippingPanelIntro:
    'Enter what leaves the warehouse now. Lines left at 0 do not ship.',
  orderShippingQuantity: 'Quantity for {line}',
  orderShippingNothingReady: 'No reserved stock is ready to ship.',
  orderShippingInvalidQuantity:
    'Enter whole pieces from 0 up to the ready quantity, and at least one piece in total.',
  orderShippingConfirm: 'Ship now ({count} EA)',
  orderShippingCancel: 'Close',
  orderShippingSending: 'Inventory is recording the shipment…',
  orderShippingRecorded:
    'Inventory recorded delivery note {note}. Sales shows it shortly.',
  orderShippingReadDenied: 'You may not read the reserved stock of this order.',
  orderShippingReadMissing: 'Inventory has no open lines of this order.',
  orderShippingReadUnavailable:
    'Inventory could not report what is ready to ship.',
  orderShippingWriteDenied: 'You may not ship this order.',
  orderShippingConflict:
    'Inventory refused: the order is cancelled, waits for a change, or a line is held by other warehouse work. The figures were read again.',
  orderShippingInvalid:
    'Inventory refused these quantities: more than is reserved, or a line no longer on the order. The figures were read again.',
  orderShippingUnknown:
    'The answer from Inventory was lost. Ship again: the same shipment is not recorded twice.',
  orderShippingRetry: 'Read shipping again',
  orderShippingSerials: 'Serial numbers for {line}',
  orderShippingSerialsHelp:
    'Enter the serial number of each unit that ships now. The delivery note lists them.',
  orderShippingSerialUnit: 'Unit {n}',
  orderShippingSerialList: 'S/N: {serials}',
  orderShippingSerialsMissing:
    'Enter one serial number per unit, up to 64 characters each.',
  orderShippingSerialsTwice: 'Each serial number can be entered only once.',
  orderShippingSerialTaken:
    'Serial number {serial} already shipped for this article. Check the number.',
  orderShippingSerialRefused:
    'Inventory refused the serial numbers: an article now needs them or no longer takes them. The figures were read again.',
};

export const orderShippingDe: Record<keyof typeof orderShippingEn, string> = {
  orderShipping: 'Versand',
  orderShippingNotShipped: 'Nicht versandt',
  orderShippingPartlyShipped: 'Teilweise versandt',
  orderShippingShipped: 'Versandt',
  orderShippingNoFulfillment:
    'Sales meldet für diesen Auftrag noch keine versandten Mengen.',
  orderShippingLine: 'Position',
  orderShippingOrdered: 'Bestellt',
  orderShippingDone: 'Versandt',
  orderShippingOpen: 'Offen',
  orderShippingReady: 'Versandbereit',
  orderShippingWaiting: 'Wartet auf Bestand',
  orderShippingNow: 'Jetzt versenden',
  orderShippingShipments: 'Sendungen',
  orderShippingVersions: 'Versandte Versionen',
  orderShippingHistoryDenied:
    'Du darfst die versandten Versionen dieses Auftrags nicht lesen.',
  orderShippingHistoryMissing:
    'Das Lager hat für diesen Auftrag keine Sendung erfasst. Prüfe den Lieferschein.',
  orderShippingHistoryStale:
    'Einige Lieferungen stimmen nicht mit den Lagerdaten überein. Prüfe die Lieferscheine und versuche es erneut.',
  orderShippingHistoryUnavailable:
    'Die versandten Versionen konnten nicht geprüft werden. Versuche es erneut.',
  orderShippingNoShipments: 'Noch nichts versandt.',
  orderShippingNote: 'Lieferschein {note}',
  orderShippingShippedAt: 'versandt {date}',
  orderShippingOpenNote: 'Lieferschein {note} öffnen',
  orderShippingNoteMissing:
    'Sales kennt diese Sendung noch nicht. Versuch es gleich noch einmal.',
  orderShippingNoteDenied:
    'Du darfst Lieferscheine dieses Auftrags nicht lesen.',
  orderShippingNoteUnavailable:
    'Sales konnte den Lieferschein nicht bereitstellen.',
  orderShippingStart: 'Versenden…',
  orderShippingPanel: 'Aus reserviertem Bestand versenden',
  orderShippingPanelIntro:
    'Gib ein, was jetzt das Lager verlässt. Positionen mit 0 werden nicht versandt.',
  orderShippingQuantity: 'Menge für {line}',
  orderShippingNothingReady: 'Kein reservierter Bestand ist versandbereit.',
  orderShippingInvalidQuantity:
    'Gib ganze Stück von 0 bis zur versandbereiten Menge ein, insgesamt mindestens ein Stück.',
  orderShippingConfirm: 'Jetzt versenden ({count} EA)',
  orderShippingCancel: 'Schließen',
  orderShippingSending: 'Inventory erfasst die Sendung …',
  orderShippingRecorded:
    'Inventory hat Lieferschein {note} erfasst. Sales zeigt ihn in Kürze.',
  orderShippingReadDenied:
    'Du darfst den reservierten Bestand dieses Auftrags nicht lesen.',
  orderShippingReadMissing:
    'Inventory hat keine offenen Positionen dieses Auftrags.',
  orderShippingReadUnavailable:
    'Inventory konnte nicht melden, was versandbereit ist.',
  orderShippingWriteDenied: 'Du darfst diesen Auftrag nicht versenden.',
  orderShippingConflict:
    'Inventory hat abgelehnt: Der Auftrag ist storniert, wartet auf eine Änderung oder eine Position ist durch andere Lagerarbeit gebunden. Die Zahlen wurden neu gelesen.',
  orderShippingInvalid:
    'Inventory hat diese Mengen abgelehnt: mehr als reserviert oder eine Position, die nicht mehr im Auftrag steht. Die Zahlen wurden neu gelesen.',
  orderShippingUnknown:
    'Die Antwort von Inventory ging verloren. Versende erneut: Dieselbe Sendung wird nicht doppelt erfasst.',
  orderShippingRetry: 'Versand neu lesen',
  orderShippingSerials: 'Seriennummern für {line}',
  orderShippingSerialsHelp:
    'Gib die Seriennummer jedes Stücks ein, das jetzt versandt wird. Der Lieferschein führt sie auf.',
  orderShippingSerialUnit: 'Stück {n}',
  orderShippingSerialList: 'Seriennr.: {serials}',
  orderShippingSerialsMissing:
    'Gib je Stück eine Seriennummer ein, jeweils bis 64 Zeichen.',
  orderShippingSerialsTwice: 'Jede Seriennummer darf nur einmal vorkommen.',
  orderShippingSerialTaken:
    'Seriennummer {serial} wurde für diesen Artikel schon versandt. Prüfe die Nummer.',
  orderShippingSerialRefused:
    'Inventory hat die Seriennummern abgelehnt: Ein Artikel braucht sie jetzt oder nimmt keine mehr. Die Zahlen wurden neu gelesen.',
};
