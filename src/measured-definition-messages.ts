// Measured material definitions (manufacturing v2, erp4us#605/#607).
export const measuredEn = {
  measured: 'Measured material definitions',
  measuredIntro:
    'Read a released KG definition by its good output and revision, and preview the gross input for a target quantity. Nothing is planned, reserved or posted.',
  measuredSearchHint:
    'Search in the top bar for the good output and the revision, for example NM-GRANULATE R1.',
  measuredSearched: 'Search:',
  measuredLoading: 'Reading the definition…',
  measuredInvalid:
    'Search for the good output and its revision, for example NM-GRANULATE R1.',
  measuredMissing: 'No released definition with this article no. and revision.',
  measuredDenied: 'Manufacturing denied the measured definition.',
  measuredUnverified:
    'The response does not match the request and is not shown.',
  measuredUnavailable: 'Manufacturing could not be reached. Try again.',
  measuredMaterials: 'Materials and frozen stock increments',
  measuredRole: 'Role',
  measuredMaterial: 'Material',
  measuredIncrement: 'Stock increment',
  measuredUnversioned: 'unversioned',
  measuredInput: 'Input',
  measuredGoodOutput: 'Good output',
  measuredResidue: 'Stockable residue',
  measuredTarget: 'Target good output (kg)',
  measuredPreview: 'Preview gross input',
  measuredPreviewLoading: 'Calculating the gross input…',
  measuredTargetInvalid:
    'Enter a positive KG quantity with at most six decimal places.',
  measuredNoYield:
    'This definition has no planned yield, so no requirement can be calculated.',
  measuredRejected:
    'Manufacturing rejected the target: it must be a multiple of the good output increment and within range.',
  measuredResult: 'Gross direct input',
  measuredYield: 'Planned yield',
  measuredRoundedUp:
    'Rounded up to the next input increment; the exact quotient is smaller.',
  measuredExact: 'Exact multiple of the input increment.',
  measuredYieldSet: 'Set planned yield',
  measuredYieldLabel: 'Planned yield (good output per gross input, 0 to 1)',
  measuredYieldPermanent:
    'The planned yield is permanent for this definition revision. To change it later, release a new revision.',
  measuredYieldSaving: 'Saving the planned yield…',
  measuredYieldSaved: 'Planned yield saved. Preview the gross input again.',
  measuredYieldInvalid:
    'Enter a decimal greater than 0 and at most 1 with up to six decimal places, for example 0.7.',
  measuredYieldConflict:
    'A different planned yield is already set for this definition.',
  measuredYieldRejected:
    'Manufacturing rejected the yield: the definition needs exactly one direct input.',
  measuredYieldDenied:
    'Setting the planned yield requires the release permission.',
  measuredRun: 'Record measured run',
  measuredRunIntro:
    'Enter the weighed actuals of one finished run. Each quantity must be a multiple of the material’s stock increment. Manufacturing records the measurements; it does not post stock.',
  measuredRunWarehouse: 'Warehouse for the run',
  measuredRunQuantity: 'Measured quantity (kg)',
  measuredRunVariance: 'Unexplained variance',
  measuredRunVarianceHint: 'Total input minus good output and residues.',
  measuredRunRecord: 'Record measurements',
  measuredRunPermanent: 'Recorded measurements are permanent for this run ID.',
  measuredRunRecording: 'Recording the measurements…',
  measuredRunRecorded: 'Measurements recorded for run',
  measuredRunMissingValue:
    'Enter a positive measured quantity for every material.',
  measuredRunIncrement: 'Not a multiple of the stock increment',
  measuredRunNegative:
    'The outputs exceed the total input; check the measurements.',
  measuredRunNoWarehouse: 'Choose the warehouse for the run.',
  measuredRunConflict:
    'This run ID is already used with other measurements or by another person.',
  measuredRunRejected:
    'Manufacturing rejected the measurements: check increments, materials and variance.',
  measuredRunMissing: 'The definition is no longer released at this revision.',
  measuredRunDenied:
    'Recording measured runs requires the completion permission.',
  measuredRunUnknown:
    'The outcome is unknown. Retry the same measurements or read the run by its ID.',
  measuredRunReadId: 'Run ID',
  measuredRunIdInvalid: 'Enter the run ID as a UUID.',
  measuredRunRead: 'Read recorded run',
  measuredRunMaterials: 'Recorded measurements',
  measuredRunNew: 'Record another run',
  measuredPosting: 'Stock posting',
  measuredPostingRefresh: 'Read the posting again',
  measuredPostingNone: 'This run is not posted to stock yet.',
  measuredPostingLoading: 'Reading the stock posting…',
  measuredPostingDone: 'Posted to stock at',
  measuredPostingPost: 'Post to stock',
  measuredPostingMeaning:
    'Inventory debits the inputs from free stock and credits the good output and residues in the run’s warehouse, using only the recorded measurements. If free stock is insufficient, nothing is posted.',
  measuredPostingPosting: 'Posting to stock…',
  measuredPostingConflict:
    'Inventory rejected the posting: insufficient free stock, an inactive warehouse, incompatible stock, or another person posted this run.',
  measuredPostingDenied: 'Inventory denied the stock posting.',
  measuredPostingUnverified:
    'The posting does not match the recorded run and is not shown.',
  measuredPostingUnknown:
    'The posting outcome is unknown. Read it again before retrying.',
  measuredPostingMovements: 'Posted movements',
  measuredDirection: 'Direction',
  measuredDebit: 'Debit',
  measuredCredit: 'Credit',
  measuredBalances: 'Exact stock in the run warehouse',
  measuredOnHand: 'On hand',
  measuredAvailable: 'Available',
  measuredBalanceAbsent: 'No exact balance',
  measuredBalanceUnavailable: 'Not readable',
  measuredRelease: 'Release a new definition',
  measuredReleaseIntro:
    'Release this article no. and revision as a measured definition. List each direct input and the residues that may be stocked. The released definition cannot be changed; use a new revision for changes.',
  measuredReleaseInputs: 'Direct inputs',
  measuredReleaseInputSku: 'Input article no.',
  measuredReleaseInputRevision: 'Input revision (empty for unversioned)',
  measuredReleaseAddInput: 'Add input',
  measuredReleaseRemoveInput: 'Remove input',
  measuredReleaseResidues:
    'Stockable residue article nos. (comma-separated, optional)',
  measuredReleaseSubmit: 'Release definition',
  measuredReleasing: 'Releasing the definition…',
  measuredReleaseInvalid:
    'Enter uppercase article nos., valid revisions and each article no. only once, including the good output.',
  measuredReleaseConflict:
    'This revision is already released with different contents or by another person.',
  measuredReleaseRejected:
    'Manufacturing rejected the definition: check materials, input revisions and KG stock units.',
  measuredReleaseDenied:
    'Releasing requires the release permission and article reads in this organization.',
  measuredReleaseUnknown:
    'The outcome is unknown. Release again with the same contents or read the definition.',
};

export const measuredDe: Record<keyof typeof measuredEn, string> = {
  measured: 'Gemessene Materialdefinitionen',
  measuredIntro:
    'Lesen Sie eine freigegebene KG-Definition über Gutteil und Revision und berechnen Sie den Bruttoeinsatz für eine Zielmenge. Es wird nichts geplant, reserviert oder gebucht.',
  measuredSearchHint:
    'Suchen Sie oben nach Gutteil und Revision, zum Beispiel NM-GRANULATE R1.',
  measuredSearched: 'Suche:',
  measuredLoading: 'Definition wird gelesen…',
  measuredInvalid:
    'Suchen Sie nach Gutteil und Revision, zum Beispiel NM-GRANULATE R1.',
  measuredMissing:
    'Keine freigegebene Definition mit dieser Artikelnummer und Revision.',
  measuredDenied: 'Die Fertigung hat die gemessene Definition verweigert.',
  measuredUnverified:
    'Die Antwort passt nicht zur Anfrage und wird nicht angezeigt.',
  measuredUnavailable:
    'Die Fertigung ist nicht erreichbar. Versuchen Sie es erneut.',
  measuredMaterials: 'Materialien und eingefrorene Bestandsinkremente',
  measuredRole: 'Rolle',
  measuredMaterial: 'Material',
  measuredIncrement: 'Bestandsinkrement',
  measuredUnversioned: 'ohne Revision',
  measuredInput: 'Einsatz',
  measuredGoodOutput: 'Gutteil',
  measuredResidue: 'Lagerfähiger Rest',
  measuredTarget: 'Ziel-Gutmenge (kg)',
  measuredPreview: 'Bruttoeinsatz berechnen',
  measuredPreviewLoading: 'Bruttoeinsatz wird berechnet…',
  measuredTargetInvalid:
    'Geben Sie eine positive KG-Menge mit höchstens sechs Nachkommastellen ein.',
  measuredNoYield:
    'Für diese Definition ist keine geplante Ausbeute hinterlegt; es kann kein Bedarf berechnet werden.',
  measuredRejected:
    'Die Fertigung hat die Zielmenge abgelehnt: Sie muss ein Vielfaches des Gutteil-Inkrements und im zulässigen Bereich sein.',
  measuredResult: 'Direkter Bruttoeinsatz',
  measuredYield: 'Geplante Ausbeute',
  measuredRoundedUp:
    'Auf das nächste Einsatzinkrement aufgerundet; der exakte Quotient ist kleiner.',
  measuredExact: 'Genaues Vielfaches des Einsatzinkrements.',
  measuredYieldSet: 'Geplante Ausbeute festlegen',
  measuredYieldLabel: 'Geplante Ausbeute (Gutmenge je Bruttoeinsatz, 0 bis 1)',
  measuredYieldPermanent:
    'Die geplante Ausbeute ist für diese Definitionsrevision dauerhaft. Für eine Änderung geben Sie später eine neue Revision frei.',
  measuredYieldSaving: 'Geplante Ausbeute wird gespeichert…',
  measuredYieldSaved:
    'Geplante Ausbeute gespeichert. Berechnen Sie den Bruttoeinsatz erneut.',
  measuredYieldInvalid:
    'Geben Sie eine Dezimalzahl größer 0 und höchstens 1 mit bis zu sechs Nachkommastellen ein, zum Beispiel 0.7.',
  measuredYieldConflict:
    'Für diese Definition ist bereits eine andere geplante Ausbeute festgelegt.',
  measuredYieldRejected:
    'Die Fertigung hat die Ausbeute abgelehnt: Die Definition braucht genau einen direkten Einsatz.',
  measuredYieldDenied:
    'Zum Festlegen der geplanten Ausbeute ist die Freigabeberechtigung nötig.',
  measuredRun: 'Gemessenen Lauf erfassen',
  measuredRunIntro:
    'Erfassen Sie die gewogenen Istmengen eines abgeschlossenen Laufs. Jede Menge muss ein Vielfaches des Bestandsinkrements des Materials sein. Die Fertigung speichert die Messwerte; Bestand wird nicht gebucht.',
  measuredRunWarehouse: 'Lager des Laufs',
  measuredRunQuantity: 'Gemessene Menge (kg)',
  measuredRunVariance: 'Ungeklärte Abweichung',
  measuredRunVarianceHint: 'Gesamteinsatz abzüglich Gutmenge und Reste.',
  measuredRunRecord: 'Messwerte speichern',
  measuredRunPermanent:
    'Gespeicherte Messwerte sind für diese Lauf-ID dauerhaft.',
  measuredRunRecording: 'Messwerte werden gespeichert…',
  measuredRunRecorded: 'Messwerte gespeichert für Lauf',
  measuredRunMissingValue:
    'Geben Sie für jedes Material eine positive gemessene Menge ein.',
  measuredRunIncrement: 'Kein Vielfaches des Bestandsinkrements',
  measuredRunNegative:
    'Die Ausbringung übersteigt den Gesamteinsatz; prüfen Sie die Messwerte.',
  measuredRunNoWarehouse: 'Wählen Sie das Lager des Laufs.',
  measuredRunConflict:
    'Diese Lauf-ID ist bereits mit anderen Messwerten oder von einer anderen Person belegt.',
  measuredRunRejected:
    'Die Fertigung hat die Messwerte abgelehnt: Prüfen Sie Inkremente, Materialien und Abweichung.',
  measuredRunMissing:
    'Die Definition ist in dieser Revision nicht mehr freigegeben.',
  measuredRunDenied:
    'Zum Erfassen gemessener Läufe ist die Abschlussberechtigung nötig.',
  measuredRunUnknown:
    'Das Ergebnis ist unbekannt. Wiederholen Sie dieselben Messwerte oder lesen Sie den Lauf über seine ID.',
  measuredRunReadId: 'Lauf-ID',
  measuredRunIdInvalid: 'Geben Sie die Lauf-ID als UUID ein.',
  measuredRunRead: 'Gespeicherten Lauf lesen',
  measuredRunMaterials: 'Gespeicherte Messwerte',
  measuredRunNew: 'Weiteren Lauf erfassen',
  measuredPosting: 'Bestandsbuchung',
  measuredPostingRefresh: 'Buchung erneut lesen',
  measuredPostingNone: 'Dieser Lauf ist noch nicht in den Bestand gebucht.',
  measuredPostingLoading: 'Bestandsbuchung wird gelesen…',
  measuredPostingDone: 'In den Bestand gebucht am',
  measuredPostingPost: 'In den Bestand buchen',
  measuredPostingMeaning:
    'Das Lager bucht die Einsätze aus dem freien Bestand ab und Gutmenge sowie Reste im Lager des Laufs zu – ausschließlich mit den gespeicherten Messwerten. Reicht der freie Bestand nicht, wird nichts gebucht.',
  measuredPostingPosting: 'Wird in den Bestand gebucht…',
  measuredPostingConflict:
    'Das Lager hat die Buchung abgelehnt: zu wenig freier Bestand, ein inaktives Lager, unverträglicher Bestand oder eine andere Person hat den Lauf gebucht.',
  measuredPostingDenied: 'Das Lager hat die Bestandsbuchung verweigert.',
  measuredPostingUnverified:
    'Die Buchung passt nicht zum gespeicherten Lauf und wird nicht angezeigt.',
  measuredPostingUnknown:
    'Das Ergebnis der Buchung ist unbekannt. Lesen Sie sie erneut, bevor Sie es wiederholen.',
  measuredPostingMovements: 'Gebuchte Bewegungen',
  measuredDirection: 'Richtung',
  measuredDebit: 'Abgang',
  measuredCredit: 'Zugang',
  measuredBalances: 'Exakter Bestand im Lager des Laufs',
  measuredOnHand: 'Physisch',
  measuredAvailable: 'Verfügbar',
  measuredBalanceAbsent: 'Kein exakter Bestand',
  measuredBalanceUnavailable: 'Nicht lesbar',
  measuredRelease: 'Neue Definition freigeben',
  measuredReleaseIntro:
    'Geben Sie diese Artikelnummer und Revision als gemessene Definition frei. Erfassen Sie jeden direkten Einsatz und die lagerfähigen Reste. Die freigegebene Definition ist unveränderlich; für Änderungen nutzen Sie eine neue Revision.',
  measuredReleaseInputs: 'Direkte Einsätze',
  measuredReleaseInputSku: 'Artikelnummer des Einsatzes',
  measuredReleaseInputRevision:
    'Revision des Einsatzes (leer für ohne Revision)',
  measuredReleaseAddInput: 'Einsatz hinzufügen',
  measuredReleaseRemoveInput: 'Einsatz entfernen',
  measuredReleaseResidues:
    'Artikelnummern lagerfähiger Reste (durch Komma getrennt, optional)',
  measuredReleaseSubmit: 'Definition freigeben',
  measuredReleasing: 'Definition wird freigegeben…',
  measuredReleaseInvalid:
    'Geben Sie Artikelnummern in Großbuchstaben, gültige Revisionen und jede Artikelnummer nur einmal ein, auch die des Gutteils.',
  measuredReleaseConflict:
    'Diese Revision ist bereits mit anderem Inhalt oder von einer anderen Person freigegeben.',
  measuredReleaseRejected:
    'Die Fertigung hat die Definition abgelehnt: Prüfen Sie Materialien, Revisionen der Einsätze und KG-Bestandseinheiten.',
  measuredReleaseDenied:
    'Die Freigabe erfordert die Freigabeberechtigung und Artikel-Lesezugriff in dieser Organisation.',
  measuredReleaseUnknown:
    'Das Ergebnis ist unbekannt. Geben Sie mit demselben Inhalt erneut frei oder lesen Sie die Definition.',
};
