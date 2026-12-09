export const articleUnitRolesEn = {
  unitRoles: 'Article units',
  unitRoleRevision: 'Unit configuration revision',
  unitRolesHelp:
    'Set the unit used to track stock and the smallest allowed stock step. Purchasing and sales use that unit and step unless you set an override. A service-only Article can stay unconfigured; this setting does not create a warehouse or change existing Article fields, pack rules or quotes.',
  unitRolesExamples:
    'Examples, if allowed for this Article: 1 EA (piece), 0.001 KG (kilogram) or 0.01 H (hour). With a fixed pack of 12 EA per CASE, 2 CASE correspond to 24 EA. Master Data checks exact multiples and does not round.',
  unitRolesLoading: 'Reading the Article unit configuration…',
  unitRolesMissing: 'No unit configuration is recorded for this Article.',
  unitRolesDenied:
    'You do not have access to this Article’s unit configuration in the selected organization.',
  unitRolesUnavailable:
    'Master Data could not verify the Article unit configuration.',
  unitRolesEdit: 'Edit Article units',
  unitRolesSave: 'Save unit configuration',
  unitRolesReload: 'Read current unit configuration',
  unitRolesSaving: 'Saving the unit configuration…',
  unitRolesSaved: 'Master Data saved the new unit configuration revision.',
  unitRolesConflict:
    'The unit configuration revision changed. Read the current configuration before editing again.',
  unitRolesUncertain:
    'The save could not be verified. Read the current configuration to compare it with the submitted change.',
  unitRolesReadbackMatches:
    'The current revision and settings match the submitted change.',
  unitRolesReadbackDiffers:
    'The current revision or settings differ from the submitted change. Review the current configuration before making another change.',
  unitRolesReadbackMissing:
    'No unit configuration is currently recorded. The earlier save remains unconfirmed.',
  unitRolesWriteDenied:
    'Master Data denied this change. Read the current configuration to check access before editing again.',
  unitRolesRejected:
    'Master Data rejected these settings. Check the scoped units, the pack revision and whether each trade step converts to an exact multiple of the stock step.',
  unitRolesInvalid:
    'Choose verified units and enter positive decimal values for the active roles.',
  articleStockUnit: 'Stock unit',
  stockIncrement: 'Stock increment',
  purchaseUnit: 'Purchasing unit',
  salesUnit: 'Sales unit',
  purchaseMode: 'Purchasing default',
  useStockUnit: 'Use stock unit and increment',
  useSalesOverride: 'Choose a different sales unit',
  usePinnedPack: 'Keep the recorded pack revision',
  useCurrentPack: 'Pin the current pack revision',
  tradeIncrement: 'Quantity increment',
  salesFactor: 'Stock quantity per one sales unit',
  inheritedUnit: 'Uses stock unit and increment',
  pinnedPack: 'Pinned purchase pack revision',
  packLoading: 'Looking up the current purchase pack rule…',
  packRuleHelp:
    'A purchase override uses a fixed pack rule for this Article and pins its exact revision. Master Data exposes the current rule only; choosing another historical revision requires an authorized historical lookup that the owner does not provide.',
  packRuleMissing:
    'To add a purchase override, Master Data must first record a purchase pack rule for this Article.',
  packRuleDenied:
    'Selecting the current pack revision requires the scoped master-data.article-pack-rule.read grant.',
  packRuleUnavailable:
    'Master Data could not verify the current pack revision. Read it again before selecting a new purchase override.',
  packRuleRead: 'Read current pack rule',
  unitLookupLabel: 'Unit record ID',
  unitLookupHelp:
    'Enter the ID (UUID) of a registered unit in this organization, then choose its code for stock or sales. Master Data exposes an exact unit read by ID, without a list or code search.',
  unitLookupAction: 'Find registered unit',
  unitLookupPending: 'Looking up the registered unit…',
  unitLookupVerified: 'Unit verified and available to select:',
  unitLookupInvalid: 'Enter the UUID of a registered unit.',
  unitLookupMissing: 'No unit with that ID was found in the selected scope.',
  unitLookupDenied:
    'Finding additional units requires the scoped master-data.unit.read grant.',
  unitLookupUnavailable: 'Master Data could not verify that unit.',
  unitChoose: 'Choose a verified unit',
  unitDecimalHelp:
    'Use a positive decimal with up to 18 whole digits and six fractional digits. Use a point or comma as the decimal separator, without digit grouping.',
};

export const articleUnitRolesDe: typeof articleUnitRolesEn = {
  unitRoles: 'Artikeleinheiten',
  unitRoleRevision: 'Revision der Einheitenkonfiguration',
  unitRolesHelp:
    'Lege die Einheit für die Bestandsführung und den kleinsten zulässigen Bestandsschritt fest. Einkauf und Verkauf verwenden diese Einheit und Schrittweite, sofern du keine abweichende Einheit festlegst. Ein reiner Dienstleistungsartikel kann ohne Konfiguration bleiben. Die Einstellung legt kein Lager an und ändert weder bestehende Artikelfelder noch Packregeln oder Angebote.',
  unitRolesExamples:
    'Beispiele, sofern für den Artikel zulässig: 1 EA (Stück), 0,001 KG (Kilogramm) oder 0,01 H (Stunde). Bei einer festen Packgröße von 12 EA pro CASE entsprechen 2 CASE genau 24 EA. Die Stammdaten prüfen exakte Vielfache und runden nicht.',
  unitRolesLoading: 'Einheitenkonfiguration des Artikels wird gelesen …',
  unitRolesMissing:
    'Für diesen Artikel ist keine Einheitenkonfiguration hinterlegt.',
  unitRolesDenied:
    'Du hast in der gewählten Organisation keinen Zugriff auf die Einheitenkonfiguration dieses Artikels.',
  unitRolesUnavailable:
    'Die Stammdaten konnten die Einheitenkonfiguration nicht bestätigen.',
  unitRolesEdit: 'Artikeleinheiten bearbeiten',
  unitRolesSave: 'Einheitenkonfiguration speichern',
  unitRolesReload: 'Aktuelle Einheitenkonfiguration lesen',
  unitRolesSaving: 'Einheitenkonfiguration wird gespeichert …',
  unitRolesSaved:
    'Die Stammdaten haben die neue Revision der Einheitenkonfiguration gespeichert.',
  unitRolesConflict:
    'Die Revision der Einheitenkonfiguration hat sich geändert. Lies die aktuelle Konfiguration vor der nächsten Bearbeitung.',
  unitRolesUncertain:
    'Das Speichern konnte nicht bestätigt werden. Lies die aktuelle Konfiguration, um sie mit der gesendeten Änderung zu vergleichen.',
  unitRolesReadbackMatches:
    'Die aktuelle Revision und die Einstellungen entsprechen der gesendeten Änderung.',
  unitRolesReadbackDiffers:
    'Die aktuelle Revision oder die Einstellungen weichen von der gesendeten Änderung ab. Prüfe die aktuelle Konfiguration vor einer weiteren Änderung.',
  unitRolesReadbackMissing:
    'Derzeit ist keine Einheitenkonfiguration hinterlegt. Das frühere Speichern bleibt unbestätigt.',
  unitRolesWriteDenied:
    'Die Stammdaten haben diese Änderung abgelehnt. Lies die aktuelle Konfiguration, um den Zugriff vor der nächsten Bearbeitung zu prüfen.',
  unitRolesRejected:
    'Die Stammdaten haben diese Einstellungen abgelehnt. Prüfe die Einheiten der Organisation, die Packregelrevision und ob jeder Einkauf- oder Verkaufsschritt einem exakten Vielfachen des Bestandsschritts entspricht.',
  unitRolesInvalid:
    'Wähle verifizierte Einheiten und gib für die aktiven Rollen positive Dezimalwerte ein.',
  articleStockUnit: 'Bestandseinheit',
  stockIncrement: 'Bestandsschritt',
  purchaseUnit: 'Einkaufseinheit',
  salesUnit: 'Verkaufseinheit',
  purchaseMode: 'Standardeinheit für den Einkauf',
  useStockUnit: 'Bestandseinheit und Bestandsschritt übernehmen',
  useSalesOverride: 'Abweichende Verkaufseinheit wählen',
  usePinnedPack: 'Hinterlegte Packregelrevision beibehalten',
  useCurrentPack: 'Aktuelle Packregelrevision festschreiben',
  tradeIncrement: 'Mengenschritt',
  salesFactor: 'Bestandsmenge pro Verkaufseinheit',
  inheritedUnit: 'Übernimmt Bestandseinheit und Bestandsschritt',
  pinnedPack: 'Festgeschriebene Einkaufs-Packregelrevision',
  packLoading: 'Aktuelle Einkaufs-Packregel wird gesucht …',
  packRuleHelp:
    'Eine abweichende Einkaufseinheit verwendet eine feste Packregel dieses Artikels und schreibt deren genaue Revision fest. Die Stammdaten stellen nur die aktuelle Regel bereit. Für die Auswahl einer anderen historischen Revision fehlt ein autorisierter historischer Abruf.',
  packRuleMissing:
    'Für eine abweichende Einkaufseinheit muss zuerst eine Einkaufs-Packregel für diesen Artikel in den Stammdaten hinterlegt werden.',
  packRuleDenied:
    'Die Auswahl der aktuellen Packregelrevision erfordert master-data.article-pack-rule.read in der gewählten Organisation.',
  packRuleUnavailable:
    'Die Stammdaten konnten die aktuelle Packregelrevision nicht bestätigen. Lies sie erneut vor der Auswahl einer neuen Einkaufseinheit.',
  packRuleRead: 'Aktuelle Packregel lesen',
  unitLookupLabel: 'Datensatz-ID der Einheit',
  unitLookupHelp:
    'Gib die ID (UUID) einer registrierten Einheit in dieser Organisation ein und wähle anschließend ihren Code für Bestand oder Verkauf. Die Stammdaten bieten einen Einzelabruf per ID, aber keine Liste oder Codesuche.',
  unitLookupAction: 'Registrierte Einheit suchen',
  unitLookupPending: 'Registrierte Einheit wird gesucht …',
  unitLookupVerified: 'Verifizierte Einheit steht zur Auswahl:',
  unitLookupInvalid: 'Gib die UUID einer registrierten Einheit ein.',
  unitLookupMissing:
    'In der gewählten Organisation wurde keine Einheit mit dieser ID gefunden.',
  unitLookupDenied:
    'Für die Suche weiterer Einheiten ist master-data.unit.read in der gewählten Organisation erforderlich.',
  unitLookupUnavailable:
    'Die Stammdaten konnten diese Einheit nicht bestätigen.',
  unitChoose: 'Verifizierte Einheit wählen',
  unitDecimalHelp:
    'Gib eine positive Dezimalzahl mit bis zu 18 Vorkomma- und sechs Nachkommastellen ein. Verwende Punkt oder Komma als Dezimaltrennzeichen, ohne Tausendertrennzeichen.',
};
