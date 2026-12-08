export const costForecastEn = {
  forecastAction: 'Compare cost forecasts (synthetic)',
  forecastTitle: 'What will the job cost at completion?',
  forecastIntro:
    'Read-only planning example with synthetic evidence. All amounts are in EUR.',
  forecastLoading: 'Loading the synthetic cost forecast…',
  forecastReady: 'Synthetic forecasts are ready to compare.',
  forecastMissing: 'Cost forecast unknown: the synthetic fixture is missing.',
  forecastMalformed: 'Cost forecast unknown: the synthetic fixture is invalid.',
  forecastDenied:
    'Access denied: this proof is restricted to the verified synthetic company and organization.',
  forecastUnavailable:
    'Cost forecast unknown: the synthetic fixture could not be loaded.',
  forecastRecognition:
    'Completion cost adds actuals, open commitments and the estimate for uncommitted work. When linked committed work is recognized, its cost moves from open commitments into actuals. It is counted once, so the completion cost stays the same.',
  forecastComparison:
    'At the same business cutoff, only the estimate for uncommitted work changes.',
  forecastRecognized: 'Build after recognition',
  forecastInitial: 'Build before recognition',
  forecastAlternate: 'Build with alternate estimate',
  forecastService: 'Service-only project',
  forecastNoInventory:
    'This project uses effort and expenses without inventory. A complete, empty commitment snapshot establishes zero open commitments.',
  forecastIncomplete: 'Build with incomplete evidence',
  forecastUnknown:
    'Completion cost and variance: unknown. The estimate for uncommitted work is missing.',
  forecastCompletion: 'Estimated completion cost',
  forecastVariance: 'Completion variance',
  forecastOver: 'over baseline',
  forecastUnder: 'under baseline',
  forecastOnBaseline: 'At baseline',
  forecastBaseline: 'Approved baseline',
  forecastActuals: 'Recognized actuals',
  forecastRemaining: 'Total remaining forecast',
  forecastCommitted: 'Open committed work',
  forecastOther: 'Other remaining work',
  forecastComparablePlan: 'Comparable plan to date',
  forecastAsOf: 'Business cutoff (UTC)',
  forecastKnownAt: 'Knowledge cutoff (UTC)',
  forecastSources: 'Source revisions',
  forecastThrough: 'Covers through',
  forecastRecorded: 'Recorded at',
  forecastProvenance: 'Fixture format v1 · Backend source revision',
};

export const costForecastDe: Record<keyof typeof costForecastEn, string> = {
  forecastAction: 'Kostenprognosen vergleichen (synthetisch)',
  forecastTitle: 'Was kostet der Auftrag bis zum Abschluss?',
  forecastIntro:
    'Schreibgeschütztes Planungsbeispiel mit synthetischen Belegen. Alle Beträge sind in EUR.',
  forecastLoading: 'Die synthetische Kostenprognose wird geladen…',
  forecastReady: 'Die synthetischen Prognosen stehen zum Vergleich bereit.',
  forecastMissing:
    'Kostenprognose unbekannt: Die synthetischen Testdaten fehlen.',
  forecastMalformed:
    'Kostenprognose unbekannt: Die synthetischen Testdaten sind ungültig.',
  forecastDenied:
    'Zugriff verweigert: Dieses Beispiel ist auf das verifizierte synthetische Unternehmen und dessen Organisation beschränkt.',
  forecastUnavailable:
    'Kostenprognose unbekannt: Die synthetischen Testdaten konnten nicht geladen werden.',
  forecastRecognition:
    'Die Gesamtkosten umfassen Ist-Kosten, offene Bindungen und die Schätzung für nicht gebundene Leistungen. Sobald zugeordnete, bereits gebundene Leistungen als Ist-Kosten erfasst sind, sinkt die offene Bindung um denselben Betrag. Die Kosten zählen einmal, sodass die Gesamtkosten unverändert bleiben.',
  forecastComparison:
    'Zum selben fachlichen Stichtag ändert sich nur die Schätzung für noch nicht gebundene Leistungen.',
  forecastRecognized: 'Fertigung nach Ist-Erfassung',
  forecastInitial: 'Fertigung vor Ist-Erfassung',
  forecastAlternate: 'Fertigung mit alternativer Schätzung',
  forecastService: 'Reines Dienstleistungsprojekt',
  forecastNoInventory:
    'Dieses Projekt erfasst Aufwand und Ausgaben ohne Lagerbestand. Ein vollständiger, leerer Nachweis bestätigt, dass keine offenen Bindungen bestehen.',
  forecastIncomplete: 'Fertigung mit unvollständigen Belegen',
  forecastUnknown:
    'Gesamtkosten und Abweichung: unbekannt. Die Schätzung für noch nicht gebundene Leistungen fehlt.',
  forecastCompletion: 'Geschätzte Gesamtkosten',
  forecastVariance: 'Abschlussabweichung',
  forecastOver: 'über dem Kostenplan',
  forecastUnder: 'unter dem Kostenplan',
  forecastOnBaseline: 'Im Kostenplan',
  forecastBaseline: 'Genehmigter Kostenplan',
  forecastActuals: 'Erfasste Ist-Kosten',
  forecastRemaining: 'Prognostizierte Restkosten',
  forecastCommitted: 'Offene gebundene Leistungen',
  forecastOther: 'Sonstige verbleibende Leistungen',
  forecastComparablePlan: 'Vergleichbarer Plan bis zum Stichtag',
  forecastAsOf: 'Fachlicher Stichtag (UTC)',
  forecastKnownAt: 'Wissensstand zum Stichtag (UTC)',
  forecastSources: 'Quellrevisionen',
  forecastThrough: 'Deckt ab bis',
  forecastRecorded: 'Erfasst am',
  forecastProvenance: 'Testdatenformat v1 · Backend-Quellrevision',
};
