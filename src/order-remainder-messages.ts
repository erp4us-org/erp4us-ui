// Cancel the open rest of a partly shipped order (erp4us#710, erp4us-ui#414).
export const orderRemainderEn = {
  remainderCancel: 'Cancel the rest',
  remainderHelp:
    'The customer keeps what was delivered. Each line goes down to what shipped unless you set another quantity. Reserved pieces go to the next waiting orders.',
  remainderNothingShipped:
    'Nothing of this order was delivered yet. Use “Cancel order” to cancel the whole order.',
  remainderLine: 'Line',
  remainderOrdered: 'Ordered',
  remainderDelivered: 'Delivered',
  remainderOpen: 'Open',
  remainderNewQuantity: 'New quantity',
  remainderReason: 'Reason',
  remainderConfirm: 'Cancel the rest',
  remainderKeep: 'Keep',
  remainderReasonRequired: 'Enter a reason of up to 500 characters.',
  remainderInvalid:
    'Each new quantity must be between what was delivered and what was ordered.',
  remainderNothing: 'Lower at least one line to cancel part of the rest.',
  remainderRefused:
    'Sales did not cancel the rest: nothing is open any more, a line would go below what was delivered, or the whole order would go. Read the order again.',
  remainderReductions: 'Reductions',
  remainderReducedAt: 'Date',
  remainderReducedBy: 'By',
  remainderYou: 'You',
  remainderRemovedLine: 'Removed line',
  remainderRemovedNamed: '{name} (removed)',
  remainderReduced: 'Reduced',
  taskRemainder: 'Cancel rest',
  assistantProposalRemainder: 'Prepared: cancel the rest of the order',
  assistantFactKeeps: 'New quantity',
};

export const orderRemainderDe: typeof orderRemainderEn = {
  remainderCancel: 'Rest stornieren',
  remainderHelp:
    'Der Kunde behält, was geliefert wurde. Jede Position sinkt auf die gelieferte Menge, außer Sie geben eine andere Menge an. Reservierte Stücke gehen an die nächsten wartenden Aufträge.',
  remainderNothingShipped:
    'Von diesem Auftrag wurde noch nichts geliefert. Bitte mit „Auftrag stornieren“ den ganzen Auftrag stornieren.',
  remainderLine: 'Position',
  remainderOrdered: 'Bestellt',
  remainderDelivered: 'Geliefert',
  remainderOpen: 'Offen',
  remainderNewQuantity: 'Neue Menge',
  remainderReason: 'Grund',
  remainderConfirm: 'Rest stornieren',
  remainderKeep: 'Behalten',
  remainderReasonRequired: 'Bitte einen Grund mit bis zu 500 Zeichen angeben.',
  remainderInvalid:
    'Jede neue Menge muss zwischen gelieferter und bestellter Menge liegen.',
  remainderNothing:
    'Bitte mindestens eine Position verringern, um einen Teil des Rests zu stornieren.',
  remainderRefused:
    'Sales hat den Rest nicht storniert: Es ist nichts mehr offen, eine Position läge unter der gelieferten Menge oder der ganze Auftrag würde entfallen. Bitte den Auftrag neu lesen.',
  remainderReductions: 'Reduzierungen',
  remainderReducedAt: 'Datum',
  remainderReducedBy: 'Von',
  remainderYou: 'Ihnen',
  remainderRemovedLine: 'Entfernte Position',
  remainderRemovedNamed: '{name} (entfernt)',
  remainderReduced: 'Reduziert',
  taskRemainder: 'Rest stornieren',
  assistantProposalRemainder: 'Vorbereitet: Rest des Auftrags stornieren',
  assistantFactKeeps: 'Neue Menge',
};
