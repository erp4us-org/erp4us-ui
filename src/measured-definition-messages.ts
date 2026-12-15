// Measured material definitions (manufacturing v2, erp4us#605/#607).
export const measuredEn = {
  measured: 'Measured material definitions',
  measuredIntro:
    'Read a released KG definition by its good output and revision, and preview the gross input for a target quantity. Nothing is planned, reserved or posted.',
  measuredSku: 'Good output SKU',
  measuredRevision: 'Definition revision',
  measuredRead: 'Read definition',
  measuredLoading: 'Reading the definition…',
  measuredInvalid:
    'Enter an uppercase SKU and a revision of letters, digits, dot, underscore or hyphen.',
  measuredMissing: 'No released definition with this SKU and revision.',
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
};

export const measuredDe: Record<keyof typeof measuredEn, string> = {
  measured: 'Gemessene Materialdefinitionen',
  measuredIntro:
    'Lesen Sie eine freigegebene KG-Definition über Gutteil und Revision und berechnen Sie den Bruttoeinsatz für eine Zielmenge. Es wird nichts geplant, reserviert oder gebucht.',
  measuredSku: 'SKU des Gutteils',
  measuredRevision: 'Revision der Definition',
  measuredRead: 'Definition lesen',
  measuredLoading: 'Definition wird gelesen…',
  measuredInvalid:
    'Geben Sie eine SKU in Großbuchstaben und eine Revision aus Buchstaben, Ziffern, Punkt, Unterstrich oder Bindestrich ein.',
  measuredMissing: 'Keine freigegebene Definition mit dieser SKU und Revision.',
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
};
