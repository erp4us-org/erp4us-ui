export const pimEn = {
  pimAny: 'Any',
  pimReview: 'Review change',
  pimConfirm: 'Confirm change',
  pimWriteDenied: 'Master Data denied this change.',
  pimWriteConflict:
    'Master Data reported a conflict. Review the current facts before preparing another change.',
  pimWriteRejected: 'Master Data rejected the values or operation.',
  pimWriteUnavailable:
    'This change is unavailable for this Article on the selected owner.',
  pimWriteUnconfirmed:
    'The change could not be confirmed. Inspect the current facts before preparing another change.',
  pimWriteSaved: 'Change saved and confirmed by Master Data.',
  pimEditLifecycle: 'Change lifecycle',
  pimEditPolicy: 'Edit company policy',
  pimReason: 'Reason',
  pimReferences: 'Standard references (one per line)',
  pimLifecycleHint:
    'Leaving Active clears the preferred flag. Obsolete is permanent. Existing documents are unchanged.',
  pimInvalid: 'Check the values and complete the required fields.',
  pimMembershipIncompatible:
    'Clear the lifecycle and preferred filters to search by exact choice ID.',
  pimCatalogUnsupported:
    'This Master Data runtime cannot serve the combined catalog.',
};

export const pimDe = {
  pimAny: 'Beliebig',
  pimReview: 'Änderung prüfen',
  pimConfirm: 'Änderung bestätigen',
  pimWriteDenied: 'Die Stammdaten haben diese Änderung verweigert.',
  pimWriteConflict:
    'Die Stammdaten melden einen Konflikt. Prüfen Sie die aktuellen Angaben vor einer weiteren Änderung.',
  pimWriteRejected:
    'Die Stammdaten haben die Werte oder den Vorgang abgelehnt.',
  pimWriteUnavailable:
    'Diese Änderung ist für diesen Artikel beim zuständigen Dienst nicht verfügbar.',
  pimWriteUnconfirmed:
    'Die Änderung konnte nicht bestätigt werden. Prüfen Sie die aktuellen Angaben vor einer weiteren Änderung.',
  pimWriteSaved: 'Änderung gespeichert und durch die Stammdaten bestätigt.',
  pimEditLifecycle: 'Lebenszyklus ändern',
  pimEditPolicy: 'Unternehmensrichtlinie bearbeiten',
  pimReason: 'Grund',
  pimReferences: 'Normreferenzen (eine pro Zeile)',
  pimLifecycleHint:
    'Beim Verlassen von Aktiv entfällt die Bevorzugung. Obsolet ist endgültig. Bestehende Belege bleiben unverändert.',
  pimInvalid: 'Prüfen Sie die Werte und füllen Sie die Pflichtfelder aus.',
  pimMembershipIncompatible:
    'Setzen Sie Lebenszyklus und Bevorzugung zurück, um nach einer exakten Auswahl-ID zu suchen.',
  pimCatalogUnsupported:
    'Diese Stammdaten-Laufzeit unterstützt den kombinierten Katalog nicht.',
} satisfies Record<keyof typeof pimEn, string>;
