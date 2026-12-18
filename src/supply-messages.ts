export const supplyEn = {
  supplyTitle: 'Supply',
  supplyNoReservation:
    'Inventory has not reserved stock for this order line yet.',
  supplyUnavailable: 'The reservation could not be read. Try again later.',
  supplyReserved: 'Fully reserved',
  supplyMissing: 'missing',
  supplyRequested: 'Still needed',
  supplyOrdered: 'Ordered by the customer',
  supplyShipped: 'Shipped',
  supplyFulfilled: 'Fulfilled',
  supplyReservedPieces: 'Reserved in stock',
  supplyOutstanding: 'Still missing',
  supplyMaterialsShort: 'materials short',
  supplyMaterialsCovered: 'All materials covered',
  supplyNoPlan: 'No material plan is saved for this line yet.',
  supplyPlanUnavailable: 'The material plan could not be read.',
  supplyOpenLine: 'Open line status: plan, purchasing and receipts',
} satisfies Record<string, string>;

export const supplyDe: Record<keyof typeof supplyEn, string> = {
  supplyTitle: 'Versorgung',
  supplyNoReservation:
    'Die Lagerverwaltung hat für diese Auftragsposition noch keinen Bestand reserviert.',
  supplyUnavailable:
    'Die Reservierung konnte nicht gelesen werden. Versuche es später erneut.',
  supplyReserved: 'Vollständig reserviert',
  supplyMissing: 'fehlen',
  supplyRequested: 'Noch benötigt',
  supplyOrdered: 'Vom Kunden bestellt',
  supplyShipped: 'Geliefert',
  supplyFulfilled: 'Erfüllt',
  supplyReservedPieces: 'Im Lager reserviert',
  supplyOutstanding: 'Fehlt noch',
  supplyMaterialsShort: 'Materialien fehlen',
  supplyMaterialsCovered: 'Alles Material gedeckt',
  supplyNoPlan: 'Für diese Position ist noch kein Materialplan gespeichert.',
  supplyPlanUnavailable: 'Der Materialplan konnte nicht gelesen werden.',
  supplyOpenLine: 'Positionsstatus öffnen: Plan, Einkauf und Wareneingang',
};
