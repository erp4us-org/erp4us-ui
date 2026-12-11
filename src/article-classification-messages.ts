import type { Nominal } from './article-classification-api';

export function nominalLabel(
  nominal: Nominal,
  translate: (key: 'classificationTrue' | 'classificationFalse') => string,
): string {
  if (nominal.type === 'boolean')
    return translate(
      nominal.value ? 'classificationTrue' : 'classificationFalse',
    );
  if (nominal.type === 'decimal') return `${nominal.value} ${nominal.unit}`;
  return String(nominal.value);
}

export const classificationEn = {
  articleClasses: 'Article classes',
  browseArticleClasses: 'Browse Article classes',
  classificationIntro:
    'Choose a published class to review its exact revision and typed attribute slots.',
  classifiedChooseClass:
    'Choose a published class revision to find Articles currently assigned to it.',
  attributeDefinitions: 'Reusable attribute definitions',
  attributeDefinitionsIntro:
    'Find immutable definitions that published classes can reuse.',
  classificationDefinition: 'Immutable attribute definition',
  classificationDefinitionIntro:
    'Review the value type and allowed values for this definition.',
  classificationAttributeLoaded: 'Attribute definition loaded.',
  classificationRevision: 'Published class revision',
  classificationRevisionIntro:
    'Required and optional slots describe this revision’s nominal specification.',
  classificationClassId: 'Class ID',
  classificationAttributeId: 'Attribute ID',
  classificationName: 'Exact name',
  classificationTerm: 'Exact term',
  classificationTermHint:
    'Enter a label, synonym or canonical name in the current Workspace language. Case and spaces must match exactly.',
  classificationClassTermExample: 'Example term: Drive motor.',
  classificationAttributeTermExample: 'Example term: Thread size.',
  classificationSearch: 'Find exact matches',
  classificationTermApplied: 'Searched for:',
  classificationSearchPrompt:
    'Enter an exact term to find candidates in this scope.',
  classificationNoTerm: 'No candidates match this exact term in this scope.',
  classificationUnique:
    'One exact match. Open it to review the saved revision.',
  classificationAmbiguous:
    'The term is ambiguous. Two candidates are shown; more may match. Check their IDs and revisions before opening one.',
  classificationDiscoveryUnavailable:
    'Exact term search is unavailable from Master Data. You can browse canonical names separately.',
  classificationLocalizedUnavailable:
    'The localized read is unavailable for this record.',
  classificationBrowseCanonical: 'Browse canonical names',
  classificationBackToSearch: 'Return to exact term search',
  classificationCanonicalView: 'Canonical names from Master Data.',
  classificationReadCanonical: 'Read this record with canonical names',
  classificationReadLocalized: 'Read this record with localized labels',
  classificationFilter: 'Apply name filter',
  classificationFilterHint:
    'Use the full name, including case and spaces. Leave blank to browse all entries.',
  classificationFilterApplied: 'Filtered by exact name:',
  classificationInvalidName:
    'Enter 1–120 characters without control characters.',
  classificationEmpty: 'No entries match this page and filter.',
  classificationPageLoaded: 'Page loaded.',
  classificationRevisionLoaded: 'Class revision loaded.',
  classificationPartial: 'Some attribute definitions could not be resolved.',
  classificationRetry: 'Retry classification read',
  classificationUnavailable:
    'Classification data is unavailable from Master Data.',
  classificationUnsupported:
    'Master Data does not support the requested classification types.',
  classificationUnknown:
    'This class revision was not found in the linked scope.',
  classificationDenied: 'Classification access was denied.',
  classificationGrantRequired:
    'The selected scope does not grant classification read access.',
  classificationSignIn:
    'Sign in through Workspace access to browse classifications.',
  classificationInvalidLink:
    'This link does not identify an exact classification record in a verified scope.',
  classificationUnknownAttribute: 'Definition not found in this scope.',
  classificationUnavailableAttribute: 'Definition unavailable.',
  classificationRequired: 'Required',
  classificationOptional: 'Optional',
  classificationRequirement: 'Slot requirement',
  classificationType: 'Value type',
  classificationText: 'Text',
  classificationInteger: 'Integer',
  classificationDecimal: 'Exact decimal',
  classificationEnum: 'Enumeration',
  classificationBoolean: 'Boolean',
  classificationTrue: 'Yes',
  classificationFalse: 'No',
  classificationUnit: 'Unit',
  classificationChoices: 'Allowed values',
  findArticlesByClassification: 'Find Articles by classification',
  classifiedIntro:
    'Browse Articles currently assigned to this exact class revision, or require up to four exact values on different attributes. Unknown values never match an exact filter. Pages show independent reads.',
  classifiedFilter: 'Filter',
  classifiedAttribute: 'Attribute filter',
  classifiedNoFilter: 'All Articles in this revision',
  classifiedChooseAttribute: 'Choose an attribute',
  classifiedValue: 'Exact value',
  classifiedChooseValue: 'Choose a value',
  classifiedHint:
    'Use the exact case and spaces, for example M8 for a thread designation.',
  classifiedSearch: 'Find Articles',
  classifiedAdd: 'Add filter',
  classifiedRemove: 'Remove filter',
  classifiedReset: 'Reset filters',
  classifiedScope: 'Applied scope:',
  classifiedFilterApplied: 'Matching all of these exact filters:',
  classifiedDuplicate: 'Choose a different attribute for each filter.',
  classifiedInvalidValue:
    'Enter or choose a valid exact value for this attribute.',
  classifiedGrantRequired:
    'Finding Articles by classification also requires Article read access in this scope.',
  classifiedPageLoaded: 'Article catalog page loaded.',
  classifiedEmpty: 'No Articles match this page and filter.',
  classifiedDenied: 'Article catalog access was denied.',
  classifiedUnavailable: 'The Article catalog is unavailable from Master Data.',
  classifiedUnsupported:
    'Master Data does not support the requested Article catalog filters.',
  classifiedIncompatible:
    'Master Data rejected this attribute or value for the class revision. Choose another filter.',
  classifiedRetry: 'Retry Article catalog read',
  classifiedAssignmentRevision: 'Assignment revision',
  assignmentTitle: 'Nominal classification',
  assignmentGoal: 'Assign Article classification',
  assignmentFindArticle:
    'Find the existing Article by SKU or exact name in the Workspace search, then open its details to assign nominal values.',
  assignmentNone: 'No classification has been assigned to this Article.',
  assignmentRevisionMissing: 'This assignment revision was not found.',
  assignmentInvalidLink:
    'This link does not identify a scoped assignment revision.',
  assignmentLink: 'Open exact assignment revision',
  assignmentLatest: 'Back to current assignment',
  assignmentUnknownValue: 'Unknown',
  assignmentStart: 'Edit nominal assignment',
  assignmentChooseClass: 'Select a published class revision',
  assignmentUseClass: 'Use class revision',
  assignmentClassHint:
    'A correction keeps the same class and can use the current or a newer published class revision.',
  assignmentNoClasses: 'No eligible class revisions on this page.',
  assignmentInputHint:
    'Leave optional fields unset for unknown. Zero and No are known values.',
  assignmentDecimalHint:
    'Use up to 18 whole digits and 6 decimal places, without grouping.',
  assignmentInvalid: 'Enter a valid value for this attribute.',
  assignmentTooLarge: 'These values exceed the Master Data request size limit.',
  assignmentReview: 'Review assignment',
  assignmentReviewHint:
    'Applying saves the full set of nominal values as a new assignment revision.',
  assignmentApply: 'Apply assignment',
  assignmentBack: 'Back to editing',
  assignmentDiscard: 'Discard edit',
  assignmentSaved: 'Master Data saved the assignment.',
  assignmentMatching:
    'Master Data has the reviewed values at the exact revision.',
  assignmentDifferent:
    'The exact revision contains different values. Read the current assignment before making another change.',
  assignmentUnconfirmed:
    'The exact revision could not be verified. No repeat write was sent.',
  assignmentConflictUnconfirmed:
    'Master Data reported a conflict, but the exact revision could not be verified. No repeat write was sent.',
  assignmentCheck: 'Check exact revision again',
  assignmentReload: 'Read current assignment',
  assignmentRejected:
    'Master Data rejected this assignment. Review the class and values before applying again.',
  assignmentLimit: 'The current assignment is already at the maximum revision.',
};

export const classificationDe: typeof classificationEn = {
  articleClasses: 'Artikelklassen',
  browseArticleClasses: 'Artikelklassen durchsuchen',
  classificationIntro:
    'Wählen Sie eine veröffentlichte Klasse aus, um ihre genaue Revision und ihre typisierten Attribute anzuzeigen.',
  classifiedChooseClass:
    'Wählen Sie eine veröffentlichte Klassenrevision, um ihr aktuell zugeordnete Artikel zu finden.',
  attributeDefinitions: 'Wiederverwendbare Attributdefinitionen',
  attributeDefinitionsIntro:
    'Suchen Sie unveränderliche Definitionen, die veröffentlichte Klassen wiederverwenden können.',
  classificationDefinition: 'Unveränderliche Attributdefinition',
  classificationDefinitionIntro:
    'Prüfen Sie den Werttyp und die zulässigen Werte dieser Definition.',
  classificationAttributeLoaded: 'Attributdefinition geladen.',
  classificationRevision: 'Veröffentlichte Klassenrevision',
  classificationRevisionIntro:
    'Pflichtattribute und optionale Attribute beschreiben die Nennspezifikation dieser Revision.',
  classificationClassId: 'Klassen-ID',
  classificationAttributeId: 'Attribut-ID',
  classificationName: 'Exakter Name',
  classificationTerm: 'Exakter Begriff',
  classificationTermHint:
    'Geben Sie eine Bezeichnung, ein Synonym oder den kanonischen Namen ein. Die Sprache des Arbeitsbereichs bestimmt die Suche. Groß- und Kleinschreibung und Leerzeichen müssen exakt übereinstimmen.',
  classificationClassTermExample: 'Beispielbegriff: Elektromotor.',
  classificationAttributeTermExample: 'Beispielbegriff: Gewinde.',
  classificationSearch: 'Exakte Treffer finden',
  classificationTermApplied: 'Gesucht nach:',
  classificationSearchPrompt:
    'Geben Sie einen exakten Begriff ein, um Treffer in diesem Bereich zu finden.',
  classificationNoTerm:
    'Für diesen exakten Begriff gibt es in diesem Bereich keine Treffer.',
  classificationUnique:
    'Ein exakter Treffer. Öffnen Sie ihn, um die gespeicherte Revision zu prüfen.',
  classificationAmbiguous:
    'Der Begriff ist mehrdeutig. Zwei Treffer werden angezeigt; weitere sind möglich. Prüfen Sie IDs und Revisionen, bevor Sie einen Treffer öffnen.',
  classificationDiscoveryUnavailable:
    'Die exakte Begriffssuche ist bei den Stammdaten nicht verfügbar. Kanonische Namen können Sie separat durchsuchen.',
  classificationLocalizedUnavailable:
    'Für diesen Datensatz ist der lokalisierte Abruf nicht verfügbar.',
  classificationBrowseCanonical: 'Kanonische Namen durchsuchen',
  classificationBackToSearch: 'Zurück zur exakten Begriffssuche',
  classificationCanonicalView: 'Kanonische Namen aus den Stammdaten.',
  classificationReadCanonical: 'Diesen Datensatz mit kanonischen Namen abrufen',
  classificationReadLocalized:
    'Diesen Datensatz mit lokalisierten Bezeichnungen abrufen',
  classificationFilter: 'Namensfilter anwenden',
  classificationFilterHint:
    'Geben Sie den vollständigen Namen mit passender Groß- und Kleinschreibung und allen Leerzeichen ein. Ohne Eingabe werden alle Einträge angezeigt.',
  classificationFilterApplied: 'Nach exaktem Namen gefiltert:',
  classificationInvalidName: 'Geben Sie 1–120 Zeichen ohne Steuerzeichen ein.',
  classificationEmpty:
    'Für diese Seite und diesen Filter gibt es keine Einträge.',
  classificationPageLoaded: 'Seite geladen.',
  classificationRevisionLoaded: 'Klassenrevision geladen.',
  classificationPartial:
    'Einige Attributdefinitionen konnten nicht aufgelöst werden.',
  classificationRetry: 'Klassifikationsdaten erneut abrufen',
  classificationUnavailable:
    'Die Klassifikationsdaten sind bei den Stammdaten nicht verfügbar.',
  classificationUnsupported:
    'Die Stammdaten unterstützen die angeforderten Klassifikationstypen nicht.',
  classificationUnknown:
    'Diese Klassenrevision wurde im verlinkten Bereich nicht gefunden.',
  classificationDenied:
    'Der Zugriff auf Klassifikationsdaten wurde verweigert.',
  classificationGrantRequired:
    'Im gewählten Bereich fehlt die Leseberechtigung für Klassifikationsdaten.',
  classificationSignIn:
    'Melden Sie sich über den Arbeitsbereichszugang an, um Klassifikationen anzuzeigen.',
  classificationInvalidLink:
    'Dieser Link bezeichnet keinen exakten Klassifikationsdatensatz mit verifiziertem Bereich.',
  classificationUnknownAttribute:
    'Die Definition wurde in diesem Bereich nicht gefunden.',
  classificationUnavailableAttribute: 'Die Definition ist nicht verfügbar.',
  classificationRequired: 'Pflichtattribut',
  classificationOptional: 'Optional',
  classificationRequirement: 'Verbindlichkeit',
  classificationType: 'Werttyp',
  classificationText: 'Text',
  classificationInteger: 'Ganzzahl',
  classificationDecimal: 'Exakte Dezimalzahl',
  classificationEnum: 'Auswahlliste',
  classificationBoolean: 'Ja/Nein',
  classificationTrue: 'Ja',
  classificationFalse: 'Nein',
  classificationUnit: 'Einheit',
  classificationChoices: 'Zulässige Werte',
  findArticlesByClassification: 'Artikel nach Klassifikation finden',
  classifiedIntro:
    'Zeigen Sie Artikel an, die aktuell genau dieser Klassenrevision zugeordnet sind, oder filtern Sie nach bis zu vier exakten Werten für verschiedene Attribute. Unbekannte Werte erfüllen keinen exakten Filter. Jede Seite wird unabhängig abgerufen.',
  classifiedFilter: 'Filter',
  classifiedAttribute: 'Attributfilter',
  classifiedNoFilter: 'Alle Artikel dieser Revision',
  classifiedChooseAttribute: 'Attribut auswählen',
  classifiedValue: 'Exakter Wert',
  classifiedChooseValue: 'Wert auswählen',
  classifiedHint:
    'Beachten Sie Groß- und Kleinschreibung und Leerzeichen, zum Beispiel M8 für eine Gewindebezeichnung.',
  classifiedSearch: 'Artikel finden',
  classifiedAdd: 'Filter hinzufügen',
  classifiedRemove: 'Filter entfernen',
  classifiedReset: 'Filter zurücksetzen',
  classifiedScope: 'Angewendeter Bereich:',
  classifiedFilterApplied: 'Alle folgenden Filter müssen exakt übereinstimmen:',
  classifiedDuplicate: 'Wählen Sie für jeden Filter ein anderes Attribut.',
  classifiedInvalidValue:
    'Geben Sie einen gültigen exakten Wert für dieses Attribut ein oder wählen Sie ihn aus.',
  classifiedGrantRequired:
    'Für die Artikelsuche nach Klassifikation ist in diesem Bereich auch die Leseberechtigung für Artikel erforderlich.',
  classifiedPageLoaded: 'Artikelkatalogseite geladen.',
  classifiedEmpty:
    'Auf dieser Seite gibt es keine Artikel, die dem Filter entsprechen.',
  classifiedDenied: 'Der Zugriff auf den Artikelkatalog wurde verweigert.',
  classifiedUnavailable:
    'Der Artikelkatalog ist bei den Stammdaten nicht verfügbar.',
  classifiedUnsupported:
    'Die Stammdaten unterstützen die angeforderten Filter für den Artikelkatalog nicht.',
  classifiedIncompatible:
    'Die Stammdaten haben das Attribut oder den Wert für diese Klassenrevision abgelehnt. Wählen Sie einen anderen Filter.',
  classifiedRetry: 'Artikelkatalog erneut abrufen',
  classifiedAssignmentRevision: 'Zuordnungsrevision',
  assignmentTitle: 'Nennwerte der Klassifikation',
  assignmentGoal: 'Artikelklassifikation zuordnen',
  assignmentFindArticle:
    'Suchen Sie in der Arbeitsbereichssuche nach Artikelnummer oder genauem Namen. Öffnen Sie dann die Artikeldetails, um Nennwerte zuzuordnen.',
  assignmentNone: 'Diesem Artikel wurde keine Klassifikation zugeordnet.',
  assignmentRevisionMissing: 'Diese Zuordnungsrevision wurde nicht gefunden.',
  assignmentInvalidLink:
    'Dieser Link bezeichnet keine Zuordnungsrevision mit zugehörigem Bereich.',
  assignmentLink: 'Genaue Zuordnungsrevision öffnen',
  assignmentLatest: 'Zurück zur aktuellen Zuordnung',
  assignmentUnknownValue: 'Unbekannt',
  assignmentStart: 'Nennwerte bearbeiten',
  assignmentChooseClass: 'Veröffentlichte Klassenrevision auswählen',
  assignmentUseClass: 'Klassenrevision verwenden',
  assignmentClassHint:
    'Eine Korrektur behält dieselbe Klasse bei und kann die aktuelle oder eine neuere veröffentlichte Klassenrevision verwenden.',
  assignmentNoClasses:
    'Auf dieser Seite gibt es keine passenden Klassenrevisionen.',
  assignmentInputHint:
    'Lassen Sie optionale Felder bei unbekannten Werten unbelegt. Null und Nein sind bekannte Werte.',
  assignmentDecimalHint:
    'Verwenden Sie bis zu 18 Vorkomma- und 6 Nachkommastellen ohne Gruppierung.',
  assignmentInvalid: 'Geben Sie einen gültigen Wert für dieses Attribut ein.',
  assignmentTooLarge:
    'Diese Werte überschreiten die zulässige Anfragegröße der Stammdaten.',
  assignmentReview: 'Zuordnung prüfen',
  assignmentReviewHint:
    'Beim Übernehmen werden alle Nennwerte als neue Zuordnungsrevision gespeichert.',
  assignmentApply: 'Zuordnung übernehmen',
  assignmentBack: 'Zurück zur Bearbeitung',
  assignmentDiscard: 'Bearbeitung verwerfen',
  assignmentSaved: 'Die Stammdaten haben die Zuordnung gespeichert.',
  assignmentMatching:
    'Die Stammdaten enthalten die geprüften Werte in der genauen Revision.',
  assignmentDifferent:
    'Die genaue Revision enthält andere Werte. Rufen Sie die aktuelle Zuordnung vor einer weiteren Änderung ab.',
  assignmentUnconfirmed:
    'Die genaue Revision konnte nicht bestätigt werden. Es wurde kein weiterer Schreibvorgang gesendet.',
  assignmentConflictUnconfirmed:
    'Die Stammdaten haben einen Konflikt gemeldet, aber die genaue Revision konnte nicht bestätigt werden. Es wurde kein weiterer Schreibvorgang gesendet.',
  assignmentCheck: 'Genaue Revision erneut prüfen',
  assignmentReload: 'Aktuelle Zuordnung abrufen',
  assignmentRejected:
    'Die Stammdaten haben die Zuordnung abgelehnt. Prüfen Sie Klasse und Werte vor dem erneuten Übernehmen.',
  assignmentLimit:
    'Die aktuelle Zuordnung hat bereits die höchste Revisionsnummer.',
};
