// Proposed delivery dates for orders and quotations (erp4us#714/#715,
// erp4us-ui#418).
export const deliveryDateEn = {
  deliveryPropose: 'Propose delivery date',
  deliveryAsk: 'When can we deliver?',
  deliveryReadOnly:
    'Asking reserves and orders nothing. Dates come from stock, open purchase orders and supplier lead times.',
  deliveryLoading: 'Checking stock and purchasing…',
  deliveryRetry: 'Check again',
  deliveryEarliest: 'Earliest delivery date',
  deliveryUnknown: 'Unknown',
  deliveryUnknownHelp: 'a line has no date, so the order gets none.',
  deliveryBlocked:
    'Stock has not taken over the latest order change yet. Check again shortly before using the date.',
  deliveryLines: 'Lines and their dates',
  deliveryUse: 'Use this date',
  deliveryUnknownArticle: 'Unknown article',
  deliveryNoLeadTime: 'No lead time from a preferred supplier',
  deliverySupplierUnavailable: 'The preferred supplier is no longer a supplier',
  deliveryFromReserved: '{quantity} already reserved',
  deliveryFromStock: '{quantity} from stock',
  deliveryFromPoConfirmed: '{quantity} on {order}, confirmed for {date}',
  deliveryFromPoExpected: '{quantity} on {order}, expected {date}',
  deliveryFromNewPurchase:
    '{quantity} by new purchase from {supplier}, {days} days lead time ({date})',
  deliveryPoDraft: 'a purchase order draft',
  deliveryDenied:
    'You cannot see stock and purchasing in this company, so no date can be proposed.',
  deliveryMissing: 'No purchase has been planned for this order yet.',
  deliveryFailed: 'The delivery date could not be checked. Try again.',
  deliverySaved: 'The delivery date was set.',
  deliveryShort: 'Delivery',
  taskDeliveryDate: 'Propose delivery date',
  assistantProposalDeliveryDate: 'Prepared: delivery date',
  assistantDeliverySet: 'Set delivery date',
  assistantFactDeliveryDate: 'Delivery date',
};

export const deliveryDateDe: typeof deliveryDateEn = {
  deliveryPropose: 'Liefertermin vorschlagen',
  deliveryAsk: 'Wann können wir liefern?',
  deliveryReadOnly:
    'Die Abfrage reserviert und bestellt nichts. Die Termine kommen aus Bestand, offenen Bestellungen und Lieferzeiten der Lieferanten.',
  deliveryLoading: 'Bestand und Einkauf werden geprüft …',
  deliveryRetry: 'Erneut prüfen',
  deliveryEarliest: 'Frühester Liefertermin',
  deliveryUnknown: 'Unbekannt',
  deliveryUnknownHelp:
    'eine Position hat keinen Termin, daher bekommt der Auftrag keinen.',
  deliveryBlocked:
    'Das Lager hat die letzte Auftragsänderung noch nicht übernommen. Bitte vor dem Übernehmen kurz erneut prüfen.',
  deliveryLines: 'Positionen und ihre Termine',
  deliveryUse: 'Diesen Termin übernehmen',
  deliveryUnknownArticle: 'Unbekannter Artikel',
  deliveryNoLeadTime: 'Keine Lieferzeit eines bevorzugten Lieferanten',
  deliverySupplierUnavailable:
    'Der bevorzugte Lieferant ist kein Lieferant mehr',
  deliveryFromReserved: '{quantity} bereits reserviert',
  deliveryFromStock: '{quantity} aus dem Bestand',
  deliveryFromPoConfirmed: '{quantity} auf {order}, bestätigt für {date}',
  deliveryFromPoExpected: '{quantity} auf {order}, erwartet {date}',
  deliveryFromNewPurchase:
    '{quantity} per Neubestellung bei {supplier}, {days} Tage Lieferzeit ({date})',
  deliveryPoDraft: 'einem Bestellentwurf',
  deliveryDenied:
    'Sie sehen in dieser Firma Bestand und Einkauf nicht, daher kann kein Termin vorgeschlagen werden.',
  deliveryMissing: 'Für diesen Auftrag ist noch kein Einkauf geplant.',
  deliveryFailed:
    'Der Liefertermin konnte nicht geprüft werden. Bitte erneut versuchen.',
  deliverySaved: 'Der Liefertermin wurde gesetzt.',
  deliveryShort: 'Lieferung',
  taskDeliveryDate: 'Liefertermin vorschlagen',
  assistantProposalDeliveryDate: 'Vorbereitet: Liefertermin',
  assistantDeliverySet: 'Liefertermin setzen',
  assistantFactDeliveryDate: 'Liefertermin',
};
