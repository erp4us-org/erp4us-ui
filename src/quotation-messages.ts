export const quotationEn = {
  salesModule: 'Sales',
  salesArea: 'Offers and orders',
  salesOrderList: 'Orders',
  salesQuotationList: 'Quotations',
  quotationWorkspaceGoal: 'Find quotations',
  quotationThrough: 'through',
  salesQuotations: 'Sales quotations',
  salesQuotationGuide: 'Sales quotations',
  salesQuotationsIntro:
    'Prepare an offer for a customer, issue it with a validity date, record the customer’s answer and turn an accepted offer into an order draft.',
  quotation: 'Quotation',
  quotationId: 'Quotation ID',
  quotationNew: 'New quotation',
  quotationSaveDraft: 'Save quotation draft',
  quotationEdit: 'Edit draft',
  quotationSaveChanges: 'Save changes',
  quotationChooseCustomer: 'Find and choose a customer first.',
  quotationChooseProduct: 'Choose a product',
  quotationNoProductMatch:
    'No product matches. An exact Article SKU is looked up in Master Data.',
  quotationPiecesHelp: 'Whole pieces from 1 to 1,000.',
  quotationPriceByOwner:
    'Sales takes the customer details and catalog prices from their owners and computes every net amount and total when it saves the draft.',
  quotationLine: 'Line',
  quotationAddLine: 'Add line',
  quotationRemoveLine: 'Remove line',
  quotationLineLimit: 'A quotation holds at most 50 lines.',
  quotationUnitPriceInput: 'Unit price in EUR (optional)',
  quotationUnitPriceHelp:
    'Empty uses the catalog price when Sales saves the draft. An entered price is per 1 EA, with up to six decimals.',
  quotationSavedPrice: 'Saved price',
  quotationArticleMissing: 'Master Data has no article with this SKU.',
  quotationArticleUnpriced:
    'This article has no EUR sales price per EA in Master Data, so Sales cannot price it.',
  quotationArticleDenied: 'You may not read Master Data articles.',
  quotationArticleUnavailable: 'Master Data did not answer. Try again.',
  quotationLineDiscountInput: 'Line discount in % (optional)',
  quotationDocumentDiscountInput: 'Document discount in % (optional)',
  quotationDiscountHelp: 'From 0 to 100 with at most two decimals.',
  quotationOpenPdf: 'Open PDF',
  quotationPdfDraft: 'Sales provides the PDF once the quotation is issued.',
  quotationPdfUnavailable: 'The quotation PDF could not be read.',
  quotationReadRequired:
    'Reading quotations requires the sales quotation read permission in the selected company.',
  quotationSignIn: 'Sign in to read sales quotations.',
  quotationWriteDenied:
    'Sales refused the change. Your permissions for quotations, customers or products may have changed.',
  quotationInvalid:
    'Sales did not accept this offer. Check customer, product revisions, quantities, prices and discounts.',
  quotationIdConflict:
    'Sales already holds a different quotation with this ID. Save again to use a new one.',
  quotationAnyStatus: 'Any status',
  quotationSearchLoaded:
    'Search and filters narrow the quotations loaded on this page. Load more to include older quotations.',
  quotationsUnavailable: 'Sales quotations could not be read.',
  quotationsEmpty: 'No quotations in this company yet.',
  quotationNoMatches: 'No loaded quotation matches the search or filters.',
  quotationLoadMore: 'Load more quotations',
  quotationRetry: 'Read quotation again',
  quotationTotal: 'Offer total',
  quotationLines: 'Lines',
  quotationLineProduct: 'Product',
  quotationLineDiscount: 'Discount',
  quotationLineNet: 'Net',
  quotationSubtotal: 'Subtotal',
  quotationDocumentDiscount: 'Document discount',
  quotationConvertRefused:
    'Sales refused the conversion. Check that the delivery date is not in the past. Sales versions before multi-line orders convert only one line without discounts.',
  quotationConvertDeliveryDate: 'Requested delivery date (optional)',
  quotationMoreLines: 'more lines',
  quotationValidUntil: 'Valid until',
  quotationValidityOnIssue: 'Set on issue',
  quotationUnnumbered: 'Draft quotation',
  quotationStatusDraft: 'Draft',
  quotationStatusIssued: 'Issued',
  quotationStatusAccepted: 'Accepted',
  quotationStatusDeclined: 'Declined',
  quotationStatusExpired: 'Expired',
  quotationDetailIntro: 'Offer snapshot and lifecycle evidence from Sales.',
  quotationNavigation: 'Quotation steps',
  quotationUnavailable: 'This quotation could not be read.',
  quotationMissing: 'Sales has no such quotation in the selected company.',
  quotationDraftNote:
    'A draft has no number and no validity yet. Issuing freezes the offer and assigns both.',
  quotationExpiredNote:
    'The validity date has passed. Sales no longer accepts a decision for this offer.',
  quotationStale:
    'Sales rejected the step because the quotation changed or is no longer in that state. Read it again before you continue.',
  quotationReload: 'Read current quotation',
  quotationNextStep: 'Next step',
  quotationIssue: 'Issue quotation',
  quotationIssueNote:
    'Issuing freezes this offer and assigns its number. It does not send anything to the customer.',
  quotationIssueConfirm: 'Issue with this validity',
  quotationValidThrough: 'Valid through',
  quotationValidThroughHelp:
    'The offer stays open until the end of this day in your time zone.',
  quotationValidityInvalid: 'Choose a validity date that is today or later.',
  quotationAccept: 'Record acceptance',
  quotationAcceptNote:
    'Record that the customer accepted this issued revision. Sales keeps the decision as evidence.',
  quotationAcceptConfirm: 'Customer accepted',
  quotationDecline: 'Record refusal',
  quotationDeclineNote:
    'Record that the customer declined this issued revision. The offer cannot be accepted afterwards.',
  quotationDeclineConfirm: 'Customer declined',
  quotationConvert: 'Create order draft',
  quotationConvertNote:
    'Sales stores one order draft from the accepted offer. The order still needs its own confirmation.',
  quotationConvertConfirm: 'Create the order draft',
  quotationEvidence: 'Lifecycle evidence',
  quotationRevision: 'Revision',
  quotationCreated: 'Created',
  quotationUpdated: 'Last changed',
  quotationIssued: 'Issued',
  quotationAcceptedAt: 'Accepted',
  quotationDeclinedAt: 'Declined',
  quotationConvertedAt: 'Order draft created',
  quotationOpenOrder: 'Open order draft',
  quotationByYou: 'by you',
  quotationByOtherActor: 'by another user',
  quotationNoDelivery:
    'Sales records these steps. Sending the offer to the customer happens outside this workspace.',
  quotationGuideLifecycle:
    'A quotation moves from draft to issued. The customer’s answer makes it accepted or declined; without an answer it expires after its validity date. Only an accepted quotation becomes an order draft.',
  quotationGuideSearch:
    'Sales lists quotations by ID, not by date. The search filters the loaded quotations by number, customer or product.',
};

export const quotationDe: Record<keyof typeof quotationEn, string> = {
  salesModule: 'Vertrieb',
  salesArea: 'Angebote und Aufträge',
  salesOrderList: 'Aufträge',
  salesQuotationList: 'Angebote',
  quotationWorkspaceGoal: 'Angebote finden',
  quotationThrough: 'bis einschließlich',
  salesQuotations: 'Angebote',
  salesQuotationGuide: 'Angebote',
  salesQuotationsIntro:
    'Ein Angebot für einen Kunden vorbereiten, mit Gültigkeit ausgeben, die Antwort des Kunden festhalten und ein angenommenes Angebot in einen Auftragsentwurf überführen.',
  quotation: 'Angebot',
  quotationId: 'Angebots-ID',
  quotationNew: 'Neues Angebot',
  quotationSaveDraft: 'Angebotsentwurf speichern',
  quotationEdit: 'Entwurf bearbeiten',
  quotationSaveChanges: 'Änderungen speichern',
  quotationChooseCustomer: 'Zuerst einen Kunden suchen und auswählen.',
  quotationChooseProduct: 'Produkt auswählen',
  quotationNoProductMatch:
    'Kein Produkt passt. Eine genaue Artikel-SKU wird in den Stammdaten gesucht.',
  quotationPiecesHelp: 'Ganze Stück von 1 bis 1.000.',
  quotationPriceByOwner:
    'Sales übernimmt Kundendaten und Katalogpreise beim Speichern von den zuständigen Stammdaten und berechnet alle Nettobeträge und Summen.',
  quotationLine: 'Position',
  quotationAddLine: 'Position hinzufügen',
  quotationRemoveLine: 'Position entfernen',
  quotationLineLimit: 'Ein Angebot hat höchstens 50 Positionen.',
  quotationUnitPriceInput: 'Preis pro Einheit in EUR (optional)',
  quotationUnitPriceHelp:
    'Leer übernimmt Sales beim Speichern den Katalogpreis. Ein eingegebener Preis gilt pro 1 EA, mit bis zu sechs Nachkommastellen.',
  quotationSavedPrice: 'Gespeicherter Preis',
  quotationArticleMissing:
    'Die Stammdaten kennen keinen Artikel mit dieser SKU.',
  quotationArticleUnpriced:
    'Dieser Artikel hat in den Stammdaten keinen Verkaufspreis in EUR pro EA, daher kann Sales ihn nicht bepreisen.',
  quotationArticleDenied: 'Sie dürfen keine Stammdaten-Artikel lesen.',
  quotationArticleUnavailable:
    'Die Stammdaten haben nicht geantwortet. Bitte erneut versuchen.',
  quotationLineDiscountInput: 'Positionsrabatt in % (optional)',
  quotationDocumentDiscountInput: 'Belegrabatt in % (optional)',
  quotationDiscountHelp: 'Von 0 bis 100 mit höchstens zwei Nachkommastellen.',
  quotationOpenPdf: 'PDF öffnen',
  quotationPdfDraft:
    'Sales stellt das PDF bereit, sobald das Angebot ausgegeben ist.',
  quotationPdfUnavailable: 'Das Angebots-PDF konnte nicht gelesen werden.',
  quotationReadRequired:
    'Zum Lesen von Angeboten ist die Leseberechtigung für Angebote in der gewählten Firma nötig.',
  quotationSignIn: 'Anmelden, um Angebote zu lesen.',
  quotationWriteDenied:
    'Sales hat die Änderung abgelehnt. Ihre Berechtigungen für Angebote, Kunden oder Produkte haben sich möglicherweise geändert.',
  quotationInvalid:
    'Sales hat dieses Angebot nicht angenommen. Kunde, Produktrevisionen, Mengen, Preise und Rabatte prüfen.',
  quotationIdConflict:
    'Sales führt bereits ein anderes Angebot mit dieser ID. Erneut speichern, um eine neue zu verwenden.',
  quotationAnyStatus: 'Alle Status',
  quotationSearchLoaded:
    'Suche und Filter grenzen die auf dieser Seite geladenen Angebote ein. Weitere laden, um ältere Angebote einzubeziehen.',
  quotationsUnavailable: 'Angebote konnten nicht gelesen werden.',
  quotationsEmpty: 'In dieser Firma gibt es noch keine Angebote.',
  quotationNoMatches: 'Kein geladenes Angebot passt zu Suche oder Filtern.',
  quotationLoadMore: 'Weitere Angebote laden',
  quotationRetry: 'Angebot erneut lesen',
  quotationTotal: 'Angebotssumme',
  quotationLines: 'Positionen',
  quotationLineProduct: 'Produkt',
  quotationLineDiscount: 'Rabatt',
  quotationLineNet: 'Netto',
  quotationSubtotal: 'Zwischensumme',
  quotationDocumentDiscount: 'Belegrabatt',
  quotationConvertRefused:
    'Sales hat die Umwandlung abgelehnt. Prüfe, ob der Liefertermin in der Vergangenheit liegt. Sales-Versionen vor mehrpositionigen Aufträgen wandeln nur eine Position ohne Rabatt um.',
  quotationConvertDeliveryDate: 'Gewünschter Liefertermin (optional)',
  quotationMoreLines: 'weitere Positionen',
  quotationValidUntil: 'Gültig bis',
  quotationValidityOnIssue: 'Wird bei Ausgabe gesetzt',
  quotationUnnumbered: 'Angebotsentwurf',
  quotationStatusDraft: 'Entwurf',
  quotationStatusIssued: 'Ausgegeben',
  quotationStatusAccepted: 'Angenommen',
  quotationStatusDeclined: 'Abgelehnt',
  quotationStatusExpired: 'Abgelaufen',
  quotationDetailIntro: 'Angebotsstand und Nachweise aus Sales.',
  quotationNavigation: 'Angebotsschritte',
  quotationUnavailable: 'Dieses Angebot konnte nicht gelesen werden.',
  quotationMissing: 'Sales kennt dieses Angebot in der gewählten Firma nicht.',
  quotationDraftNote:
    'Ein Entwurf hat noch keine Nummer und keine Gültigkeit. Die Ausgabe friert das Angebot ein und vergibt beides.',
  quotationExpiredNote:
    'Die Gültigkeit ist abgelaufen. Sales nimmt für dieses Angebot keine Entscheidung mehr an.',
  quotationStale:
    'Sales hat den Schritt abgelehnt, weil sich das Angebot geändert hat oder nicht mehr in diesem Status ist. Vor dem Weitermachen neu lesen.',
  quotationReload: 'Aktuelles Angebot lesen',
  quotationNextStep: 'Nächster Schritt',
  quotationIssue: 'Angebot ausgeben',
  quotationIssueNote:
    'Die Ausgabe friert das Angebot ein und vergibt die Nummer. Es wird nichts an den Kunden gesendet.',
  quotationIssueConfirm: 'Mit dieser Gültigkeit ausgeben',
  quotationValidThrough: 'Gültig bis einschließlich',
  quotationValidThroughHelp:
    'Das Angebot bleibt bis zum Ende dieses Tages in Ihrer Zeitzone offen.',
  quotationValidityInvalid: 'Ein Gültigkeitsdatum ab heute wählen.',
  quotationAccept: 'Annahme festhalten',
  quotationAcceptNote:
    'Festhalten, dass der Kunde diese ausgegebene Revision angenommen hat. Sales bewahrt die Entscheidung als Nachweis.',
  quotationAcceptConfirm: 'Kunde hat angenommen',
  quotationDecline: 'Ablehnung festhalten',
  quotationDeclineNote:
    'Festhalten, dass der Kunde diese ausgegebene Revision abgelehnt hat. Danach kann das Angebot nicht mehr angenommen werden.',
  quotationDeclineConfirm: 'Kunde hat abgelehnt',
  quotationConvert: 'Auftragsentwurf anlegen',
  quotationConvertNote:
    'Sales legt aus dem angenommenen Angebot einen Auftragsentwurf an. Der Auftrag muss weiterhin eigens bestätigt werden.',
  quotationConvertConfirm: 'Auftragsentwurf jetzt anlegen',
  quotationEvidence: 'Nachweise',
  quotationRevision: 'Revision',
  quotationCreated: 'Angelegt',
  quotationUpdated: 'Zuletzt geändert',
  quotationIssued: 'Ausgegeben',
  quotationAcceptedAt: 'Angenommen',
  quotationDeclinedAt: 'Abgelehnt',
  quotationConvertedAt: 'Auftragsentwurf angelegt',
  quotationOpenOrder: 'Auftragsentwurf öffnen',
  quotationByYou: 'von Ihnen',
  quotationByOtherActor: 'von einer anderen Person',
  quotationNoDelivery:
    'Sales hält diese Schritte fest. Der Versand an den Kunden geschieht außerhalb dieses Arbeitsbereichs.',
  quotationGuideLifecycle:
    'Ein Angebot geht vom Entwurf in die Ausgabe. Die Antwort des Kunden macht es angenommen oder abgelehnt; ohne Antwort läuft es nach dem Gültigkeitsdatum ab. Nur ein angenommenes Angebot wird zum Auftragsentwurf.',
  quotationGuideSearch:
    'Sales listet Angebote nach ID. Die Suche filtert die geladenen Angebote nach Nummer, Kunde oder Produkt.',
};
