export const administrationEn = {
  adminIntro:
    'Operate the platform from observations reported by the owning services. Areas without an owner interface say so and link the requirement.',
  adminAreas: 'Administration areas',
  adminOverview: 'Overview',
  adminUsers: 'Users & roles',
  adminOrganizations: 'Companies & organizations',
  adminServices: 'Services & containers',
  adminModels: 'AI & Models',
  adminMongo: 'MongoDB',
  adminMessaging: 'NATS & JetStream',
  adminInterfaces: 'Interfaces',
  adminLogs: 'Diagnostics & logs',
  adminMaintenance: 'Updates & maintenance',
  adminAvailable: 'Available to you',
  adminUnavailable: 'Unavailable',
  adminAccessRequired: 'Platform access required',
  adminNotProvided: 'Not provided',
  adminNotObserved: 'Not observed',
  adminSystemState: 'System state',
  adminSystemStateIntro:
    'Each summary comes from its owner. Unknown, stale, denied and unavailable observations stay distinct.',
  adminChecks: 'Application checks',
  adminRuntime: 'Container runtime',
  adminOpenServices: 'Open services & containers',
  adminOpenMessaging: 'Open NATS & JetStream',
  adminOpenLogs: 'Open diagnostics & logs',
  adminOpenModels: 'Open AI & Models',
  adminModelsManaged: 'Model administration available',
  adminModelsStatusOnly: 'Capability status on request',
  adminPendingAreas: 'Areas awaiting owner interfaces',
  adminPendingAreasIntro:
    'These areas explain what is missing and link the owner requirement. No values are estimated.',
  adminGapsTitle: 'Not yet available',
  adminGapsIntro:
    'The owning services do not provide these capabilities yet. This workspace shows no substitute values.',
  adminOwnerRequirement: 'Owner requirement',
  adminGapUserDirectory: 'User directory and role assignment',
  adminGapUserDirectoryDetail:
    'No owner interface lists, creates or deactivates users, assigns roles or revokes sessions. Accounts and grants are maintained in the identity provider and the operator identity policy.',
  adminGapImpersonation: 'Audited impersonation',
  adminGapImpersonationDetail:
    'Not available. It requires a separate privilege, a stated reason and an owner-side audit trail.',
  adminGapServiceAccounts: 'Service accounts and API access',
  adminGapServiceAccountsDetail:
    'No owner interface manages service accounts, API credentials, expiry or last use.',
  adminGapOrganizations: 'Company and organization management',
  adminGapOrganizationsDetail:
    'No owner interface lists, creates or renames companies and organizations or manages membership. This view shows only the scopes in your verified session.',
  adminGapRuntimeInventory: 'Full runtime inventory and resource metrics',
  adminGapRuntimeInventoryDetail:
    'The runtime observer covers Master Data, Manufacturing and Article Relay only. It reports no images, versions, uptime, CPU or memory.',
  adminGapModelTelemetry: 'Model telemetry and agent activity',
  adminGapModelTelemetryDetail:
    'No owner interface reports latency, error rates, token usage, agent activity or provider credentials. Spend is limited to the budget shown in AI & Models.',
  adminGapMongo: 'MongoDB health and collection explorer',
  adminGapMongoDetail:
    'No owner interface reports MongoDB server health, databases, collections, counts, sizes or indexes. The browser never connects to a database.',
  adminGapNats: 'NATS server, streams and subjects',
  adminGapNatsDetail:
    'No owner interface reports server health, connections, subjects, message rates, storage, quarantine or correlation history.',
  adminGapObserver: 'Registry observer registrations',
  adminGapObserverDetail:
    'The Registry observer API exists in the backend, but this workspace has no reviewed same-origin route or grant for it.',
  adminGapCatalog: 'Interface and connector catalog',
  adminGapCatalogDetail:
    'No owner interface lists installed APIs, connectors or integration endpoints.',
  adminGapLogHistory: 'Raw logs, longer history and traces',
  adminGapLogHistoryDetail:
    'Only reviewed diagnostic events from a bounded window are available. Raw log text, other services and correlation-ID traces are not.',
  adminGapUpdates: 'Updates and release status',
  adminGapUpdatesDetail:
    'No owner interface reports update candidates or progress. Updates run only through the host operator tooling.',
  adminGapBackup: 'Backup and restore',
  adminGapBackupDetail:
    'No owner interface creates, verifies or restores backups. Backups run only through the host operator tooling.',
  adminSignedInAccount: 'Signed-in account',
  adminAccountName: 'Name',
  adminAccountUnnamed: 'Signed-in user',
  adminAccountReference: 'Account reference',
  adminAccountScopes: 'Granted companies and organizations',
  adminPermissions: 'Administrative permissions',
  adminPermissionsIntro:
    'Permissions from your verified session. Each owner service checks them again on every request; this view grants nothing.',
  adminCapability: 'Capability',
  adminPermission: 'Permission',
  adminPermissionScope: 'Applies to',
  adminPermissionState: 'In your session',
  adminScopePlatform: 'Platform',
  adminScopeSelected: 'Selected company and organization',
  adminGranted: 'Granted',
  adminNotGranted: 'Not granted',
  adminCapabilityHealth: 'Read application checks',
  adminCapabilityRuntime: 'Read container runtime',
  adminCapabilityLogs: 'Read diagnostic logs',
  adminCapabilityRestart: 'Restart a service',
  adminCapabilityModels: 'Administer AI models',
  adminCapabilityModelPolicy: 'Change assistant routing',
  adminCapabilityOther: 'Other platform permission',
  adminVerifiedScopes: 'Verified companies and organizations',
  adminVerifiedScopesIntro:
    'Companies and organizations granted to your account in the verified session. Names are display labels from the operator configuration.',
  adminScopePermissions: 'Permissions',
  adminScopeState: 'Status',
  adminPermissionCount: 'permissions',
  adminScopeCurrent: 'Selected',
  adminScopeIds: 'Technical scope IDs',
  adminNoScopes:
    'Your account has no company or organization grants. Platform permissions apply without a company scope.',
  adminModelAdministration: 'Model administration',
  adminOpenModelWorkspace: 'Manage routing, status and budget',
  adminModelAdministrationDenied:
    'Routing, model status and budget require the registry.workspace-model.admin permission in the selected company and organization.',
  adminDatabaseEvidence: 'Database evidence',
  adminDatabaseEvidenceIntro:
    'There is no MongoDB status interface. Master Data reports ready only while its database is reachable. That is the only database evidence available here.',
  adminMasterDataDatabase: 'Master Data database',
  adminDatabaseReachable: 'Reachable (Master Data ready)',
  adminDatabaseUnready: 'Master Data unready',
  adminOtherDatabases: 'Other service databases',
  adminMessagingIntro:
    'Counters reported by Diagnostics for the business event stream and its consumers. Payloads and subjects are not exposed.',
  adminStream: 'Stream',
  adminStreamName: 'Name',
  adminStreamState: 'Observation',
  adminConsumers: 'Consumers',
  adminConsumer: 'Consumer',
  adminArticleReceipts: 'Article receipts',
  adminVersions: 'Versions',
  adminServiceVersions: 'Service versions',
  adminServiceVersionsUnavailable:
    'Unavailable — no owner interface reports deployed service versions.',
  diagnosticsJetStream: 'NATS JetStream',
};

export const administrationDe: typeof administrationEn = {
  adminIntro:
    'Betreiben Sie die Plattform anhand der Beobachtungen der zuständigen Dienste. Bereiche ohne Schnittstelle weisen darauf hin und verlinken die Anforderung.',
  adminAreas: 'Administrationsbereiche',
  adminOverview: 'Übersicht',
  adminUsers: 'Benutzer & Rollen',
  adminOrganizations: 'Mandanten & Organisationen',
  adminServices: 'Dienste & Container',
  adminModels: 'KI & Modelle',
  adminMongo: 'MongoDB',
  adminMessaging: 'NATS & JetStream',
  adminInterfaces: 'Schnittstellen',
  adminLogs: 'Diagnose & Logs',
  adminMaintenance: 'Updates & Wartung',
  adminAvailable: 'Für Sie verfügbar',
  adminUnavailable: 'Nicht verfügbar',
  adminAccessRequired: 'Plattformzugriff erforderlich',
  adminNotProvided: 'Nicht angegeben',
  adminNotObserved: 'Nicht beobachtet',
  adminSystemState: 'Systemzustand',
  adminSystemStateIntro:
    'Jede Zusammenfassung stammt vom zuständigen Dienst. Unbekannte, veraltete, verweigerte und nicht verfügbare Beobachtungen bleiben unterscheidbar.',
  adminChecks: 'Anwendungsprüfungen',
  adminRuntime: 'Container-Laufzeit',
  adminOpenServices: 'Dienste & Container öffnen',
  adminOpenMessaging: 'NATS & JetStream öffnen',
  adminOpenLogs: 'Diagnose & Logs öffnen',
  adminOpenModels: 'KI & Modelle öffnen',
  adminModelsManaged: 'Modellverwaltung verfügbar',
  adminModelsStatusOnly: 'Fähigkeitsstatus auf Anfrage',
  adminPendingAreas: 'Bereiche ohne Dienstschnittstelle',
  adminPendingAreasIntro:
    'Diese Bereiche erklären, was fehlt, und verlinken die Anforderung. Es werden keine Werte geschätzt.',
  adminGapsTitle: 'Noch nicht verfügbar',
  adminGapsIntro:
    'Die zuständigen Dienste bieten diese Funktionen noch nicht an. Dieser Arbeitsbereich zeigt keine Ersatzwerte.',
  adminOwnerRequirement: 'Anforderung',
  adminGapUserDirectory: 'Benutzerverzeichnis und Rollenzuweisung',
  adminGapUserDirectoryDetail:
    'Keine Dienstschnittstelle listet, erstellt oder deaktiviert Benutzer, weist Rollen zu oder beendet Sitzungen. Konten und Berechtigungen werden im Identitätsanbieter und in der Identitätsrichtlinie des Betreibers gepflegt.',
  adminGapImpersonation: 'Protokollierte Benutzerübernahme',
  adminGapImpersonationDetail:
    'Nicht verfügbar. Sie erfordert ein eigenes Recht, eine Begründung und eine Protokollierung durch den zuständigen Dienst.',
  adminGapServiceAccounts: 'Dienstkonten und API-Zugriff',
  adminGapServiceAccountsDetail:
    'Keine Dienstschnittstelle verwaltet Dienstkonten, API-Zugangsdaten, Ablauf oder letzte Nutzung.',
  adminGapOrganizations: 'Mandanten- und Organisationsverwaltung',
  adminGapOrganizationsDetail:
    'Keine Dienstschnittstelle listet, erstellt oder benennt Mandanten und Organisationen um oder verwaltet Mitgliedschaften. Diese Ansicht zeigt nur die Bereiche Ihrer geprüften Sitzung.',
  adminGapRuntimeInventory:
    'Vollständiges Laufzeitinventar und Ressourcenwerte',
  adminGapRuntimeInventoryDetail:
    'Der Laufzeitbeobachter erfasst nur Stammdaten, Fertigung und Article Relay. Er meldet keine Images, Versionen, Laufzeiten, CPU- oder Speicherwerte.',
  adminGapModelTelemetry: 'Modelltelemetrie und Agentenaktivität',
  adminGapModelTelemetryDetail:
    'Keine Dienstschnittstelle meldet Latenz, Fehlerraten, Tokenverbrauch, Agentenaktivität oder Anbieterzugangsdaten. Ausgaben sind auf das Budget in KI & Modelle beschränkt.',
  adminGapMongo: 'MongoDB-Zustand und Collection-Explorer',
  adminGapMongoDetail:
    'Keine Dienstschnittstelle meldet MongoDB-Serverzustand, Datenbanken, Collections, Anzahlen, Größen oder Indizes. Der Browser verbindet sich nie mit einer Datenbank.',
  adminGapNats: 'NATS-Server, Streams und Subjects',
  adminGapNatsDetail:
    'Keine Dienstschnittstelle meldet Serverzustand, Verbindungen, Subjects, Nachrichtenraten, Speicher, Quarantäne oder Korrelationsverlauf.',
  adminGapObserver: 'Registry-Observer-Registrierungen',
  adminGapObserverDetail:
    'Die Registry-Observer-API existiert im Backend, aber dieser Arbeitsbereich hat dafür weder eine geprüfte Route am selben Ursprung noch eine Berechtigung.',
  adminGapCatalog: 'Schnittstellen- und Connector-Katalog',
  adminGapCatalogDetail:
    'Keine Dienstschnittstelle listet installierte APIs, Connectoren oder Integrationsendpunkte.',
  adminGapLogHistory: 'Rohlogs, längerer Verlauf und Traces',
  adminGapLogHistoryDetail:
    'Verfügbar sind nur geprüfte Diagnoseereignisse aus einem begrenzten Zeitfenster. Rohe Logtexte, weitere Dienste und Traces über Korrelations-IDs nicht.',
  adminGapUpdates: 'Updates und Release-Status',
  adminGapUpdatesDetail:
    'Keine Dienstschnittstelle meldet Update-Kandidaten oder Fortschritt. Updates laufen nur über die Betreiberwerkzeuge auf dem Host.',
  adminGapBackup: 'Sicherung und Wiederherstellung',
  adminGapBackupDetail:
    'Keine Dienstschnittstelle erstellt, prüft oder stellt Sicherungen wieder her. Sicherungen laufen nur über die Betreiberwerkzeuge auf dem Host.',
  adminSignedInAccount: 'Angemeldetes Konto',
  adminAccountName: 'Name',
  adminAccountUnnamed: 'Angemeldeter Benutzer',
  adminAccountReference: 'Kontoreferenz',
  adminAccountScopes: 'Berechtigte Mandanten und Organisationen',
  adminPermissions: 'Administrative Berechtigungen',
  adminPermissionsIntro:
    'Berechtigungen aus Ihrer geprüften Sitzung. Jeder zuständige Dienst prüft sie bei jeder Anfrage erneut; diese Ansicht gewährt nichts.',
  adminCapability: 'Funktion',
  adminPermission: 'Berechtigung',
  adminPermissionScope: 'Gilt für',
  adminPermissionState: 'In Ihrer Sitzung',
  adminScopePlatform: 'Plattform',
  adminScopeSelected: 'Gewählter Mandant und Organisation',
  adminGranted: 'Erteilt',
  adminNotGranted: 'Nicht erteilt',
  adminCapabilityHealth: 'Anwendungsprüfungen lesen',
  adminCapabilityRuntime: 'Container-Laufzeit lesen',
  adminCapabilityLogs: 'Diagnoseprotokoll lesen',
  adminCapabilityRestart: 'Dienst neu starten',
  adminCapabilityModels: 'KI-Modelle verwalten',
  adminCapabilityModelPolicy: 'Assistenten-Routing ändern',
  adminCapabilityOther: 'Weitere Plattformberechtigung',
  adminVerifiedScopes: 'Geprüfte Mandanten und Organisationen',
  adminVerifiedScopesIntro:
    'Mandanten und Organisationen, die Ihrem Konto in der geprüften Sitzung zugewiesen sind. Namen sind Anzeigebezeichnungen aus der Betreiberkonfiguration.',
  adminScopePermissions: 'Berechtigungen',
  adminScopeState: 'Status',
  adminPermissionCount: 'Berechtigungen',
  adminScopeCurrent: 'Ausgewählt',
  adminScopeIds: 'Technische Bereichs-IDs',
  adminNoScopes:
    'Ihr Konto hat keine Mandanten- oder Organisationsberechtigung. Plattformberechtigungen gelten ohne Mandantenbezug.',
  adminModelAdministration: 'Modellverwaltung',
  adminOpenModelWorkspace: 'Routing, Status und Budget verwalten',
  adminModelAdministrationDenied:
    'Routing, Modellstatus und Budget erfordern die Berechtigung registry.workspace-model.admin im gewählten Mandanten und der Organisation.',
  adminDatabaseEvidence: 'Datenbanknachweise',
  adminDatabaseEvidenceIntro:
    'Es gibt keine MongoDB-Statusschnittstelle. Stammdaten melden nur dann Bereitschaft, wenn ihre Datenbank erreichbar ist. Das ist hier der einzige Datenbanknachweis.',
  adminMasterDataDatabase: 'Stammdaten-Datenbank',
  adminDatabaseReachable: 'Erreichbar (Stammdaten bereit)',
  adminDatabaseUnready: 'Stammdaten nicht bereit',
  adminOtherDatabases: 'Datenbanken anderer Dienste',
  adminMessagingIntro:
    'Zähler, die die Diagnose für den Geschäftsereignis-Stream und seine Consumer meldet. Nutzdaten und Subjects werden nicht angezeigt.',
  adminStream: 'Stream',
  adminStreamName: 'Name',
  adminStreamState: 'Beobachtung',
  adminConsumers: 'Consumer',
  adminConsumer: 'Consumer',
  adminArticleReceipts: 'Artikeleingänge',
  adminVersions: 'Versionen',
  adminServiceVersions: 'Dienstversionen',
  adminServiceVersionsUnavailable:
    'Nicht verfügbar — keine Dienstschnittstelle meldet installierte Dienstversionen.',
  diagnosticsJetStream: 'NATS JetStream',
};
