export const classificationHelpEn = {
  classificationGuide: 'Article classification guide',
  classificationBrowseHelp:
    'To see how a type of article is described, look up its class. To see which values one attribute accepts, look up its reusable definition. Search for an exact name, label or synonym, such as Drive motor or Nominal mass, and open the matching record to inspect it.',
  classificationAuthorHelp:
    'Create a reusable definition when you need a new attribute. Choose its value type and allowed values, then review and apply the definition. Once saved, that definition cannot be edited; create a new definition to change it.',
  classificationComposeHelp:
    'To compose a class, select existing definitions, mark the required ones and give the class a name. Review shows your proposal. Publish saves a new class revision. When composing the next revision, enter its translated labels and synonyms again if you want them.',
  classificationFilterHelp:
    'To find articles, open a published class revision and use Find articles by classification. Leave the filter empty to find current assignments to that revision, or enter up to four exact values. An article must match every filter. Searching does not change any records.',
  classificationAssignmentHelp:
    'Open the article by article no. or name to see its saved classification. To edit, choose a published class revision and enter the article’s specification. Review shows the full set of values. Apply saves it as a new assignment revision. When correcting an assignment, keep the same class and use the same or a newer published revision.',
  classificationAttributeTerm: 'Reusable attribute definition',
  classificationAttributeMeaning:
    'A reusable attribute definition names one property and describes what values it accepts. It contains no values for individual articles.',
  classificationAttributeExample:
    'Example: define Nominal mass as an exact decimal in KG and reuse it in more than one class.',
  classificationClassTerm: 'Article class',
  classificationClassMeaning:
    'An article class is a template for describing similar articles. It combines reusable attribute definitions and says which values must be supplied.',
  classificationClassExample:
    'Example: a Drive motor class can require the number of pole pairs and make nominal mass optional.',
  classificationAssignmentTerm: 'Article assignment',
  classificationAssignmentMeaning:
    'An assignment links one article to an exact class revision and records that article’s specified (nominal) values.',
  classificationAssignmentExample:
    'Example: assign MOTOR-42 to Drive motor, revision 1, and record 2 pole pairs. Publishing revision 2 does not move that article to it.',
  classificationRequiredOptional: 'Required and optional values',
  classificationRequirementMeaning:
    'Supply a value for every required attribute. Leave an optional value blank or select Unknown if you do not know it. Zero and No (false) are actual values; an unknown value matches neither in an exact search.',
  classificationRequirementExample:
    'Example: No for Galvanized records that the article is not galvanized. Unknown means it has not been specified.',
  classificationMultiSelectMeaning:
    'A multi-select definition lists stable choice IDs and limits how many can be recorded. Its translated label names the attribute; the IDs stay the same. A recorded empty selection means Known none and satisfies a required slot. An optional slot can be left Unknown.',
  classificationMultiSelectExample:
    'Example: search for oiled to find articles whose surface treatments include that exact ID, even if they also record sanded. Use this as the only filter. Unknown and Known none do not match.',
  classificationHistoryTerm: 'Class and assignment revisions',
  classificationHistoryMeaning:
    'A class revision preserves a published template. An assignment revision preserves the full saved specification and the class revision it used. Later revisions leave those earlier records intact.',
  classificationHistoryExample:
    'Example: open an exact assignment revision to see the values and the class as they were when that assignment was saved.',
  classificationBoundsTerm: 'Exact numbers, units and bounds',
  classificationBoundsMeaning:
    'A whole number has no decimal places. For an exact decimal, enter only a nonnegative number in the definition’s registered unit: use a decimal point or comma, with no thousands separators. Values are used without rounding or unit conversion. When defining numeric bounds, enter both endpoints or leave both blank for no range. Both endpoints count as allowed values.',
  classificationBoundsExample:
    'Example: for 0–10 KG, enter 0, 2.5 (or 2,5) or 10 in KG. Zero is a value and can also be a bound. Do not enter 2500 for 2.5 KG.',
};

export const classificationHelpDe: typeof classificationHelpEn = {
  classificationGuide: 'Hilfe zur Artikelklassifikation',
  classificationBrowseHelp:
    'In der Artikelklasse sehen Sie, wie eine Art von Artikeln beschrieben wird. In der wiederverwendbaren Attributdefinition sehen Sie, welche Werte ein Merkmal erlaubt. Suchen Sie nach einem exakten Namen, einer Bezeichnung oder einem Synonym, etwa Antriebsmotor oder Nennmasse, und öffnen Sie den passenden Eintrag.',
  classificationAuthorHelp:
    'Legen Sie für ein neues Merkmal eine wiederverwendbare Definition an. Wählen Sie den Werttyp und die erlaubten Werte, prüfen Sie die Definition und übernehmen Sie sie. Eine gespeicherte Definition lässt sich nicht bearbeiten. Legen Sie für Änderungen eine neue Definition an.',
  classificationComposeHelp:
    'Wählen Sie für eine Klasse vorhandene Definitionen aus, markieren Sie die Pflichtangaben und geben Sie der Klasse einen Namen. Die Prüfung zeigt Ihren Entwurf. Die Veröffentlichung speichert eine neue Klassenrevision. Geben Sie gewünschte Übersetzungen und Synonyme für die nächste Revision erneut ein.',
  classificationFilterHelp:
    'Öffnen Sie eine veröffentlichte Klassenrevision und wählen Sie Artikel nach Klassifikation finden. Lassen Sie den Filter leer, um aktuelle Zuordnungen zu dieser Revision zu finden. Alternativ geben Sie bis zu vier exakte Werte ein. Ein Artikel muss alle Filter erfüllen. Die Suche ändert keine Datensätze.',
  classificationAssignmentHelp:
    'Öffnen Sie den Artikel über die Artikelnummer oder den Namen, um seine gespeicherte Klassifikation zu sehen. Wählen Sie zum Bearbeiten eine veröffentlichte Klassenrevision und geben Sie die Nennwerte des Artikels ein. Die Prüfung zeigt alle Werte. Beim Übernehmen werden sie als neue Zuordnungsrevision gespeichert. Verwenden Sie bei einer Korrektur dieselbe Klasse in derselben oder einer neueren veröffentlichten Revision.',
  classificationAttributeTerm: 'Wiederverwendbare Attributdefinition',
  classificationAttributeMeaning:
    'Eine wiederverwendbare Attributdefinition benennt ein Merkmal und legt seine erlaubten Werte fest. Sie enthält keine Werte für einzelne Artikel.',
  classificationAttributeExample:
    'Beispiel: Nennmasse als exakte Dezimalzahl in KG definieren und in mehreren Klassen wiederverwenden.',
  classificationClassTerm: 'Artikelklasse',
  classificationClassMeaning:
    'Eine Artikelklasse ist eine Vorlage zur Beschreibung ähnlicher Artikel. Sie kombiniert wiederverwendbare Attributdefinitionen und legt fest, welche Werte Pflicht sind.',
  classificationClassExample:
    'Beispiel: In der Klasse Antriebsmotor kann die Polpaarzahl Pflicht und die Nennmasse optional sein.',
  classificationAssignmentTerm: 'Artikelzuordnung',
  classificationAssignmentMeaning:
    'Eine Zuordnung verbindet einen Artikel mit einer bestimmten Klassenrevision und hält die Nennwerte dieses Artikels fest.',
  classificationAssignmentExample:
    'Beispiel: MOTOR-42 der Klasse Antriebsmotor, Revision 1, zuordnen und 2 Polpaare angeben. Die Veröffentlichung von Revision 2 ändert die Zuordnung dieses Artikels nicht.',
  classificationRequiredOptional: 'Pflichtangaben und optionale Werte',
  classificationRequirementMeaning:
    'Geben Sie für jedes Pflichtmerkmal einen Wert ein. Lassen Sie einen optionalen Wert leer oder wählen Sie Unbekannt, wenn er nicht bekannt ist. Null und Nein (falsch) sind konkrete Werte; ein unbekannter Wert passt zu keinem der beiden exakten Filter.',
  classificationRequirementExample:
    'Beispiel: Nein bei Verzinkt hält fest, dass der Artikel nicht verzinkt ist. Unbekannt bedeutet, dass hierzu keine Angabe vorliegt.',
  classificationMultiSelectMeaning:
    'Eine Mehrfachauswahl definiert feste Auswahl-IDs und begrenzt, wie viele davon erfasst werden können. Die übersetzte Bezeichnung benennt das Attribut; die IDs bleiben gleich. Eine ausdrücklich leere Auswahl erfüllt ein Pflichtattribut. Bei optionalen Attributen darf der Wert unbekannt bleiben.',
  classificationMultiSelectExample:
    'Beispiel: Suchen Sie nach oiled, um Artikel zu finden, deren Oberflächenbehandlung genau diese ID enthält, auch wenn sanded ebenfalls erfasst wurde. Verwenden Sie dies als einzigen Filter. Unbekannt und nachweislich keine Auswahl ergeben keinen Treffer.',
  classificationHistoryTerm: 'Klassen- und Zuordnungsrevisionen',
  classificationHistoryMeaning:
    'Eine Klassenrevision bewahrt eine veröffentlichte Vorlage. Eine Zuordnungsrevision bewahrt alle gespeicherten Nennwerte und die verwendete Klassenrevision. Spätere Revisionen lassen diese früheren Datensätze unverändert.',
  classificationHistoryExample:
    'Beispiel: Öffnen Sie eine bestimmte Zuordnungsrevision, um deren Werte und die beim Speichern verwendete Klasse zu sehen.',
  classificationBoundsTerm: 'Exakte Zahlen, Einheiten und Grenzen',
  classificationBoundsMeaning:
    'Eine ganze Zahl hat keine Nachkommastellen. Geben Sie für eine exakte Dezimalzahl nur eine nichtnegative Zahl in der registrierten Einheit der Definition ein: mit Punkt oder Komma als Dezimaltrennzeichen und ohne Tausendertrennzeichen. Der Wert wird weder gerundet noch umgerechnet. Geben Sie für einen Zahlenbereich beide Grenzen ein oder lassen Sie beide leer. Die Grenzwerte selbst sind erlaubt.',
  classificationBoundsExample:
    'Beispiel: Bei 0–10 KG sind 0, 2,5 (oder 2.5) und 10 in KG erlaubt. Null ist ein Wert und kann auch eine Grenze sein. Geben Sie für 2,5 KG nicht 2500 ein.',
};
