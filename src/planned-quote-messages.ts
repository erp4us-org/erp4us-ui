export const plannedQuoteEn = {
  workspaceSavedOffersExample:
    'Show saved supplier quotes for this planned purchase line',
  workspaceSavedOffersChooseReservation:
    'To find saved supplier offers, open a confirmed order’s reservation with a Procurement draft.',
  workspaceSavedOffersChooseLine:
    'Choose an exact planned purchase line in the Procurement draft, then select Find saved offers.',
  workspaceSavedOffersMissing:
    'The selected planned purchase line was not found in this scope.',
  workspaceSavedOffersNoDraft:
    'No Procurement draft is available for this reservation. Open another confirmed order’s reservation to choose a planned purchase line.',
  plannedQuoteTitle: 'Configured quote on the planned purchase line',
  plannedQuoteLookupHint:
    'If you know the saved draft ID, you can read it directly in this company and organization.',
  plannedQuoteDiscoveryTitle: 'Saved supplier offers',
  plannedQuoteDiscoveryHint:
    'Compare the terms frozen when each draft was saved. These results do not establish current validity or eligibility.',
  plannedQuoteDiscoveryFilter: 'Filter by supplier (optional)',
  plannedQuoteDiscoverySearch: 'Find saved offers',
  plannedQuoteDiscoveryReview: 'Review offer',
  plannedQuoteDiscoveryNet: 'Frozen net',
  plannedQuoteDiscoveryReady: 'Saved offers loaded.',
  plannedQuoteDiscoveryEmpty:
    'No saved offers match this planned line and filter.',
  plannedQuoteDiscoveryTruncated:
    'Only the first 20 offers are shown. Narrow the search by supplier.',
  plannedQuoteDiscoveryDenied:
    'Access to saved offers was denied in the selected scope.',
  plannedQuoteDiscoveryMissing:
    'The planned line could not be found in this scope, or this Procurement version does not support offer discovery.',
  plannedQuoteDiscoveryUnavailable:
    'Saved offers are unavailable. Try again or read a known draft ID.',
  plannedQuoteOpenReservation:
    'Open the reservation to find saved supplier offers',
  plannedQuoteLine: 'Exact planned purchase line',
  plannedQuoteChooseLine: 'Choose a planned line',
  plannedQuoteNoPin: 'No material revision',
  plannedQuoteRead: 'Read saved configured quote',
  plannedQuoteReview: 'Review the quote for this line',
  plannedQuoteReadReady: 'Saved quote loaded. Review it before selecting.',
  plannedQuoteSelect: 'Confirm quote selection',
  plannedQuoteSelectHint:
    'Selection creates a new terms revision. Previous approvals do not carry over. Procurement checks compatibility when you confirm. This does not approve or issue an order.',
  plannedQuoteBasis: 'Terms revision being replaced',
  plannedQuoteDirty:
    'Save or reload your terms edits before selecting a quote.',
  plannedQuoteNone: 'No configured quotes selected on this terms revision.',
  plannedQuoteCurrent: 'Frozen selections on terms revision',
  plannedQuoteHistory: 'Read frozen quote history',
  plannedQuoteHistoryRevision: 'Historical terms revision',
  plannedQuoteHistoryResult: 'Frozen selections on historical terms revision',
  plannedQuoteCompatible:
    'Procurement confirmed compatibility with issuance. The usual approvals are still required.',
  plannedQuoteReviewOnly:
    'Procurement marked this quote review-only. Approval and issuance require the same whole-EA stock quantity, exact EUR price per 1 EA and matching line total. The owner does not report which price condition differs.',
  plannedQuoteReplace:
    'Select a compatible quote or save revised purchase terms. Saving ordinary terms clears all quote selections on the new revision; earlier evidence remains readable.',
  plannedQuoteSaved:
    'Procurement verified the frozen selection on terms revision',
  plannedQuoteMissing:
    'The quote or terms revision was not found in the selected scope.',
  plannedQuoteConflict:
    'Procurement rejected the selection. The terms or Article evidence may be stale, the supplier or stock quantity may not match the line, or the plan may already be issued. Reload the terms before reviewing again.',
  plannedQuoteInvalid: 'Procurement rejected the selection request.',
  plannedQuoteEvidenceRetry: 'Check current quote evidence again',
  plannedQuoteUncertain:
    'Selection outcome unknown. Retry the identical selection in this session and scope. If you leave, check the frozen evidence for the next terms revision in the original scope.',
  plannedQuoteRetryDenied:
    'Procurement denied the retry. The original outcome is still unknown. Check the frozen evidence for the next terms revision in the original scope.',
  plannedQuoteUnverified:
    'Selection acknowledged. The frozen evidence could not be verified yet. Check it again without submitting another selection.',
  plannedQuoteRetry: 'Retry the same quote selection',
  plannedQuoteVerify: 'Check the saved selection',
};

export const plannedQuoteDe: Record<keyof typeof plannedQuoteEn, string> = {
  workspaceSavedOffersExample:
    'Zeige gespeicherte Lieferantenangebote für diese geplante Einkaufsposition',
  workspaceSavedOffersChooseReservation:
    'Öffnen Sie für die Angebotssuche die Reservierung eines bestätigten Auftrags mit einem Einkaufsentwurf.',
  workspaceSavedOffersChooseLine:
    'Wählen Sie im Einkaufsentwurf eine genaue geplante Einkaufsposition und dann „Gespeicherte Angebote suchen“.',
  workspaceSavedOffersMissing:
    'Die gewählte geplante Einkaufsposition wurde in diesem Geltungsbereich nicht gefunden.',
  workspaceSavedOffersNoDraft:
    'Für diese Reservierung ist kein Einkaufsentwurf verfügbar. Öffnen Sie die Reservierung eines anderen bestätigten Auftrags, um eine geplante Einkaufsposition zu wählen.',
  plannedQuoteTitle: 'Konfiguriertes Angebot für die geplante Einkaufsposition',
  plannedQuoteLookupHint:
    'Wenn Sie die gespeicherte Entwurfs-ID kennen, können Sie den Entwurf in diesem Unternehmen und dieser Organisation direkt lesen.',
  plannedQuoteDiscoveryTitle: 'Gespeicherte Lieferantenangebote',
  plannedQuoteDiscoveryHint:
    'Vergleichen Sie die beim Speichern festgehaltenen Konditionen. Die Ergebnisse belegen keine aktuelle Gültigkeit oder Eignung.',
  plannedQuoteDiscoveryFilter: 'Nach Lieferant filtern (optional)',
  plannedQuoteDiscoverySearch: 'Gespeicherte Angebote suchen',
  plannedQuoteDiscoveryReview: 'Angebot prüfen',
  plannedQuoteDiscoveryNet: 'Festgehaltener Nettobetrag',
  plannedQuoteDiscoveryReady: 'Gespeicherte Angebote wurden geladen.',
  plannedQuoteDiscoveryEmpty:
    'Keine gespeicherten Angebote passen zur geplanten Position und zum Filter.',
  plannedQuoteDiscoveryTruncated:
    'Nur die ersten 20 Angebote werden angezeigt. Grenzen Sie die Suche nach Lieferant ein.',
  plannedQuoteDiscoveryDenied:
    'Der Zugriff auf gespeicherte Angebote wurde im gewählten Geltungsbereich verweigert.',
  plannedQuoteDiscoveryMissing:
    'Die geplante Position wurde im gewählten Geltungsbereich nicht gefunden oder diese Einkaufsversion unterstützt die Angebotssuche nicht.',
  plannedQuoteDiscoveryUnavailable:
    'Gespeicherte Angebote sind nicht verfügbar. Versuchen Sie es erneut oder lesen Sie eine bekannte Entwurfs-ID.',
  plannedQuoteOpenReservation:
    'Reservierung öffnen, um gespeicherte Lieferantenangebote zu suchen',
  plannedQuoteLine: 'Genaue geplante Einkaufsposition',
  plannedQuoteChooseLine: 'Geplante Position auswählen',
  plannedQuoteNoPin: 'Keine Materialrevision',
  plannedQuoteRead: 'Gespeichertes konfiguriertes Angebot lesen',
  plannedQuoteReview: 'Angebot für diese Position prüfen',
  plannedQuoteReadReady:
    'Gespeichertes Angebot geladen. Prüfen Sie es vor der Auswahl.',
  plannedQuoteSelect: 'Angebotsauswahl bestätigen',
  plannedQuoteSelectHint:
    'Die Auswahl erzeugt eine neue Konditionsrevision. Frühere Freigaben gelten dafür nicht. Der Einkauf prüft die Kompatibilität bei der Bestätigung. Dabei wird keine Bestellung freigegeben oder ausgestellt.',
  plannedQuoteBasis: 'Zu ersetzende Konditionsrevision',
  plannedQuoteDirty:
    'Speichern oder laden Sie Ihre Konditionen vor der Angebotsauswahl neu.',
  plannedQuoteNone:
    'In dieser Konditionsrevision wurde kein konfiguriertes Angebot ausgewählt.',
  plannedQuoteCurrent: 'Unveränderliche Auswahlen in Konditionsrevision',
  plannedQuoteHistory: 'Unveränderlichen Angebotsverlauf lesen',
  plannedQuoteHistoryRevision: 'Historische Konditionsrevision',
  plannedQuoteHistoryResult:
    'Unveränderliche Auswahlen in historischer Konditionsrevision',
  plannedQuoteCompatible:
    'Der Einkauf hat die Kompatibilität für die Ausstellung bestätigt. Die üblichen Freigaben sind weiterhin erforderlich.',
  plannedQuoteReviewOnly:
    'Der Einkauf hat das Angebot als nur zur Prüfung gekennzeichnet. Freigabe und Ausstellung erfordern dieselbe ganzzahlige Lagermenge in EA, denselben exakten EUR-Preis je 1 EA und denselben Positionsbetrag. Der Einkauf meldet nicht, welche Preisbedingung abweicht.',
  plannedQuoteReplace:
    'Wählen Sie ein kompatibles Angebot aus oder speichern Sie geänderte Konditionen. Beim regulären Speichern werden die Angebotsauswahlen aus der neuen Revision entfernt; frühere Nachweise bleiben abrufbar.',
  plannedQuoteSaved:
    'Der Einkauf hat die unveränderliche Auswahl in folgender Konditionsrevision bestätigt:',
  plannedQuoteMissing:
    'Das Angebot oder die Konditionsrevision wurde im gewählten Geltungsbereich nicht gefunden.',
  plannedQuoteConflict:
    'Der Einkauf hat die Auswahl abgelehnt. Konditionen oder Artikelnachweise können veraltet sein, der Lieferant oder die Lagermenge kann von der Position abweichen oder der Plan wurde bereits bestellt. Laden Sie vor der nächsten Prüfung die Konditionen neu.',
  plannedQuoteInvalid: 'Der Einkauf hat die Auswahlanfrage abgelehnt.',
  plannedQuoteEvidenceRetry: 'Aktuelle Angebotsnachweise erneut prüfen',
  plannedQuoteUncertain:
    'Das Ergebnis der Auswahl ist unbekannt. Wiederholen Sie dieselbe Auswahl in dieser Sitzung und in diesem Geltungsbereich. Nach dem Verlassen prüfen Sie den Nachweis der nächsten Konditionsrevision im ursprünglichen Geltungsbereich.',
  plannedQuoteRetryDenied:
    'Der Einkauf hat die Wiederholung verweigert. Das ursprüngliche Ergebnis ist weiterhin unbekannt. Prüfen Sie den Nachweis der nächsten Konditionsrevision im ursprünglichen Geltungsbereich.',
  plannedQuoteUnverified:
    'Die Auswahl wurde angenommen. Der unveränderliche Nachweis konnte noch nicht bestätigt werden. Prüfen Sie ihn erneut, ohne eine weitere Auswahl zu senden.',
  plannedQuoteRetry: 'Dieselbe Angebotsauswahl erneut senden',
  plannedQuoteVerify: 'Gespeicherte Auswahl prüfen',
};
