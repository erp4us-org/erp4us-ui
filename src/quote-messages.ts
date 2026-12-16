export const quoteEn = {
  supplierQuoteAssistAmbiguous:
    'The quote terms could not be interpreted unambiguously. Clarify the quantity and price, or enter them manually.',
  supplierQuoteAssistUnavailable:
    'Model-assisted quote review is unavailable. You can enter the terms manually.',
  supplierQuoteAssistDisclosure:
    'This sends the goal text to the configured model. Send only the quoted quantity and price. Select the records and enter the quote reference in the review form.',
  supplierQuoteAssistSend: 'Suggest quote terms with model assistance',
  supplierQuoteAssistExample:
    'Review supplier quote: 2 cases of 12, EUR .45 per 100 pieces',
  supplierQuoteAssistTitle: 'Suggested supplier quote terms',
  supplierQuoteAssistPack: 'Reported units per pack',
  supplierQuoteAssistMissing: 'Still to supply',
  supplierQuoteAssistTransfer: 'Use suggested terms in buyer review',
  supplierQuoteAssistTransferred:
    'Review and edit the suggested terms. Choose the exact article and supplier, enter the quote reference, and explicitly supply any missing unit before requesting Procurement review.',
  supplierQuoteAssistPackConflict:
    'The reported pack size does not match the current article pack rule. Check the original quote and your article and unit selection.',
  quoteGoal: 'Understand a supplier quote (synthetic)',
  quoteTitle: 'Compare quantity and price basis',
  quoteIntro:
    'Synthetic examples and manual entry for local comparison. This preview does not contact a supplier or post anything.',
  quotePackExample: 'Load case-pack example',
  quoteServiceExample: 'Load service-hours example',
  quoteQuantityTerms: 'Quoted quantity',
  quotePriceTerms: 'Quoted price',
  quoteQuantity: 'Quantity',
  quoteQuantityUnit: 'Quantity unit',
  quoteAmount: 'Price amount',
  quoteCurrency: 'Currency',
  quoteBasis: 'Price basis (per)',
  quotePriceUnit: 'Price unit',
  quoteEvidence: 'Conversion evidence',
  quotePackEvidence: 'Synthetic pack sheet',
  quoteUnknown: 'Unknown',
  quoteInvalid: 'Invalid input',
  quoteQuantityError: 'Enter a positive quantity at the scale of its unit.',
  quoteAmountError: 'Enter a nonnegative amount using the format shown.',
  quoteBasisError: 'Enter a positive basis at the scale of the price unit.',
  quoteDecimalHint:
    'Use a decimal point (e.g. 1.25), without digit grouping. Up to 18 integer and 6 fractional digits. Quantity and basis use whole EA or CASE, up to 3 decimal places for KG, and up to 2 for H.',
  quoteCalculate: 'Preview exact values',
  quoteResult: 'Synthetic preview',
  quoteOriginalQuantity: 'Original quantity and unit',
  quoteOriginalPrice: 'Original price and basis',
  quoteInPriceUnit: 'Quantity in price unit',
  quoteComparison: 'Equivalent prices',
  quoteLineAmount: 'Exact net line amount before rounding',
  quoteRoundedLineAmount: 'Rounded net line amount (synthetic)',
  quoteRoundedOutOfRange:
    'Unknown: the rounded amount exceeds 18 integer digits.',
  quoteRoundingPolicy: 'Synthetic rounding policy',
  quoteHalfEven: 'Round once to currency precision; ties go to the even digit',
  quoteHalfUp: 'Round once to currency precision; ties go away from zero',
  quotePostingAmount: 'Posted amount',
  quoteNoConversion: 'No conversion required; the units match.',
  quoteIncompatible: 'The selected evidence does not convert these units.',
  quoteConversionOutOfRange:
    'The converted quantity exceeds the range or scale of the price unit.',
  quotePer: 'per',
  quoteReady: 'Synthetic preview updated.',
  quoteIncomplete: 'Preview updated. Some values are unknown.',
  quoteFixInput: 'Correct the marked decimal entry to complete the preview.',
  supplierQuoteTitle: 'Review a supplier quote',
  supplierQuoteTerms: 'Supplier quote terms',
  supplierQuoteIntro:
    'Choose the article and supplier by business reference or enter known IDs, then enter the original quote terms. Procurement checks the supplier and article pack rule in the selected scope. Save separately to record a non-binding draft.',
  supplierQuoteDisabled:
    'Supplier quote drafts are unavailable in this workspace profile.',
  supplierQuoteReferences: 'References in the selected scope',
  supplierQuoteArticle: 'Article ID',
  supplierQuoteSupplier: 'Supplier ID',
  supplierQuoteReference: 'Supplier quote reference',
  quoteLookupArticle: 'Article',
  quoteLookupBy: 'Find by',
  quoteLookupCode: 'Supplier code',
  quoteLookupName: 'Exact name',
  quoteLookupArticleChoice: 'Matching articles',
  quoteLookupSupplierChoice: 'Matching suppliers',
  quoteLookupPlaceholder: 'Choose a record',
  quoteLookupUse: 'Use selected record',
  quoteLookupSelected: 'Selected',
  quoteLookupClear: 'Clear selection',
  quoteLookupNext: 'Check the next supplier page',
  quoteLookupInvalid:
    'Enter the exact name or a valid article no. or supplier code.',
  quoteLookupDenied: 'Reference lookup is denied in the selected scope.',
  quoteLookupUnknown: 'Unknown: no matching reference in the selected scope.',
  quoteLookupFailed: 'Reference lookup is unavailable.',
  quoteLookupPartial:
    'More supplier pages are available. Continue checking for matches.',
  quoteLookupAmbiguous:
    'Several records match. Choose the exact article no. or supplier code.',
  quoteLookupTooMany:
    'More records match than are shown. Use an exact article no. or supplier code to narrow the results.',
  quoteLookupChoose: 'Choose the exact record to use in this quote.',
  supplierQuoteDecimal:
    'Use a decimal point (e.g. 0.45), without digit grouping. Use up to 18 integer and 6 fractional digits and the scoped unit codes.',
  supplierQuotePreview: 'Preview with Procurement',
  supplierQuoteReview: 'Procurement preview for review',
  supplierQuoteReviewed:
    'Procurement returned the preview. Review the original terms and rule before saving.',
  supplierQuoteSave: 'Save non-binding draft',
  supplierQuoteRetry: 'Retry the same draft save',
  supplierQuoteCheckPending: 'Check this draft by ID',
  supplierQuotePendingId: 'Draft ID for recovery',
  supplierQuoteDraftId: 'Saved draft ID',
  supplierQuoteRead: 'Read saved draft',
  supplierQuotePolicyReadOnly:
    'Policy-versioned actions are read-only. To save a draft, start with the standard Procurement preview.',
  supplierQuoteReviewedSaveIntro:
    'The standard preview uses revision 1. To save a draft using half-up rounding, review revision 2 and confirm it separately. Use the recorded-policy reader to reopen it.',
  supplierQuoteHalfUpPreview: 'Review with rounding revision 2',
  supplierQuoteHalfUpReview: 'Procurement review with rounding revision 2',
  supplierQuoteHalfUpSave: 'Save non-binding draft with revision 2',
  supplierQuotePolicyPreview: 'Preview with policy revision 2',
  supplierQuotePolicyReview: 'Policy revision 2 preview (read-only)',
  supplierQuotePolicyReviewed:
    'Procurement returned the read-only revision 2 preview.',
  supplierQuotePolicyRead: 'Read with recorded policy',
  supplierQuotePolicySnapshot: 'Saved draft with recorded policy (read-only)',
  supplierQuoteInvalidId: 'Enter the exact saved draft UUID.',
  supplierQuoteSnapshot: 'Saved Procurement draft',
  supplierQuoteRule: 'Article pack rule',
  supplierQuoteRevision: 'Revision',
  supplierQuoteScope: 'Tenant / organization',
  supplierQuoteStockQuantity: 'Quantity in stock unit',
  supplierQuoteRounded: 'Rounded net line amount',
  supplierQuoteRounding: 'Procurement rounding policy',
  supplierQuoteSaved: 'Procurement confirmed the non-binding draft.',
  supplierQuoteOpenSaved: 'Open saved supplier quote',
  supplierQuoteSignInRequired: 'Sign in to open this saved supplier quote.',
  supplierQuoteReadBack: 'Procurement returned the original saved evidence.',
  supplierQuoteDenied:
    'Access denied for this supplier quote action in the selected scope.',
  supplierQuoteMissingRule:
    'Unknown: Procurement found no article pack rule in the selected scope.',
  supplierQuoteMissingDraft:
    'Unknown: the draft was not found in the selected scope.',
  supplierQuoteInvalid:
    'Check the scoped IDs, quote reference, units and exact decimal terms.',
  supplierQuoteConflict:
    'The review is stale or the draft ID conflicted. Preview again before saving a new draft.',
  supplierQuoteUnavailable: 'Procurement evidence is unavailable.',
  supplierQuoteUncertain:
    'The save could not be confirmed. Retry this same draft or check it by ID.',
  supplierQuoteStaleScope:
    'The access scope changed. Review again in the selected scope.',
  supplierQuoteConfiguredHelpTitle: 'About configured article units',
  supplierQuoteConfiguredHelp:
    'Enter the quoted quantity in the article’s purchasing unit and the price basis in its stock or purchasing unit. Procurement checks the exact increments and shows the half-up result. Review and save are separate actions. Keep the draft ID and use the configured-units reader to reopen the frozen evidence in the original scope.',
  supplierQuoteConfiguredDenied:
    'Review and save with configured units are not permitted in this scope.',
  supplierQuoteConfiguredPreview: 'Review with configured article units',
  supplierQuoteConfiguredReview:
    'Procurement review with configured article units',
  supplierQuoteConfiguredReviewed:
    'Procurement returned the configured-unit preview. Check the original terms, units and rounding before saving.',
  supplierQuoteConfiguredSave: 'Save non-binding draft with configured units',
  supplierQuoteConfiguredRead: 'Read draft with configured units',
  supplierQuoteConfiguredSnapshot: 'Saved draft with configured article units',
  supplierQuoteMissingRoles:
    'Unknown: Procurement found no configured article unit roles in the selected scope.',
  supplierQuoteConfiguredInvalid:
    'Procurement rejected the terms. Check the supplier, unit codes, exact increments and numeric limits.',
  supplierQuoteRoleRevision: 'Article unit role revision',
  supplierQuoteStockIncrement: 'Stock increment',
  supplierQuotePurchaseIncrement: 'Purchasing increment',
  supplierQuoteConfiguredRatio: 'Configured purchase-to-stock ratio',
  supplierQuotePinnedPack: 'Pinned article pack rule',
  supplierQuotePurchaseRole: 'Purchasing unit source',
  supplierQuoteInheritedPurchase:
    'Inherited from the stock unit (no pack rule)',
  supplierQuoteConfiguredPackConflict:
    'The suggested pack size or unit differs from the configured ratio. Check the original quote and the article and unit selections. Correct the terms or enter the verified pack size and review again.',
  supplierQuoteConfirmedPackSize:
    'Pack size verified against the original quote',
  supplierQuotePackSizeInvalid:
    'Enter the verified pack size as a positive exact decimal.',
  supplierQuoteConfiguredMissingPending:
    'No draft was found for this ID in the selected scope. The save is still unconfirmed.',
  supplierQuoteConfiguredReadMismatch:
    'The saved draft differs from this review. This read does not confirm the attempted save.',
};

export const quoteDe: Record<keyof typeof quoteEn, string> = {
  supplierQuoteAssistAmbiguous:
    'Die Angebotsdaten konnten nicht eindeutig erkannt werden. Präzisieren Sie Menge und Preis oder geben Sie sie manuell ein.',
  supplierQuoteAssistUnavailable:
    'Die Modellassistenz für Angebote ist nicht verfügbar. Sie können die Daten manuell eingeben.',
  supplierQuoteAssistDisclosure:
    'Diese Aktion sendet den Zieltext an das konfigurierte Modell. Senden Sie nur die angebotene Menge und den Preis. Wählen Sie die Datensätze und erfassen Sie die Angebotsreferenz im Prüfformular.',
  supplierQuoteAssistSend: 'Angebotsdaten mit Modellassistenz vorschlagen',
  supplierQuoteAssistExample:
    'Lieferantenangebot prüfen: 2 CASE of 12, EUR .45 per 100 EA',
  supplierQuoteAssistTitle: 'Vorgeschlagene Lieferantenangebotsdaten',
  supplierQuoteAssistPack: 'Angegebene Einheiten je Packung',
  supplierQuoteAssistMissing: 'Noch zu ergänzen',
  supplierQuoteAssistTransfer: 'Vorgeschlagene Daten in die Prüfung übernehmen',
  supplierQuoteAssistTransferred:
    'Prüfen und bearbeiten Sie die vorgeschlagenen Daten. Wählen Sie den genauen Artikel und Lieferanten, geben Sie die Angebotsreferenz ein und ergänzen Sie fehlende Einheiten, bevor Sie die Prüfung durch den Einkauf anfordern.',
  supplierQuoteAssistPackConflict:
    'Die angegebene Packungsgröße stimmt nicht mit der aktuellen Verpackungsregel überein. Prüfen Sie das Originalangebot und die Auswahl von Artikel und Einheit.',
  quoteGoal: 'Ein Lieferantenangebot verstehen (synthetisch)',
  quoteTitle: 'Menge und Preisbasis vergleichen',
  quoteIntro:
    'Synthetische Beispiele und manuelle Eingabe für den lokalen Vergleich. Die Vorschau kontaktiert keinen Lieferanten und löst keine Buchung aus.',
  quotePackExample: 'Kartonbeispiel laden',
  quoteServiceExample: 'Dienstleistungsbeispiel laden',
  quoteQuantityTerms: 'Angebotsmenge',
  quotePriceTerms: 'Angebotspreis',
  quoteQuantity: 'Menge',
  quoteQuantityUnit: 'Mengeneinheit',
  quoteAmount: 'Preisbetrag',
  quoteCurrency: 'Währung',
  quoteBasis: 'Preisbasis (je)',
  quotePriceUnit: 'Preiseinheit',
  quoteEvidence: 'Umrechnungsnachweis',
  quotePackEvidence: 'Synthetisches Verpackungsdatenblatt',
  quoteUnknown: 'Unbekannt',
  quoteInvalid: 'Ungültige Eingabe',
  quoteQuantityError:
    'Eine positive Menge mit der für die Einheit zulässigen Genauigkeit eingeben.',
  quoteAmountError:
    'Einen nichtnegativen Betrag im angegebenen Format eingeben.',
  quoteBasisError:
    'Eine positive Basis mit der für die Preiseinheit zulässigen Genauigkeit eingeben.',
  quoteDecimalHint:
    'Dezimalkomma verwenden (z. B. 1,25), ohne Tausendertrennzeichen. Bis zu 18 Vor- und 6 Nachkommastellen. Für Menge und Basis: EA und CASE ganzzahlig, KG bis zu 3 und H bis zu 2 Nachkommastellen.',
  quoteCalculate: 'Exakte Werte anzeigen',
  quoteResult: 'Synthetische Vorschau',
  quoteOriginalQuantity: 'Ursprüngliche Menge und Einheit',
  quoteOriginalPrice: 'Ursprünglicher Preis und Preisbasis',
  quoteInPriceUnit: 'Menge in Preiseinheit',
  quoteComparison: 'Gleichwertige Preise',
  quoteLineAmount: 'Exakter Nettopositionsbetrag vor Rundung',
  quoteRoundedLineAmount: 'Gerundeter Nettopositionsbetrag (synthetisch)',
  quoteRoundedOutOfRange:
    'Unbekannt: Der gerundete Betrag überschreitet 18 Vorkommastellen.',
  quoteRoundingPolicy: 'Synthetische Rundungsregel',
  quoteHalfEven:
    'Einmal auf die Währungsgenauigkeit runden; bei Gleichstand zur geraden Ziffer',
  quoteHalfUp:
    'Einmal auf die Währungsgenauigkeit runden; bei Gleichstand von null weg',
  quotePostingAmount: 'Buchungsbetrag',
  quoteNoConversion: 'Keine Umrechnung nötig; die Einheiten stimmen überein.',
  quoteIncompatible: 'Der gewählte Nachweis passt nicht zu diesen Einheiten.',
  quoteConversionOutOfRange:
    'Die umgerechnete Menge überschreitet den Wertebereich oder die Genauigkeit der Preiseinheit.',
  quotePer: 'je',
  quoteReady: 'Synthetische Vorschau aktualisiert.',
  quoteIncomplete: 'Vorschau aktualisiert. Einige Werte sind unbekannt.',
  quoteFixInput:
    'Die markierte Dezimaleingabe korrigieren, um die Vorschau zu vervollständigen.',
  supplierQuoteTitle: 'Ein Lieferantenangebot prüfen',
  supplierQuoteTerms: 'Konditionen des Lieferantenangebots',
  supplierQuoteIntro:
    'Artikel und Lieferant per Geschäftsreferenz auswählen oder bekannte IDs eingeben. Danach die ursprünglichen Angebotskonditionen eingeben. Der Einkauf prüft Lieferant und Artikel-Verpackungsregel im gewählten Geltungsbereich. Ein unverbindlicher Entwurf wird separat gespeichert.',
  supplierQuoteDisabled:
    'Lieferantenangebotsentwürfe sind in diesem Arbeitsbereichsprofil nicht verfügbar.',
  supplierQuoteReferences: 'Referenzen im gewählten Geltungsbereich',
  supplierQuoteArticle: 'Artikel-ID',
  supplierQuoteSupplier: 'Lieferanten-ID',
  supplierQuoteReference: 'Lieferanten-Angebotsreferenz',
  quoteLookupArticle: 'Artikel',
  quoteLookupBy: 'Suchen nach',
  quoteLookupCode: 'Lieferantencode',
  quoteLookupName: 'Genauer Name',
  quoteLookupArticleChoice: 'Passende Artikel',
  quoteLookupSupplierChoice: 'Passende Lieferanten',
  quoteLookupPlaceholder: 'Datensatz auswählen',
  quoteLookupUse: 'Ausgewählten Datensatz übernehmen',
  quoteLookupSelected: 'Ausgewählt',
  quoteLookupClear: 'Auswahl löschen',
  quoteLookupNext: 'Nächste Lieferantenseite prüfen',
  quoteLookupInvalid:
    'Den genauen Namen, eine gültige Artikelnummer oder einen gültigen Lieferantencode eingeben.',
  quoteLookupDenied:
    'Die Suche nach Referenzen ist im gewählten Geltungsbereich nicht erlaubt.',
  quoteLookupUnknown:
    'Unbekannt: Im gewählten Geltungsbereich passt keine Referenz.',
  quoteLookupFailed: 'Die Suche nach Referenzen ist nicht verfügbar.',
  quoteLookupPartial:
    'Weitere Lieferantenseiten sind verfügbar. Die Suche dort fortsetzen.',
  quoteLookupAmbiguous:
    'Mehrere Datensätze passen. Die genaue Artikelnummer oder den genauen Lieferantencode auswählen.',
  quoteLookupTooMany:
    'Weitere Datensätze passen. Die Suche mit der genauen Artikelnummer oder dem genauen Lieferantencode eingrenzen.',
  quoteLookupChoose: 'Den genauen Datensatz für dieses Angebot auswählen.',
  supplierQuoteDecimal:
    'Dezimalkomma verwenden (z. B. 0,45), ohne Tausendertrennzeichen. Bis zu 18 Vor- und 6 Nachkommastellen sowie die gültigen Einheitencodes verwenden.',
  supplierQuotePreview: 'Vorschau vom Einkauf abrufen',
  supplierQuoteReview: 'Vorschau des Einkaufs zur Prüfung',
  supplierQuoteReviewed:
    'Die Vorschau liegt vor. Vor dem Speichern die ursprünglichen Konditionen und die Regel prüfen.',
  supplierQuoteSave: 'Unverbindlichen Entwurf speichern',
  supplierQuoteRetry: 'Denselben Speichervorgang wiederholen',
  supplierQuoteCheckPending: 'Diesen Entwurf per ID prüfen',
  supplierQuotePendingId: 'Entwurfs-ID für die Wiederherstellung',
  supplierQuoteDraftId: 'ID des gespeicherten Entwurfs',
  supplierQuoteRead: 'Gespeicherten Entwurf abrufen',
  supplierQuotePolicyReadOnly:
    'Aktionen mit versionierter Rundungsregel sind schreibgeschützt. Zum Speichern zuerst die Standardvorschau vom Einkauf abrufen.',
  supplierQuoteReviewedSaveIntro:
    'Die Standardvorschau verwendet Revision 1. Für einen kaufmännisch gerundeten Entwurf Revision 2 prüfen und separat bestätigen. Zum erneuten Öffnen die gespeicherte Rundungsregel abrufen.',
  supplierQuoteHalfUpPreview: 'Mit Rundungsregel Revision 2 prüfen',
  supplierQuoteHalfUpReview:
    'Prüfung des Einkaufs mit Rundungsregel Revision 2',
  supplierQuoteHalfUpSave: 'Unverbindlichen Entwurf mit Revision 2 speichern',
  supplierQuotePolicyPreview: 'Vorschau mit Rundungsregel Revision 2',
  supplierQuotePolicyReview:
    'Vorschau mit Rundungsregel Revision 2 (schreibgeschützt)',
  supplierQuotePolicyReviewed:
    'Die schreibgeschützte Vorschau des Einkaufs mit Revision 2 liegt vor.',
  supplierQuotePolicyRead: 'Entwurf mit gespeicherter Rundungsregel abrufen',
  supplierQuotePolicySnapshot:
    'Entwurf mit gespeicherter Rundungsregel (schreibgeschützt)',
  supplierQuoteInvalidId:
    'Die genaue UUID des gespeicherten Entwurfs eingeben.',
  supplierQuoteSnapshot: 'Gespeicherter Einkaufsentwurf',
  supplierQuoteRule: 'Verpackungsregel des Artikels',
  supplierQuoteRevision: 'Revision',
  supplierQuoteScope: 'Mandant / Organisation',
  supplierQuoteStockQuantity: 'Menge in Lagereinheit',
  supplierQuoteRounded: 'Gerundeter Nettopositionsbetrag',
  supplierQuoteRounding: 'Rundungsregel des Einkaufs',
  supplierQuoteSaved: 'Der Einkauf hat den unverbindlichen Entwurf bestätigt.',
  supplierQuoteOpenSaved: 'Gespeichertes Lieferantenangebot öffnen',
  supplierQuoteSignInRequired:
    'Melden Sie sich an, um dieses gespeicherte Lieferantenangebot zu öffnen.',
  supplierQuoteReadBack:
    'Der Einkauf hat die ursprünglich gespeicherten Nachweise geliefert.',
  supplierQuoteDenied:
    'Zugriff auf diese Angebotsaktion im gewählten Geltungsbereich verweigert.',
  supplierQuoteMissingRule:
    'Unbekannt: Im gewählten Geltungsbereich wurde keine Artikel-Verpackungsregel gefunden.',
  supplierQuoteMissingDraft:
    'Unbekannt: Der Entwurf wurde im gewählten Geltungsbereich nicht gefunden.',
  supplierQuoteInvalid:
    'IDs, Angebotsreferenz, Einheiten und exakte Dezimalwerte prüfen.',
  supplierQuoteConflict:
    'Die Prüfung ist veraltet oder die Entwurfs-ID steht im Konflikt. Vor einem neuen Entwurf erneut die Vorschau abrufen.',
  supplierQuoteUnavailable: 'Die Nachweise des Einkaufs sind nicht verfügbar.',
  supplierQuoteUncertain:
    'Das Speichern konnte nicht bestätigt werden. Denselben Entwurf erneut speichern oder per ID prüfen.',
  supplierQuoteStaleScope:
    'Der Geltungsbereich hat sich geändert. Im gewählten Geltungsbereich erneut prüfen.',
  supplierQuoteConfiguredHelpTitle: 'Hilfe zu konfigurierten Artikeleinheiten',
  supplierQuoteConfiguredHelp:
    'Die Angebotsmenge in der Einkaufseinheit des Artikels und die Preisbasis in seiner Lager- oder Einkaufseinheit eingeben. Der Einkauf prüft die exakten Schrittweiten und zeigt das kaufmännisch gerundete Ergebnis. Prüfung und Speichern sind getrennte Aktionen. Die Entwurfs-ID aufbewahren und die gespeicherten Nachweise im ursprünglichen Geltungsbereich mit dem Abruf für konfigurierte Einheiten öffnen.',
  supplierQuoteConfiguredDenied:
    'Prüfen und Speichern mit konfigurierten Einheiten sind in diesem Geltungsbereich nicht erlaubt.',
  supplierQuoteConfiguredPreview: 'Mit konfigurierten Artikeleinheiten prüfen',
  supplierQuoteConfiguredReview:
    'Prüfung des Einkaufs mit konfigurierten Artikeleinheiten',
  supplierQuoteConfiguredReviewed:
    'Die Vorschau mit konfigurierten Einheiten liegt vor. Vor dem Speichern die ursprünglichen Konditionen, Einheiten und Rundung prüfen.',
  supplierQuoteConfiguredSave:
    'Unverbindlichen Entwurf mit konfigurierten Einheiten speichern',
  supplierQuoteConfiguredRead: 'Entwurf mit konfigurierten Einheiten abrufen',
  supplierQuoteConfiguredSnapshot:
    'Gespeicherter Entwurf mit konfigurierten Artikeleinheiten',
  supplierQuoteMissingRoles:
    'Unbekannt: Im gewählten Geltungsbereich wurden keine konfigurierten Einheitentypen für den Artikel gefunden.',
  supplierQuoteConfiguredInvalid:
    'Der Einkauf hat die Konditionen abgelehnt. Lieferant, Einheitencodes, exakte Schrittweiten und Zahlenbereiche prüfen.',
  supplierQuoteRoleRevision: 'Revision der Artikeleinheiten',
  supplierQuoteStockIncrement: 'Schrittweite der Lagereinheit',
  supplierQuotePurchaseIncrement: 'Schrittweite der Einkaufseinheit',
  supplierQuoteConfiguredRatio:
    'Konfiguriertes Verhältnis von Einkaufs- zu Lagereinheit',
  supplierQuotePinnedPack: 'Fest referenzierte Verpackungsregel des Artikels',
  supplierQuotePurchaseRole: 'Herkunft der Einkaufseinheit',
  supplierQuoteInheritedPurchase:
    'Von der Lagereinheit übernommen (keine Verpackungsregel)',
  supplierQuoteConfiguredPackConflict:
    'Die vorgeschlagene Packungsgröße oder Einheit weicht vom konfigurierten Verhältnis ab. Das Originalangebot sowie Artikel und Einheiten prüfen. Die Konditionen korrigieren oder die geprüfte Packungsgröße eingeben und erneut prüfen.',
  supplierQuoteConfirmedPackSize:
    'Mit dem Originalangebot abgeglichene Packungsgröße',
  supplierQuotePackSizeInvalid:
    'Die geprüfte Packungsgröße als exakte positive Dezimalzahl eingeben.',
  supplierQuoteConfiguredMissingPending:
    'Im gewählten Geltungsbereich wurde kein Entwurf zu dieser ID gefunden. Das Speichern ist weiterhin unbestätigt.',
  supplierQuoteConfiguredReadMismatch:
    'Der gespeicherte Entwurf weicht von dieser Prüfung ab. Der Abruf bestätigt den Speicherversuch nicht.',
};
