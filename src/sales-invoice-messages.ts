// Customer invoices and incoming payments (erp4us#768).
export const salesInvoiceEn = {
  salesInvoiceList: 'Invoices',
  salesInvoiceGuide: 'Invoices',
  searchPlaceholderInvoices: 'Search invoices',
  invoice: 'Invoice',
  invoiceDetail: 'Invoice',
  invoiceShow: 'Show',
  invoiceViewAll: 'All invoices',
  invoiceViewOpen: 'Open',
  invoiceViewOverdue: 'Overdue',
  invoiceViewPaid: 'Paid',
  invoiceStatusOpen: 'Open',
  invoiceStatusPartlyPaid: 'Partly paid',
  invoiceStatusOverdue: 'Overdue',
  invoiceStatusPaid: 'Paid',
  invoiceDueDate: 'Due',
  invoiceTotal: 'Total',
  invoiceRemaining: 'Open balance',
  invoiceReadRequired:
    'Your role does not include reading invoices in this organization.',
  invoiceSignIn: 'Sign in to see invoices.',
  invoicesEmpty: 'No invoices yet. Create one on a shipped sales order.',
  invoiceNoMatches: 'No loaded invoice matches these filters.',
  invoicesUnavailable: 'The invoices could not be loaded.',
  invoiceListRetry: 'Load invoices again',
  invoiceLoadMore: 'Load more invoices',
  invoiceGuideIntro:
    'Invoices bill delivered goods of a sales order. Each invoice covers whole delivery notes; the last one that bills everything is the final invoice.',
  invoiceGuideStatus:
    'Open: nothing paid yet. Partly paid: a balance remains. Overdue: a balance remains after the due date. Paid: nothing is open.',
  invoiceGuidePayment:
    'Record each incoming payment with its amount, date and reference. A partial payment leaves the rest open.',
  invoiceGuideFiles:
    'Open the PDF to print or check the invoice. The e-invoice is the XML file for German business customers; send it together with the PDF.',
  invoiceGuideSearch:
    'Use the central search to find an invoice by number or customer among the loaded invoices. An exact invoice number opens the invoice.',
  invoiceOrder: 'Sales order',
  invoiceIssued: 'Issued',
  invoicePaymentTerms: 'Payment terms',
  invoicePaymentDays: '{days} days',
  invoiceKind: 'Type',
  invoicePartial: 'Partial invoice',
  invoiceFinal: 'Final invoice',
  invoiceDeliveryNotes: 'Delivery notes',
  invoiceOverdueHint: 'Overdue since {date}. {amount} is still open.',
  invoiceLines: 'Invoice lines',
  invoiceArticle: 'Article',
  invoiceOrderDiscount: 'Order discount',
  invoiceVat: 'VAT',
  invoiceNet: 'Net amount',
  invoiceVatAt: 'VAT {percent} on {amount}',
  invoicePaid: 'Paid so far',
  invoicePayments: 'Payments',
  invoicePaymentDate: 'Payment date',
  invoicePaymentReference: 'Reference',
  invoicePaymentReferenceHint: 'For example the text of the bank transfer.',
  invoicePaymentAmount: 'Amount',
  invoiceBalanceAfter: 'Open afterwards',
  invoiceRecordedAt: 'Recorded',
  invoiceNoPayments: 'No payment recorded yet.',
  invoiceRecordPayment: 'Record payment',
  invoiceOpenPdf: 'Open PDF',
  invoiceDownloadXml: 'Download e-invoice (XML)',
  invoicePaymentHelp:
    'Enter the amount received. A partial payment leaves the rest open. Sales checks the balance again when you confirm.',
  invoicePaymentConfirm: 'Record this payment',
  invoicePaymentInvalid:
    'Enter an amount above 0 with at most two decimals and no more than the open balance, a date no later than today and a reference.',
  invoicePaymentSaved: 'Payment recorded. {amount} is still open.',
  invoicePaymentSettled: 'Payment recorded. The invoice is paid.',
  invoicePaymentDenied:
    'Your role does not include recording payments in this organization.',
  invoicePaymentConflict:
    'The balance changed in the meantime or the amount is more than the open balance. The invoice was read again; check the amount.',
  invoicePaymentRefused:
    'Sales did not accept the payment. Check the amount, a date no later than today and the reference.',
  invoicePaymentUnknown:
    'Sales did not confirm the result. Record the same payment again; it is not recorded twice.',
  invoicePdfUnavailable: 'The invoice PDF could not be read.',
  invoiceXmlIncomplete:
    'The e-invoice cannot be created: the company details saved with this invoice lack a required entry, such as the VAT ID. Complete the company profile before the next invoice.',
  invoiceXmlUnavailable: 'The e-invoice could not be read.',
  invoiceMissing: 'No invoice with this ID in this organization.',
  invoiceUnavailable: 'The invoice could not be read.',
  invoicePaymentsUnavailable: 'The payments could not be read.',
  invoiceRetry: 'Read the invoice again',
  invoiceId: 'Invoice ID',
  stageInvoice: 'Invoice',
  taskInvoice: 'Invoice',
  taskPayment: 'Payment',
  invoiceCreate: 'Create invoice',
  invoiceCreateHelp:
    'Choose the delivery notes to bill. Sales bills the delivered quantities at the order’s prices and refuses delivery notes that are already billed. When everything is billed, the invoice is the final invoice.',
  invoiceChooseNotes: 'Delivery notes to bill',
  invoiceShippedOn: 'shipped {date}',
  invoiceVatRates: 'VAT per line',
  invoicePaymentDaysInput: 'Payment terms in days',
  invoicePaymentDaysHint: 'Leave empty to use the customer’s payment terms.',
  invoiceIssueConfirm: 'Issue invoice',
  invoiceIssueInvalid:
    'Choose at least one delivery note and enter payment terms from 0 to 365 days.',
  invoiceIssueDenied:
    'Your role does not include issuing invoices in this organization.',
  invoiceIssueConflict:
    'Sales did not issue the invoice: a chosen delivery note is already billed or the order changed. Read the order again and check the delivery notes.',
  invoiceIssueRefused:
    'Sales did not accept the invoice. Check the delivery notes and VAT rates.',
  invoiceIssueUnknown:
    'Sales did not confirm the result. Issue the same invoice again; it is not issued twice.',
  attentionOverdueInvoices: 'Overdue invoices',
};

export const salesInvoiceDe: Record<keyof typeof salesInvoiceEn, string> = {
  salesInvoiceList: 'Rechnungen',
  salesInvoiceGuide: 'Rechnungen',
  searchPlaceholderInvoices: 'Rechnungen suchen',
  invoice: 'Rechnung',
  invoiceDetail: 'Rechnung',
  invoiceShow: 'Anzeigen',
  invoiceViewAll: 'Alle Rechnungen',
  invoiceViewOpen: 'Offen',
  invoiceViewOverdue: 'Überfällig',
  invoiceViewPaid: 'Bezahlt',
  invoiceStatusOpen: 'Offen',
  invoiceStatusPartlyPaid: 'Teilweise bezahlt',
  invoiceStatusOverdue: 'Überfällig',
  invoiceStatusPaid: 'Bezahlt',
  invoiceDueDate: 'Fällig am',
  invoiceTotal: 'Gesamt',
  invoiceRemaining: 'Offener Betrag',
  invoiceReadRequired:
    'Deine Rolle erlaubt in dieser Organisation nicht, Rechnungen zu lesen.',
  invoiceSignIn: 'Melde dich an, um Rechnungen zu sehen.',
  invoicesEmpty:
    'Noch keine Rechnungen. Erstelle eine an einem versendeten Kundenauftrag.',
  invoiceNoMatches: 'Keine geladene Rechnung passt zu diesen Filtern.',
  invoicesUnavailable: 'Die Rechnungen konnten nicht geladen werden.',
  invoiceListRetry: 'Rechnungen erneut laden',
  invoiceLoadMore: 'Weitere Rechnungen laden',
  invoiceGuideIntro:
    'Rechnungen berechnen gelieferte Ware eines Kundenauftrags. Jede Rechnung umfasst ganze Lieferscheine; die letzte, mit der alles berechnet ist, ist die Schlussrechnung.',
  invoiceGuideStatus:
    'Offen: noch nichts bezahlt. Teilweise bezahlt: ein Rest ist offen. Überfällig: nach dem Fälligkeitsdatum ist noch etwas offen. Bezahlt: nichts mehr offen.',
  invoiceGuidePayment:
    'Erfasse jeden Zahlungseingang mit Betrag, Datum und Verwendungszweck. Eine Teilzahlung lässt den Rest offen.',
  invoiceGuideFiles:
    'Öffne das PDF, um die Rechnung zu drucken oder zu prüfen. Die E-Rechnung ist die XML-Datei für deutsche Geschäftskunden; sende sie zusammen mit dem PDF.',
  invoiceGuideSearch:
    'Suche oben unter den geladenen Rechnungen nach Rechnungsnummer oder Kunde. Eine genaue Rechnungsnummer öffnet die Rechnung.',
  invoiceOrder: 'Kundenauftrag',
  invoiceIssued: 'Ausgestellt am',
  invoicePaymentTerms: 'Zahlungsziel',
  invoicePaymentDays: '{days} Tage',
  invoiceKind: 'Art',
  invoicePartial: 'Teilrechnung',
  invoiceFinal: 'Schlussrechnung',
  invoiceDeliveryNotes: 'Lieferscheine',
  invoiceOverdueHint: 'Überfällig seit {date}. {amount} sind noch offen.',
  invoiceLines: 'Rechnungspositionen',
  invoiceArticle: 'Artikel',
  invoiceOrderDiscount: 'Auftragsrabatt',
  invoiceVat: 'USt.',
  invoiceNet: 'Nettobetrag',
  invoiceVatAt: 'USt. {percent} auf {amount}',
  invoicePaid: 'Bisher bezahlt',
  invoicePayments: 'Zahlungen',
  invoicePaymentDate: 'Zahlungsdatum',
  invoicePaymentReference: 'Verwendungszweck',
  invoicePaymentReferenceHint: 'Zum Beispiel der Text der Überweisung.',
  invoicePaymentAmount: 'Betrag',
  invoiceBalanceAfter: 'Danach offen',
  invoiceRecordedAt: 'Erfasst',
  invoiceNoPayments: 'Noch keine Zahlung erfasst.',
  invoiceRecordPayment: 'Zahlung erfassen',
  invoiceOpenPdf: 'PDF öffnen',
  invoiceDownloadXml: 'E-Rechnung herunterladen (XML)',
  invoicePaymentHelp:
    'Gib den erhaltenen Betrag ein. Eine Teilzahlung lässt den Rest offen. Sales prüft den offenen Betrag beim Bestätigen erneut.',
  invoicePaymentConfirm: 'Diese Zahlung erfassen',
  invoicePaymentInvalid:
    'Gib einen Betrag über 0 mit höchstens zwei Nachkommastellen und nicht über dem offenen Betrag ein, ein Datum bis heute und einen Verwendungszweck.',
  invoicePaymentSaved: 'Zahlung erfasst. {amount} sind noch offen.',
  invoicePaymentSettled: 'Zahlung erfasst. Die Rechnung ist bezahlt.',
  invoicePaymentDenied:
    'Deine Rolle erlaubt in dieser Organisation nicht, Zahlungen zu erfassen.',
  invoicePaymentConflict:
    'Der offene Betrag hat sich inzwischen geändert oder der Betrag ist höher als der offene Betrag. Die Rechnung wurde neu gelesen; prüfe den Betrag.',
  invoicePaymentRefused:
    'Sales hat die Zahlung nicht angenommen. Prüfe Betrag, ein Datum bis heute und den Verwendungszweck.',
  invoicePaymentUnknown:
    'Sales hat das Ergebnis nicht bestätigt. Erfasse dieselbe Zahlung erneut; sie wird nicht doppelt gebucht.',
  invoicePdfUnavailable: 'Das Rechnungs-PDF konnte nicht gelesen werden.',
  invoiceXmlIncomplete:
    'Die E-Rechnung kann nicht erstellt werden: In den mit der Rechnung gespeicherten Firmendaten fehlt eine Pflichtangabe, etwa die USt-IdNr. Ergänze das Firmenprofil vor der nächsten Rechnung.',
  invoiceXmlUnavailable: 'Die E-Rechnung konnte nicht gelesen werden.',
  invoiceMissing: 'Keine Rechnung mit dieser ID in dieser Organisation.',
  invoiceUnavailable: 'Die Rechnung konnte nicht gelesen werden.',
  invoicePaymentsUnavailable: 'Die Zahlungen konnten nicht gelesen werden.',
  invoiceRetry: 'Rechnung erneut lesen',
  invoiceId: 'Rechnungs-ID',
  stageInvoice: 'Rechnung',
  taskInvoice: 'Rechnung',
  taskPayment: 'Zahlungseingang',
  invoiceCreate: 'Rechnung erstellen',
  invoiceCreateHelp:
    'Wähle die Lieferscheine, die berechnet werden. Sales berechnet die gelieferten Mengen zu den Preisen des Auftrags und lehnt bereits berechnete Lieferscheine ab. Ist danach alles berechnet, ist die Rechnung die Schlussrechnung.',
  invoiceChooseNotes: 'Zu berechnende Lieferscheine',
  invoiceShippedOn: 'versendet am {date}',
  invoiceVatRates: 'USt. je Position',
  invoicePaymentDaysInput: 'Zahlungsziel in Tagen',
  invoicePaymentDaysHint: 'Leer lassen für das Zahlungsziel des Kunden.',
  invoiceIssueConfirm: 'Rechnung ausstellen',
  invoiceIssueInvalid:
    'Wähle mindestens einen Lieferschein und ein Zahlungsziel von 0 bis 365 Tagen.',
  invoiceIssueDenied:
    'Deine Rolle erlaubt in dieser Organisation nicht, Rechnungen auszustellen.',
  invoiceIssueConflict:
    'Sales hat die Rechnung nicht ausgestellt: Ein gewählter Lieferschein ist bereits berechnet oder der Auftrag hat sich geändert. Lies den Auftrag neu und prüfe die Lieferscheine.',
  invoiceIssueRefused:
    'Sales hat die Rechnung nicht angenommen. Prüfe Lieferscheine und Steuersätze.',
  invoiceIssueUnknown:
    'Sales hat das Ergebnis nicht bestätigt. Stelle dieselbe Rechnung erneut aus; sie wird nicht doppelt ausgestellt.',
  attentionOverdueInvoices: 'Überfällige Rechnungen',
};
