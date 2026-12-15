// Assistant answers with their owner sources (erp4us#642, erp4us-ui#361).
export const workspaceAssistantEn = {
  assistantSources: 'Sources',
  assistantMissingPermissions:
    'Part of this answer needs more permissions: {permissions}',
  assistantSourceSalesOrder: 'Sales order',
  assistantSourceAvailability: 'Order availability',
  assistantSourcePurchaseOrder: 'Purchase order',
  assistantSourceArticleStock: 'Article stock',
  assistantSourceArticle: 'Article',
  assistantSourcePartner: 'Partner',
  assistantSourceThreshold: 'Stock threshold',
  assistantSourceShortages: 'Material shortages',
  assistantSourceOther: 'Record',
};

export const workspaceAssistantDe: Record<
  keyof typeof workspaceAssistantEn,
  string
> = {
  assistantSources: 'Quellen',
  assistantMissingPermissions:
    'Für einen Teil dieser Antwort fehlen Berechtigungen: {permissions}',
  assistantSourceSalesOrder: 'Kundenauftrag',
  assistantSourceAvailability: 'Auftragsverfügbarkeit',
  assistantSourcePurchaseOrder: 'Bestellung',
  assistantSourceArticleStock: 'Artikelbestand',
  assistantSourceArticle: 'Artikel',
  assistantSourcePartner: 'Partner',
  assistantSourceThreshold: 'Bestandsschwelle',
  assistantSourceShortages: 'Materialengpässe',
  assistantSourceOther: 'Datensatz',
};
