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
};
