export const articleVersionEn = {
  articleVersionsTab: 'Versions',
  articleVersionsHelp:
    'An article has versions like software: v1.0, v1.1, v2.0. Purchase orders order the current version and print it next to the article number.',
  articleVersionsUnavailable:
    'Master Data could not read the versions. Try again.',
  articleVersionsDenied: 'Your role may not see the versions of this article.',
  articleVersionColumn: 'Version',
  articleVersionStateColumn: 'State',
  articleVersionReasonColumn: 'Reason',
  articleVersionReleasedColumn: 'Released',
  articleVersionDrawingColumn: 'Drawing',
  articleVersionDraft: 'Draft',
  articleVersionStateReleased: 'Released',
  articleVersionStateDraft: 'Draft',
  articleVersionCurrent: 'Current',
  articleVersionFirst: 'First version',
  articleVersionNoDrawing: 'No drawing',
  articleVersionDocumentVersion: 'version {version}',
  articleVersionNew: 'New version',
  articleVersionReasonLabel: 'What changed?',
  articleVersionReasonHint: 'For example: plate 2 mm thicker, holes moved.',
  articleVersionDrawingLabel: 'Drawing',
  articleVersionNoDrawingOption: 'No drawing',
  articleVersionNoDrawings:
    'This article has no file of kind Drawing yet. Upload one on the Files tab.',
  articleVersionSaveDraft: 'Save draft',
  articleVersionDraftSaved:
    'Draft saved. Release it when the new part is ready.',
  articleVersionDraftExists:
    'This article already has a draft. Release that one first.',
  articleVersionLinkDrawing: 'Link drawing',
  articleVersionSaveDrawing: 'Save drawing',
  articleVersionRelease: 'Release…',
  articleVersionReleaseTitle: 'Release the new version of {sku}',
  articleVersionQuestion: 'Can the new part replace the old one everywhere?',
  articleVersionYes: 'Yes, it fits and works wherever the old one is used.',
  articleVersionYesResult: 'It becomes {label}.',
  articleVersionNo: 'No, it does not fit or work everywhere.',
  articleVersionNoResult: 'It becomes {label}, a new main version.',
  articleVersionReleaseConfirm: 'Release',
  articleVersionCancel: 'Cancel',
  articleVersionReleasedAs:
    'Released as {label}. Purchase orders now order {label}.',
  articleVersionConflict:
    'The versions changed meanwhile. They were read again; check and try again.',
  articleVersionWriteFailed: 'Master Data did not save it. Try again.',
  articleVersionWriteDenied:
    'Your role may not change the versions of this article.',
  articleVersionInvalid: 'Enter what changed, up to 500 characters.',
  articleVersionAffected: 'Open purchase orders on an older version',
  articleVersionAffectedHelp:
    'Tell these suppliers about {label}, or change the order.',
  articleVersionAffectedNone: 'No open purchase order orders an older version.',
  articleVersionAffectedUnavailable:
    'Procurement could not list the open purchase orders. Look at them under Purchasing.',
  articleVersionAffectedTruncated:
    'Only the first 500 open orders were checked.',
  articleVersionAffectedReceived: '{received} of {quantity} received',
  articleVersionBeforeVersions: 'ordered before versions',
  articleVersionPurchaseDraft: 'Draft purchase order',
};

export const articleVersionDe: Record<keyof typeof articleVersionEn, string> = {
  articleVersionsTab: 'Versionen',
  articleVersionsHelp:
    'Ein Artikel hat Versionen wie Software: v1.0, v1.1, v2.0. Bestellungen bestellen die aktuelle Version und drucken sie neben der Artikelnummer.',
  articleVersionsUnavailable:
    'Die Stammdaten konnten die Versionen nicht lesen. Versuchen Sie es erneut.',
  articleVersionsDenied:
    'Ihre Rolle darf die Versionen dieses Artikels nicht sehen.',
  articleVersionColumn: 'Version',
  articleVersionStateColumn: 'Status',
  articleVersionReasonColumn: 'Grund',
  articleVersionReleasedColumn: 'Freigegeben',
  articleVersionDrawingColumn: 'Zeichnung',
  articleVersionDraft: 'Entwurf',
  articleVersionStateReleased: 'Freigegeben',
  articleVersionStateDraft: 'Entwurf',
  articleVersionCurrent: 'Aktuell',
  articleVersionFirst: 'Erste Version',
  articleVersionNoDrawing: 'Keine Zeichnung',
  articleVersionDocumentVersion: 'Version {version}',
  articleVersionNew: 'Neue Version',
  articleVersionReasonLabel: 'Was hat sich geändert?',
  articleVersionReasonHint:
    'Zum Beispiel: Platte 2 mm dicker, Bohrungen versetzt.',
  articleVersionDrawingLabel: 'Zeichnung',
  articleVersionNoDrawingOption: 'Keine Zeichnung',
  articleVersionNoDrawings:
    'Dieser Artikel hat noch keine Datei der Art Zeichnung. Laden Sie eine im Reiter Dateien hoch.',
  articleVersionSaveDraft: 'Entwurf speichern',
  articleVersionDraftSaved:
    'Entwurf gespeichert. Geben Sie ihn frei, wenn das neue Teil fertig ist.',
  articleVersionDraftExists:
    'Dieser Artikel hat schon einen Entwurf. Geben Sie zuerst diesen frei.',
  articleVersionLinkDrawing: 'Zeichnung verknüpfen',
  articleVersionSaveDrawing: 'Zeichnung speichern',
  articleVersionRelease: 'Freigeben…',
  articleVersionReleaseTitle: 'Neue Version von {sku} freigeben',
  articleVersionQuestion: 'Kann das neue Teil das alte überall ersetzen?',
  articleVersionYes:
    'Ja, es passt und funktioniert überall, wo das alte verwendet wird.',
  articleVersionYesResult: 'Es wird {label}.',
  articleVersionNo: 'Nein, es passt oder funktioniert nicht überall.',
  articleVersionNoResult: 'Es wird {label}, eine neue Hauptversion.',
  articleVersionReleaseConfirm: 'Freigeben',
  articleVersionCancel: 'Abbrechen',
  articleVersionReleasedAs:
    'Als {label} freigegeben. Bestellungen bestellen jetzt {label}.',
  articleVersionConflict:
    'Die Versionen haben sich inzwischen geändert. Sie wurden neu gelesen; prüfen Sie und versuchen Sie es erneut.',
  articleVersionWriteFailed:
    'Die Stammdaten haben nicht gespeichert. Versuchen Sie es erneut.',
  articleVersionWriteDenied:
    'Ihre Rolle darf die Versionen dieses Artikels nicht ändern.',
  articleVersionInvalid:
    'Geben Sie ein, was sich geändert hat, höchstens 500 Zeichen.',
  articleVersionAffected: 'Offene Bestellungen auf einer älteren Version',
  articleVersionAffectedHelp:
    'Informieren Sie diese Lieferanten über {label} oder ändern Sie die Bestellung.',
  articleVersionAffectedNone:
    'Keine offene Bestellung bestellt eine ältere Version.',
  articleVersionAffectedUnavailable:
    'Der Einkauf konnte die offenen Bestellungen nicht auflisten. Sehen Sie unter Einkauf nach.',
  articleVersionAffectedTruncated:
    'Nur die ersten 500 offenen Bestellungen wurden geprüft.',
  articleVersionAffectedReceived: '{received} von {quantity} erhalten',
  articleVersionBeforeVersions: 'vor den Versionen bestellt',
  articleVersionPurchaseDraft: 'Bestellentwurf',
};
