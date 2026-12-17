// Configured diagnostic event logs v2 (erp4us#614, #619).
export const logsV2En = {
  logsV2: 'Service events',
  logsV2Intro:
    'Choose a service and read its latest events. Select a severity to filter the loaded page. The counters and bars refer to that page only. The history covers up to 24 hours of approved event codes. An empty page does not rule out earlier events.',
  logsV2Page: 'Events on this page',
  logsV2Service: 'Service',
  logsV2Choose: 'Choose a service',
  logsV2NoServices:
    'There are no services to choose from. Viewing the service list needs its own permission; ask an administrator for access.',
  logsV2Read: 'Read newest events',
  logsV2Refresh: 'Refresh',
  logsV2Earlier: 'Earlier events',
  logsV2Newer: 'Newer events',
  logsV2Loading: 'Reading service events…',
  logsV2Invalid: 'Choose a service.',
  logsV2Denied:
    'Your account may not read service events. Ask an administrator for access.',
  logsV2UnknownService:
    'This service is not in the configured service catalog.',
  logsV2CursorGone:
    'The earlier position is no longer available; the newest page is shown instead. Events in between may be missing.',
  logsV2Missing:
    'This installation does not provide structured service events.',
  logsV2Unverified: 'The event report could not be verified and is not shown.',
  logsV2Unavailable: 'The service events could not be read.',
  logsV2Expired:
    'The report expired; its events are no longer shown. Read them again.',
  logsV2StateAvailable: 'Events available.',
  logsV2StatePending: 'The observer has not reported this service yet.',
  logsV2StateAbsent: 'No running replica is observed for this service.',
  logsV2StateUnavailable: 'The observer could not read this service.',
  logsV2StateUnsupported: 'Events are not set up for this service.',
  logsV2StateStale: 'The observer data for this service is outdated.',
  logsV2Gap: 'Gap in the event history',
  logsV2GapObserverStarted: 'The observer started; earlier events are unknown.',
  logsV2GapReadFailed: 'A read of the source failed.',
  logsV2GapInventoryUnavailable: 'The replica inventory was unavailable.',
  logsV2GapSourceChanged: 'The event source changed.',
  logsV2GapPollGap: 'The observer missed a polling interval.',
  logsV2Boundary: 'This page starts at the oldest retained event.',
  logsV2StartedAt: 'Retained since',
  logsV2Through: 'Observed until',
  logsV2Empty: 'No event on this page.',
  logsV2Caption: 'Service events on this page',
  logsV2Time: 'Time',
  logsV2Replica: 'Replica',
  logsV2Severity: 'Severity',
  logsV2Code: 'Event code',
  logsV2Correlation: 'Correlation ID',
  logsV2Debug: 'Debug',
  logsV2Info: 'Info',
  logsV2Warning: 'Warning',
  logsV2Error: 'Error',
};

export const logsV2De: Record<keyof typeof logsV2En, string> = {
  logsV2: 'Dienstereignisse',
  logsV2Intro:
    'Wähle einen Dienst und lies die neuesten Ereignisse. Ein Klick auf einen Schweregrad filtert die geladene Seite. Zahlen und Balken beziehen sich nur auf diese Seite. Der Verlauf enthält freigegebene Ereigniscodes für bis zu 24 Stunden. Auch bei einer leeren Seite kann es frühere Ereignisse geben.',
  logsV2Page: 'Ereignisse auf dieser Seite',
  logsV2Service: 'Dienst',
  logsV2Choose: 'Dienst wählen',
  logsV2NoServices:
    'Es gibt keine Dienste zur Auswahl. Die Dienstliste braucht eine eigene Berechtigung; bitte eine Administratorin oder einen Administrator um Zugriff.',
  logsV2Read: 'Neueste Ereignisse lesen',
  logsV2Refresh: 'Aktualisieren',
  logsV2Earlier: 'Frühere Ereignisse',
  logsV2Newer: 'Neuere Ereignisse',
  logsV2Loading: 'Dienstereignisse werden gelesen…',
  logsV2Invalid: 'Wählen Sie einen Dienst.',
  logsV2Denied:
    'Ihr Konto darf keine Dienstereignisse lesen. Bitten Sie eine Administratorin oder einen Administrator um Zugriff.',
  logsV2UnknownService:
    'Dieser Dienst ist nicht im konfigurierten Dienstkatalog.',
  logsV2CursorGone:
    'Die frühere Position ist nicht mehr verfügbar; stattdessen wird die neueste Seite gezeigt. Dazwischen können Ereignisse fehlen.',
  logsV2Missing:
    'Diese Installation stellt keine strukturierten Dienstereignisse bereit.',
  logsV2Unverified:
    'Der Ereignisbericht konnte nicht geprüft werden und wird nicht angezeigt.',
  logsV2Unavailable: 'Die Dienstereignisse konnten nicht gelesen werden.',
  logsV2Expired:
    'Der Bericht ist abgelaufen; seine Ereignisse werden nicht mehr angezeigt. Lesen Sie sie erneut.',
  logsV2StateAvailable: 'Ereignisse verfügbar.',
  logsV2StatePending: 'Der Beobachter hat diesen Dienst noch nicht gemeldet.',
  logsV2StateAbsent:
    'Für diesen Dienst wird kein laufendes Replikat beobachtet.',
  logsV2StateUnavailable: 'Der Beobachter konnte diesen Dienst nicht lesen.',
  logsV2StateUnsupported:
    'Für diesen Dienst sind keine Ereignisse eingerichtet.',
  logsV2StateStale: 'Die Beobachtungsdaten dieses Dienstes sind veraltet.',
  logsV2Gap: 'Lücke im Ereignisverlauf',
  logsV2GapObserverStarted:
    'Der Beobachter wurde gestartet; frühere Ereignisse sind unbekannt.',
  logsV2GapReadFailed: 'Ein Lesen der Quelle ist fehlgeschlagen.',
  logsV2GapInventoryUnavailable: 'Der Replikatbestand war nicht verfügbar.',
  logsV2GapSourceChanged: 'Die Ereignisquelle hat sich geändert.',
  logsV2GapPollGap: 'Der Beobachter hat ein Abfrageintervall verpasst.',
  logsV2Boundary: 'Diese Seite beginnt beim ältesten aufbewahrten Ereignis.',
  logsV2StartedAt: 'Aufbewahrt seit',
  logsV2Through: 'Beobachtet bis',
  logsV2Empty: 'Kein Ereignis auf dieser Seite.',
  logsV2Caption: 'Dienstereignisse auf dieser Seite',
  logsV2Time: 'Zeit',
  logsV2Replica: 'Replikat',
  logsV2Severity: 'Schweregrad',
  logsV2Code: 'Ereigniscode',
  logsV2Correlation: 'Korrelations-ID',
  logsV2Debug: 'Debug',
  logsV2Info: 'Info',
  logsV2Warning: 'Warnung',
  logsV2Error: 'Fehler',
};
