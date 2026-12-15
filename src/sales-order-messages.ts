// Multi-line Sales orders, cancellation and the order confirmation PDF
// (erp4us#657, erp4us-ui#334).
export const salesOrderEn = {
  salesStatusCancelled: 'Cancelled',
  salesOrderLines: 'Order lines',
  salesOrderLineFollowUp: 'Follow-up',
  salesShipmentLink: 'Shipment',
  salesDeliveryDate: 'Requested delivery date',
  salesNoDeliveryDate: 'Not set',
  salesCancellation: 'Cancellation',
  salesCancellationReason: 'Reason',
  salesCancelledAt: 'Cancelled on',
  salesOrderOpenPdf: 'Open order confirmation',
  salesOrderPdfDraft:
    'Sales provides the order confirmation once the order is confirmed.',
  salesOrderPdfUnavailable: 'The order confirmation could not be read.',
  salesOrderMultiLineStages:
    'This order has several lines. Reservation and shipment open per line in the table.',
  salesOrderChange: 'Change order',
  salesOrderChangeHelp:
    'Change the requested delivery date, the quantities or remove lines. Prices and discounts stay; Sales computes the totals again. Confirmed orders change only until something ships.',
  salesOrderRemoveLine: 'Remove line',
  salesOrderNewLine: 'New line',
  salesOrderNewLineHelp:
    'Without a price, Sales prices a new line from the catalog when it saves the change. Review the line and total after saving.',
  salesOrderNewLineInvalid:
    'Choose a product for every new line, with whole pieces from 1 to 1000 and a valid price and discount.',
  salesOrderSaveChange: 'Save change',
  salesOrderChangeInvalid:
    'Enter whole pieces from 1 to 1000 and keep at least one line.',
  salesOrderChangeNothing: 'Nothing changed yet.',
  salesOrderCancel: 'Cancel order',
  salesOrderCancelHelp:
    'Sales cancels the order with your reason. A cancelled order takes no further changes; Inventory releases its reservations.',
  salesOrderConfirmCancel: 'Cancel this order',
  salesOrderCancelReasonRequired: 'Enter a reason of at most 500 characters.',
  salesOrderCommandDenied:
    'This organization does not let you change or cancel this order.',
  salesOrderCommandStale:
    'The order changed in the meantime. Read it again and review your change.',
  salesOrderCommandRefused:
    'Sales refused the command: the order is cancelled, something has shipped, the date is in the past or a quantity is not allowed.',
  salesOrderCommandInvalid: 'Sales did not accept the command.',
  salesOrderCommandUnknown:
    'Sales did not confirm the result. Send the same command again; it is not applied twice.',
};

export const salesOrderDe: Record<keyof typeof salesOrderEn, string> = {
  salesStatusCancelled: 'Storniert',
  salesOrderLines: 'Auftragspositionen',
  salesOrderLineFollowUp: 'Weiter',
  salesShipmentLink: 'Versand',
  salesDeliveryDate: 'Gewünschter Liefertermin',
  salesNoDeliveryDate: 'Nicht festgelegt',
  salesCancellation: 'Stornierung',
  salesCancellationReason: 'Grund',
  salesCancelledAt: 'Storniert am',
  salesOrderOpenPdf: 'Auftragsbestätigung öffnen',
  salesOrderPdfDraft:
    'Sales stellt die Auftragsbestätigung bereit, sobald der Auftrag bestätigt ist.',
  salesOrderPdfUnavailable:
    'Die Auftragsbestätigung konnte nicht gelesen werden.',
  salesOrderMultiLineStages:
    'Dieser Auftrag hat mehrere Positionen. Reservierung und Versand öffnen Sie je Position in der Tabelle.',
  salesOrderChange: 'Auftrag ändern',
  salesOrderChangeHelp:
    'Ändere den gewünschten Liefertermin oder die Mengen, oder entferne Positionen. Preise und Rabatte bleiben; Sales berechnet die Summen neu. Bestätigte Aufträge lassen sich nur ändern, solange nichts versendet ist.',
  salesOrderRemoveLine: 'Position entfernen',
  salesOrderNewLine: 'Neue Position',
  salesOrderNewLineHelp:
    'Ohne Preis bepreist Sales eine neue Position beim Speichern aus dem Katalog. Prüfe Position und Summe nach dem Speichern.',
  salesOrderNewLineInvalid:
    'Wähle für jede neue Position ein Produkt, ganze Stück von 1 bis 1000 sowie einen gültigen Preis und Rabatt.',
  salesOrderSaveChange: 'Änderung speichern',
  salesOrderChangeInvalid:
    'Gib ganze Stück von 1 bis 1000 ein und behalte mindestens eine Position.',
  salesOrderChangeNothing: 'Noch nichts geändert.',
  salesOrderCancel: 'Auftrag stornieren',
  salesOrderCancelHelp:
    'Sales storniert den Auftrag mit deinem Grund. Ein stornierter Auftrag nimmt keine Änderungen mehr an; Inventory gibt seine Reservierungen frei.',
  salesOrderConfirmCancel: 'Diesen Auftrag stornieren',
  salesOrderCancelReasonRequired:
    'Gib einen Grund mit höchstens 500 Zeichen ein.',
  salesOrderCommandDenied:
    'Diese Organisation erlaubt dir nicht, diesen Auftrag zu ändern oder zu stornieren.',
  salesOrderCommandStale:
    'Der Auftrag wurde inzwischen geändert. Lies ihn neu und prüfe deine Änderung.',
  salesOrderCommandRefused:
    'Sales hat den Befehl abgelehnt: Der Auftrag ist storniert, etwas ist versendet, das Datum liegt in der Vergangenheit oder eine Menge ist nicht zulässig.',
  salesOrderCommandInvalid: 'Sales hat den Befehl nicht angenommen.',
  salesOrderCommandUnknown:
    'Sales hat das Ergebnis nicht bestätigt. Sende denselben Befehl erneut; er wird nicht doppelt ausgeführt.',
};
