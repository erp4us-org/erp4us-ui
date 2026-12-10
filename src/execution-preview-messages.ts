const en = {
  details: 'Execution details',
  heading: 'Production execution',
  terms: 'Ship complete',
  termsHelp:
    'For ten Atlas modules, you can record ship-complete terms on this draft. Partial shipment is not permitted.',
  savedTerms: 'Shipment terms: ship complete',
  refresh: 'Refresh run evidence',
  busy: 'Checking owner records…',
  denied: 'The owner denied access in the current scope.',
  unavailable:
    'Owner evidence could not be verified. Refresh before continuing.',
  readinessMissing: 'No frozen make row was found for this assembly and line.',
  readinessIneligible:
    'This run is no longer eligible or Inventory cannot use its plan shape.',
  readinessReady: 'All direct inputs were held at the time of this check.',
  readinessBlocked: 'Production is blocked by missing held inputs.',
  observed: 'Observed (UTC)',
  frozenPlan: 'Frozen plan',
  output: 'Planned good output',
  input: 'Direct input',
  required: 'Required',
  held: 'Held for this run',
  missing: 'Missing',
  release: 'Release run',
  released: 'Run released',
  openSavedRun: 'Open saved run review',
  runReviewIntro:
    'Review the saved Manufacturing release and any accepted actuals for the exact run.',
  savedRunId: 'Run ID',
  runReleasedAt: 'Released (UTC)',
  runRecordedAt: 'Recorded (UTC)',
  runReviewUnavailable:
    'Saved run review is unavailable in this runtime. It requires the opt-in Manufacturing execution profile.',
  runSignIn: 'Sign in through Local demo access to review this saved run.',
  runUnknown:
    'The exact saved release was not found in this scope. Run evidence is unknown.',
  runActualsUnknown:
    'No accepted completion was found. Completed quantities are unknown.',
  runQuantityHelp:
    'The released instructions specify the direct inputs to consume and the planned good output. Accepted actuals are the measured whole pieces (EA) Manufacturing saved. For example, 10 planned pieces do not establish that 10 were made. This preview rejects a measured quantity that differs from the release.',
  runProvenanceHelp:
    'Manufacturing provides the release and completion IDs and timestamps. The release identifies the Sales order, line, assembly revision and frozen material plan used for the instructions; it does not report current stock or holds.',
  releaseMissing: 'No saved release was found.',
  completionMissing: 'No accepted actuals were found.',
  retry: 'Retry the same command',
  instructions: 'Released instructions',
  actualOutput: 'Measured good output (EA)',
  actualInput: 'Measured input (EA)',
  record: 'Record completion',
  recorded: 'Completion recorded',
  recordedHelp:
    'Manufacturing saved the measured input and good output. This record does not confirm that Inventory posted the material consumption or the finished goods, or that it reserved those goods for the order.',
  actuals: 'Accepted actuals',
  invalid: 'Enter each measured whole-piece quantity explicitly.',
  variance:
    'Manufacturing rejected a difference from the released instructions. No completion was recorded by this request.',
  blocked:
    'Inventory no longer verifies all the inputs needed for release. Refresh the run evidence.',
  conflict:
    'The owner rejected the command because the evidence or saved record changed. Refresh before continuing.',
  uncertain:
    'The owner did not confirm the command outcome. Refresh the exact record or retry only the same command.',
  dispatch: 'Ship-complete dispatch',
  dispatchRefresh: 'Reopen dispatch',
  dispatchPieces: 'Dispatch quantity (EA)',
  dispatchSubmit: 'Request dispatch',
  dispatchInvalid: 'Enter a whole-piece quantity from 1 to 1000.',
  dispatchAbsent: 'No saved dispatch was found for this line.',
  dispatchHoldMissing:
    'Inventory has not confirmed the full hold for this line.',
  dispatchTermsMissing: 'This confirmed line has no ship-complete terms.',
  dispatchPending: 'Dispatch requested — stock posting pending',
  dispatchShipped: 'Dispatched — Inventory stock posted',
  dispatchFullRequired:
    'Sales rejected the quantity. Ship-complete terms require all remaining pieces together.',
  dispatchHelp:
    'Dispatch requests all outstanding pieces together. Inventory must still verify the hold and post stock.',
  dispatchPosting: 'Inventory posting',
  openShipmentReview: 'Open saved shipment review',
  shipmentReviewIntro:
    'Review the exact saved Sales dispatch and its recorded stock posting.',
  shipmentReviewUnavailable:
    'Saved shipment review is unavailable in this runtime. It requires the opt-in execution profile.',
  shipmentSignIn:
    'Sign in through Local demo access to review this saved dispatch.',
  shipmentUnknown:
    'The exact saved dispatch was not found in this scope. Shipment is unknown.',
  shipmentReadFailed:
    'The saved dispatch could not be verified. Shipment is unknown.',
  shipmentRefresh: 'Refresh shipment evidence',
  shipmentDispatchId: 'Dispatch ID',
  shipmentRequested: 'Planned dispatch quantity and request time (UTC)',
  shipmentPosted: 'Shipped quantity recorded by Inventory',
  shipmentQuantityUnknown: 'Unknown — there is no verified stock posting yet.',
  shipmentEvidenceHelp:
    'EA means individual pieces. For example, a saved request for 10 EA is only a plan to ship those pieces. Sales reports them shipped when it records the matching Inventory posting. Its posting ID and UTC time identify the stock movement.',
  shipmentPartialHelp:
    'This ship-complete preview covers one whole order line. Partial shipments and backorders are outside this review. The Inventory posting covers the stock movement only. Carrier handoff, delivery to the customer and proof of delivery are outside this review.',
};

export type ExecutionMessage = keyof typeof en;

const de: Record<ExecutionMessage, string> = {
  details: 'Ausführungsdetails',
  heading: 'Fertigungsausführung',
  terms: 'Nur vollständig liefern',
  termsHelp:
    'Für zehn Atlas-Module können Sie die vollständige Lieferung als Bedingung im Entwurf speichern. Teillieferungen sind nicht zulässig.',
  savedTerms: 'Lieferbedingung: nur vollständig liefern',
  refresh: 'Fertigungsnachweise aktualisieren',
  busy: 'Einträge der zuständigen Dienste werden geprüft…',
  denied:
    'Der zuständige Dienst hat den Zugriff im aktuellen Bereich verweigert.',
  unavailable:
    'Die Nachweise konnten nicht bestätigt werden. Aktualisieren Sie sie, bevor Sie fortfahren.',
  readinessMissing:
    'Für diese Baugruppe und Position wurde keine fixierte Fertigungsposition gefunden.',
  readinessIneligible:
    'Dieser Fertigungslauf ist nicht mehr zulässig oder die Planstruktur wird von der Bestandsverwaltung nicht unterstützt.',
  readinessReady:
    'Zum Prüfzeitpunkt waren alle direkten Einsatzteile reserviert.',
  readinessBlocked:
    'Die Fertigung ist durch fehlende reservierte Einsatzteile blockiert.',
  observed: 'Geprüft (UTC)',
  frozenPlan: 'Fixierter Plan',
  output: 'Geplante Gutmenge',
  input: 'Direktes Einsatzteil',
  required: 'Benötigt',
  held: 'Für diesen Lauf reserviert',
  missing: 'Fehlend',
  release: 'Fertigungslauf freigeben',
  released: 'Fertigungslauf freigegeben',
  openSavedRun: 'Gespeicherten Fertigungslauf prüfen',
  runReviewIntro:
    'Prüfen Sie die gespeicherte Freigabe und etwaige akzeptierte Istmengen für genau diesen Fertigungslauf.',
  savedRunId: 'Fertigungslauf-ID',
  runReleasedAt: 'Freigegeben (UTC)',
  runRecordedAt: 'Erfasst (UTC)',
  runReviewUnavailable:
    'Die Prüfung gespeicherter Fertigungsläufe ist hier nicht verfügbar. Sie erfordert das separat aktivierte Fertigungsausführungsprofil.',
  runSignIn:
    'Melden Sie sich über den lokalen Demo-Zugang an, um diesen gespeicherten Fertigungslauf zu prüfen.',
  runUnknown:
    'Die genaue gespeicherte Freigabe wurde in diesem Bereich nicht gefunden. Der Nachweis zum Lauf ist unbekannt.',
  runActualsUnknown:
    'Keine akzeptierte Fertigmeldung gefunden. Die gefertigten Mengen sind unbekannt.',
  runQuantityHelp:
    'Die freigegebenen Anweisungen geben die zu verbrauchenden Einsatzteile und die geplante Gutmenge vor. Akzeptierte Istmengen sind gemessene ganze Stück (EA), die die Fertigung gespeichert hat. Zum Beispiel belegen 10 geplante Stück nicht, dass 10 gefertigt wurden. Diese Vorschau lehnt gemessene Mengen ab, die von der Freigabe abweichen.',
  runProvenanceHelp:
    'Die Fertigung liefert IDs und Zeitpunkte der Freigabe und Fertigmeldung. Die Freigabe nennt Kundenauftrag, Position, Baugruppenrevision und den fixierten Materialplan der Anweisungen. Sie gibt keine Auskunft über aktuelle Bestände oder Reservierungen.',
  releaseMissing: 'Keine gespeicherte Freigabe gefunden.',
  completionMissing: 'Keine akzeptierten Istmengen gefunden.',
  retry: 'Denselben Auftrag wiederholen',
  instructions: 'Freigegebene Anweisungen',
  actualOutput: 'Gemessene Gutmenge (EA)',
  actualInput: 'Gemessene Einsatzmenge (EA)',
  record: 'Fertigmeldung erfassen',
  recorded: 'Fertigmeldung erfasst',
  recordedHelp:
    'Die Fertigung hat die gemessene Einsatzmenge und Gutmenge gespeichert. Dieser Eintrag bestätigt weder die Buchung des Materialverbrauchs oder der Fertigware noch die Reservierung der Fertigware für den Auftrag.',
  actuals: 'Akzeptierte Istmengen',
  invalid:
    'Geben Sie jede gemessene Stückzahl ausdrücklich als ganze Zahl ein.',
  variance:
    'Die Fertigung hat eine Abweichung von der Freigabe abgelehnt. Diese Anfrage hat keine Fertigmeldung erfasst.',
  blocked:
    'Die Bestandsverwaltung bestätigt nicht mehr alle nötigen Einsatzteile. Aktualisieren Sie die Nachweise.',
  conflict:
    'Der zuständige Dienst hat den Auftrag abgelehnt, weil sich der Nachweis oder der gespeicherte Eintrag geändert hat. Aktualisieren Sie den Stand.',
  uncertain:
    'Der zuständige Dienst hat das Ergebnis nicht bestätigt. Öffnen Sie den genauen Eintrag erneut oder wiederholen Sie ausschließlich denselben Auftrag.',
  dispatch: 'Versand als Komplettlieferung',
  dispatchRefresh: 'Versand erneut öffnen',
  dispatchPieces: 'Versandmenge (EA)',
  dispatchSubmit: 'Versand anfordern',
  dispatchInvalid: 'Geben Sie eine ganze Stückzahl von 1 bis 1000 ein.',
  dispatchAbsent:
    'Für diese Position wurde kein gespeicherter Versand gefunden.',
  dispatchHoldMissing:
    'Die Bestandsverwaltung hat die vollständige Reservierung für diese Position noch nicht bestätigt.',
  dispatchTermsMissing:
    'Für diese bestätigte Position wurde keine Komplettlieferung vereinbart.',
  dispatchPending: 'Versand angefordert — Bestandsbuchung ausstehend',
  dispatchShipped: 'Versandt — Bestand wurde gebucht',
  dispatchFullRequired:
    'Der Vertrieb hat die Menge abgelehnt. Bei einer Komplettlieferung müssen alle verbleibenden Stücke zusammen versandt werden.',
  dispatchHelp:
    'Der Versand umfasst alle ausstehenden Stücke. Die Bestandsverwaltung prüft noch die Reservierung und bucht den Bestand.',
  dispatchPosting: 'Bestandsbuchung',
  openShipmentReview: 'Gespeicherten Versand prüfen',
  shipmentReviewIntro:
    'Prüfen Sie den gespeicherten Versandauftrag des Vertriebs und die dazu erfasste Bestandsbuchung.',
  shipmentReviewUnavailable:
    'Die Prüfung gespeicherter Versandaufträge ist hier nicht verfügbar. Sie erfordert das separat aktivierte Ausführungsprofil.',
  shipmentSignIn:
    'Melden Sie sich über den lokalen Demo-Zugang an, um diesen Versandauftrag zu prüfen.',
  shipmentUnknown:
    'Der genaue Versandauftrag wurde in diesem Bereich nicht gefunden. Der Versandstatus ist unbekannt.',
  shipmentReadFailed:
    'Der gespeicherte Versandauftrag konnte nicht bestätigt werden. Der Versandstatus ist unbekannt.',
  shipmentRefresh: 'Versandnachweise aktualisieren',
  shipmentDispatchId: 'Versandauftrags-ID',
  shipmentRequested:
    'Geplante Versandmenge und Zeitpunkt der Anforderung (UTC)',
  shipmentPosted: 'Von der Bestandsverwaltung gebuchte Versandmenge',
  shipmentQuantityUnknown:
    'Unbekannt — es liegt noch keine bestätigte Bestandsbuchung vor.',
  shipmentEvidenceHelp:
    'EA steht für einzelne Stück. Eine gespeicherte Anforderung über 10 EA plant beispielsweise nur den Versand dieser Stücke. Der Vertrieb meldet sie als versandt, sobald er die passende Bestandsbuchung erfasst hat. Buchungs-ID und UTC-Zeitpunkt bezeichnen die Bestandsbewegung.',
  shipmentPartialHelp:
    'Diese Vorschau zur Komplettlieferung umfasst eine ganze Auftragsposition. Teillieferungen und Lieferrückstände sind nicht abgedeckt. Die Bestandsbuchung betrifft nur die Bestandsbewegung. Übergabe an den Frachtführer, Zustellung beim Kunden und Zustellnachweis sind nicht Teil dieser Prüfung.',
};

export const executionMessages = { en, de };
