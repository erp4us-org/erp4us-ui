export const stockCorrectionEn = {
  stockGroup: 'Stock',
  stockImportTitle: 'Import stock',
  stockImportIntro:
    'Opening stock or counted stock from a spreadsheet. Nothing is booked before you book it.',
  stockImportHint:
    'One row per article no. with the counted pieces. Without a reason, new articles are booked as "Opening stock", others as "Stock count".',
  stockImportDropHint:
    'Drop a CSV or Excel file (XLSX) here, at most 1000 rows and 1 MB.',
  stockImportTooLarge:
    'The file is larger than 1 MB or has more than 1000 rows.',
  stockImportKind: 'Stock',
  stockImportTemplate: 'Stock count',
  stockImportDenied: 'You cannot book stock in this company and organization.',
  stockImportApply: 'Book {count} rows',
  stockImportNothing:
    'Nothing to book: every row is unchanged or has an error.',
  stockBookedOn: 'Booked {date}',
  importStatusBooked: 'Booked',
  stockStatusOpening: 'Opening stock',
  stockExpected: 'Expected',
  stockCounted: 'Counted',
  stockWithdrawals: 'These orders give reserved pieces back and wait again',
  stockAllocations: 'These orders get pieces',
  stockOrderHidden: 'A sales order you cannot open',
  stockDelivery: 'delivery {date}',
  stockNoWarehouse: 'This company has no warehouse yet. Set one up first.',
  stockErrorSkuMissing: 'Article no. missing',
  stockErrorSku: '{sku} is not a valid article no.',
  stockErrorRevision: 'Material revision is not valid',
  stockErrorQuantityMissing: 'Quantity missing',
  stockErrorQuantity: 'Quantity {value}: whole pieces from 0 to 1000000',
  stockErrorReason: 'Reason longer than 200 characters',
  stockErrorHeld:
    'Warehouse work holds reserved pieces that would have to be taken back',
  stockErrorChanged: 'The stock changed since the check. Check the file again.',
  stockCorrectionTitle: 'Correct stock',
  stockCorrectionIntro:
    'Book what you counted. You see first what changes and which orders are affected.',
  stockCorrectionSteps: 'Correction steps',
  stockStepCount: 'Count',
  stockStepCheck: 'Check',
  stockStepBook: 'Book',
  stockPhaseCount: 'Count',
  stockPhaseBook: 'Booking',
  stockCorrectionDenied:
    'You cannot read stock in this company and organization.',
  stockCountHeading: 'What did you count?',
  stockCountedPieces: 'Counted pieces (EA)',
  stockReason: 'Reason',
  stockReasonHint: 'For example: stock count, broken in transport.',
  stockCheck: 'Check',
  stockChecking: 'Checking…',
  stockInvalidSku:
    'Enter the article no.: up to 32 capital letters, digits or hyphens.',
  stockInvalidRevision: 'Enter a material revision or leave it empty.',
  stockInvalidCounted: 'Enter whole pieces from 0 to 1000000.',
  stockInvalidReason: 'Enter a reason of up to 200 characters.',
  stockPreviewHeading: 'What would be booked',
  stockDifference: 'Difference',
  stockAvailableAfter: 'Available afterwards',
  stockNoChange: 'The count equals the expected stock. Nothing to book.',
  stockRefused:
    'Cannot book now: the company has no warehouse yet, or warehouse work holds pieces that would have to be taken back.',
  stockPreviewFailed: 'The count could not be checked. Try again in a moment.',
  stockBook: 'Book correction',
  stockBooking: 'Booking…',
  stockChangedSince: 'The stock changed since the check. Check again.',
  stockNothingToBook: 'Nothing to book: the count equals the stock.',
  stockBookDenied: 'You can check counts but not book them.',
  stockBookLost:
    'The answer did not arrive. Book again: the correction is not booked twice.',
  stockAnother: 'Correct another article',
  stockHistory: 'Earlier corrections',
  stockHistoryEmpty: 'No corrections for this article yet.',
  stockHistoryFailed: 'Earlier corrections could not be read.',
  stockDate: 'Date',
  stockChange: 'Change',
  stockOrders: 'Orders',
  stockCorrect: 'Correct stock',
  stockImportLink: 'Import a stock count from a spreadsheet',
};

export const stockCorrectionDe: typeof stockCorrectionEn = {
  stockGroup: 'Bestand',
  stockImportTitle: 'Bestand importieren',
  stockImportIntro:
    'Anfangsbestand oder gezählter Bestand aus einer Tabelle. Gebucht wird erst, wenn Sie buchen.',
  stockImportHint:
    'Eine Zeile pro Artikelnummer mit den gezählten Stück. Ohne Grund werden neue Artikel als „Anfangsbestand“ gebucht, andere als „Inventur“.',
  stockImportDropHint:
    'CSV- oder Excel-Datei (XLSX) hier ablegen, höchstens 1000 Zeilen und 1 MB.',
  stockImportTooLarge:
    'Die Datei ist größer als 1 MB oder hat mehr als 1000 Zeilen.',
  stockImportKind: 'Bestand',
  stockImportTemplate: 'Inventur',
  stockImportDenied:
    'Sie können in dieser Firma und Organisation keinen Bestand buchen.',
  stockImportApply: '{count} Zeilen buchen',
  stockImportNothing:
    'Nichts zu buchen: Jede Zeile ist unverändert oder fehlerhaft.',
  stockBookedOn: 'Gebucht {date}',
  importStatusBooked: 'Gebucht',
  stockStatusOpening: 'Anfangsbestand',
  stockExpected: 'Erwartet',
  stockCounted: 'Gezählt',
  stockWithdrawals:
    'Diese Aufträge geben reservierte Stück zurück und warten wieder',
  stockAllocations: 'Diese Aufträge bekommen Stück',
  stockOrderHidden: 'Ein Kundenauftrag, den Sie nicht öffnen können',
  stockDelivery: 'Lieferung {date}',
  stockNoWarehouse:
    'Diese Firma hat noch kein Lager. Bitte zuerst eines einrichten.',
  stockErrorSkuMissing: 'Artikelnummer fehlt',
  stockErrorSku: '{sku} ist keine gültige Artikelnummer',
  stockErrorRevision: 'Materialrevision ist ungültig',
  stockErrorQuantityMissing: 'Menge fehlt',
  stockErrorQuantity: 'Menge {value}: ganze Stück von 0 bis 1000000',
  stockErrorReason: 'Grund länger als 200 Zeichen',
  stockErrorHeld:
    'Lagerarbeit hält reservierte Stück, die zurückgenommen werden müssten',
  stockErrorChanged:
    'Der Bestand hat sich seit der Prüfung geändert. Bitte die Datei erneut prüfen.',
  stockCorrectionTitle: 'Bestand korrigieren',
  stockCorrectionIntro:
    'Buchen Sie, was Sie gezählt haben. Vorher sehen Sie, was sich ändert und welche Aufträge betroffen sind.',
  stockCorrectionSteps: 'Korrekturschritte',
  stockStepCount: 'Zählen',
  stockStepCheck: 'Prüfen',
  stockStepBook: 'Buchen',
  stockPhaseCount: 'Zählung',
  stockPhaseBook: 'Buchung',
  stockCorrectionDenied:
    'Sie können in dieser Firma und Organisation keinen Bestand lesen.',
  stockCountHeading: 'Was haben Sie gezählt?',
  stockCountedPieces: 'Gezählte Stück (EA)',
  stockReason: 'Grund',
  stockReasonHint: 'Zum Beispiel: Inventur, beim Transport beschädigt.',
  stockCheck: 'Prüfen',
  stockChecking: 'Wird geprüft…',
  stockInvalidSku:
    'Artikelnummer eingeben: bis zu 32 Großbuchstaben, Ziffern oder Bindestriche.',
  stockInvalidRevision: 'Materialrevision eingeben oder leer lassen.',
  stockInvalidCounted: 'Ganze Stück von 0 bis 1000000 eingeben.',
  stockInvalidReason: 'Einen Grund mit bis zu 200 Zeichen eingeben.',
  stockPreviewHeading: 'Was gebucht würde',
  stockDifference: 'Differenz',
  stockAvailableAfter: 'Danach verfügbar',
  stockNoChange:
    'Die Zählung entspricht dem erwarteten Bestand. Nichts zu buchen.',
  stockRefused:
    'Jetzt nicht buchbar: Die Firma hat noch kein Lager, oder Lagerarbeit hält Stück, die zurückgenommen werden müssten.',
  stockPreviewFailed:
    'Die Zählung konnte nicht geprüft werden. Bitte gleich noch einmal versuchen.',
  stockBook: 'Korrektur buchen',
  stockBooking: 'Wird gebucht…',
  stockChangedSince:
    'Der Bestand hat sich seit der Prüfung geändert. Bitte erneut prüfen.',
  stockNothingToBook: 'Nichts zu buchen: Die Zählung entspricht dem Bestand.',
  stockBookDenied: 'Sie können Zählungen prüfen, aber nicht buchen.',
  stockBookLost:
    'Die Antwort kam nicht an. Bitte erneut buchen: Die Korrektur wird nicht doppelt gebucht.',
  stockAnother: 'Anderen Artikel korrigieren',
  stockHistory: 'Frühere Korrekturen',
  stockHistoryEmpty: 'Für diesen Artikel gibt es noch keine Korrekturen.',
  stockHistoryFailed: 'Frühere Korrekturen konnten nicht gelesen werden.',
  stockDate: 'Datum',
  stockChange: 'Änderung',
  stockOrders: 'Aufträge',
  stockCorrect: 'Bestand korrigieren',
  stockImportLink: 'Inventur aus einer Tabelle importieren',
};
