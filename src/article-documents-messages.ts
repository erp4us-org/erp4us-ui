export const documentsEn = {
  articleDocuments: 'Linked documents',
  documentsLoading: 'Reading linked documents…',
  documentsDenied:
    'Document access was denied in this company and organization.',
  documentsMissing:
    'The document or its Article link is unavailable in this scope.',
  documentsUnavailable:
    'Documents could not be read. The Documents service or its Article connection may be unavailable.',
  documentsEmpty: 'No linked documents.',
  documentsEmptyPage:
    'No readable documents on this page. More results may follow.',
  documentsRefresh: 'Refresh documents',
  documentsNext: 'Next documents',
  documentsBack: 'Back to linked documents',
  documentsHistory: 'Version history',
  documentsHistoryLimit:
    'The owner returns the first 1,000 versions. The latest is shown separately when it is outside that range.',
  documentsHistoryChanged:
    'The version history changed during the read. Refresh to see the current document.',
  documentsLatest: 'Latest',
  documentsVersion: 'Version',
  documentsReleasedAt: 'Published',
  documentsDownload: 'Download',
  documentsDownloading: 'Retrieving and verifying the file…',
  documentsDownloadFailed:
    'The file could not be verified or downloaded. Try again to request a new download.',
  documentsNew: 'Add PDF datasheet',
  documentsNewVersion: 'Add PDF version',
  documentsTitle: 'Document title',
  documentsTitleInvalid: 'Enter a title of 1–200 printable characters.',
  documentsFile: 'PDF file',
  documentsFileHelp:
    'Choose a PDF with a file name of up to 120 characters. The service enforces its configured file size limit (up to 64 MiB).',
  documentsFileInvalid:
    'Choose a non-empty PDF with a valid file name and a size of at most 64 MiB.',
  documentsFileRejected:
    'Documents rejected the file or upload. Check the PDF and start again.',
  documentsSizeRejected:
    'The file exceeds the configured upload limit. Choose a smaller PDF.',
  documentsAtCapacity:
    'Too many uploads are in progress. Try again when capacity is available.',
  documentsUpload: 'Upload PDF',
  documentsBaseVersion: 'Based on version',
  documentsPreparing: 'Preparing the PDF checksum…',
  documentsStaging: 'Requesting an upload from Documents…',
  documentsUploading: 'Uploading and verifying the PDF…',
  documentsStored:
    'PDF stored. Publish to add it to the Article’s version history.',
  documentsUploadExpires: 'Upload expires',
  documentsPublish: 'Publish version',
  documentsPublishing: 'Publishing the immutable version…',
  documentsPublished: 'Documents confirmed publication:',
  documentsStageUnknown:
    'The upload request was not confirmed. Retry the same request to recover it.',
  documentsRetryStage: 'Retry the same upload request',
  documentsOutcomeUnknown:
    'The last action was not confirmed. Check this upload before continuing.',
  documentsTransferConflict:
    'This upload is busy or has reached its transfer retry limit. Check its status before continuing.',
  documentsChecking: 'Checking this upload with Documents…',
  documentsCheck: 'Check upload status',
  documentsResume: 'Resume PDF upload',
  documentsStaged:
    'The owner has no confirmed bytes for this upload. Resume with the same PDF.',
  documentsExpired:
    'This upload expired. Refresh the document before starting a new upload.',
  documentsStale:
    'The upload conflicted with the current document. Check the upload or close it and refresh before starting again.',
  documentsConflictClosed:
    'This upload was rejected after a conflict. Close it and review the current document before starting again.',
  documentsCloseUpload: 'Close upload and refresh',
  documentsUnpublished:
    'Unpublished uploads expire. If publication was interrupted, reopen the document and check its version history.',
};

export const documentsDe: Record<keyof typeof documentsEn, string> = {
  articleDocuments: 'Verknüpfte Dokumente',
  documentsLoading: 'Verknüpfte Dokumente werden geladen…',
  documentsDenied:
    'Der Dokumentenzugriff wurde in diesem Unternehmen und dieser Organisation verweigert.',
  documentsMissing:
    'Das Dokument oder seine Artikelverknüpfung ist in diesem Bereich nicht verfügbar.',
  documentsUnavailable:
    'Dokumente konnten nicht gelesen werden. Der Dokumentendienst oder seine Verbindung zum Artikeldienst ist möglicherweise nicht verfügbar.',
  documentsEmpty: 'Keine verknüpften Dokumente.',
  documentsEmptyPage:
    'Auf dieser Seite sind keine lesbaren Dokumente. Weitere Ergebnisse können folgen.',
  documentsRefresh: 'Dokumente aktualisieren',
  documentsNext: 'Weitere Dokumente',
  documentsBack: 'Zurück zu den verknüpften Dokumenten',
  documentsHistory: 'Versionsverlauf',
  documentsHistoryLimit:
    'Der Dienst liefert die ersten 1.000 Versionen. Liegt die neueste Version außerhalb dieses Bereichs, wird sie zusätzlich angezeigt.',
  documentsHistoryChanged:
    'Der Versionsverlauf hat sich beim Laden geändert. Aktualisieren Sie das Dokument.',
  documentsLatest: 'Neueste',
  documentsVersion: 'Version',
  documentsReleasedAt: 'Veröffentlicht',
  documentsDownload: 'Herunterladen',
  documentsDownloading: 'Datei wird geladen und geprüft…',
  documentsDownloadFailed:
    'Die Datei konnte nicht geprüft oder heruntergeladen werden. Versuchen Sie es erneut, um einen neuen Download anzufordern.',
  documentsNew: 'PDF-Datenblatt hinzufügen',
  documentsNewVersion: 'PDF-Version hinzufügen',
  documentsTitle: 'Dokumenttitel',
  documentsTitleInvalid:
    'Geben Sie einen Titel mit 1–200 druckbaren Zeichen ein.',
  documentsFile: 'PDF-Datei',
  documentsFileHelp:
    'Wählen Sie eine PDF-Datei mit einem Dateinamen von höchstens 120 Zeichen. Der Dienst wendet seine konfigurierte Größenbegrenzung an (bis zu 64 MiB).',
  documentsFileInvalid:
    'Wählen Sie eine nicht leere PDF-Datei mit gültigem Dateinamen und höchstens 64 MiB.',
  documentsFileRejected:
    'Der Dienst hat die Datei oder den Upload abgelehnt. Prüfen Sie die PDF-Datei und beginnen Sie erneut.',
  documentsSizeRejected:
    'Die Datei überschreitet die konfigurierte Upload-Grenze. Wählen Sie eine kleinere PDF-Datei.',
  documentsAtCapacity:
    'Zu viele Uploads laufen gleichzeitig. Versuchen Sie es erneut, sobald Kapazität verfügbar ist.',
  documentsUpload: 'PDF hochladen',
  documentsBaseVersion: 'Basiert auf Version',
  documentsPreparing: 'Die Prüfsumme der PDF-Datei wird berechnet…',
  documentsStaging: 'Der Upload wird beim Dokumentendienst angefordert…',
  documentsUploading: 'PDF-Datei wird hochgeladen und geprüft…',
  documentsStored:
    'PDF gespeichert. Veröffentlichen Sie die Datei, um sie zum Versionsverlauf hinzuzufügen.',
  documentsUploadExpires: 'Upload läuft ab',
  documentsPublish: 'Version veröffentlichen',
  documentsPublishing: 'Die unveränderliche Version wird veröffentlicht…',
  documentsPublished:
    'Der Dokumentendienst hat die Veröffentlichung bestätigt:',
  documentsStageUnknown:
    'Die Upload-Anfrage wurde nicht bestätigt. Wiederholen Sie dieselbe Anfrage, um den Upload wieder aufzunehmen.',
  documentsRetryStage: 'Dieselbe Upload-Anfrage wiederholen',
  documentsOutcomeUnknown:
    'Die letzte Aktion wurde nicht bestätigt. Prüfen Sie den Upload, bevor Sie fortfahren.',
  documentsTransferConflict:
    'Dieser Upload läuft bereits oder hat die maximale Anzahl an Übertragungsversuchen erreicht. Prüfen Sie seinen Status, bevor Sie fortfahren.',
  documentsChecking: 'Der Upload-Status wird beim Dokumentendienst geprüft…',
  documentsCheck: 'Upload-Status prüfen',
  documentsResume: 'PDF-Upload fortsetzen',
  documentsStaged:
    'Der Dienst hat keine gespeicherte Datei für diesen Upload bestätigt. Setzen Sie den Upload mit derselben PDF-Datei fort.',
  documentsExpired:
    'Dieser Upload ist abgelaufen. Aktualisieren Sie das Dokument, bevor Sie einen neuen Upload beginnen.',
  documentsStale:
    'Der Upload steht im Konflikt mit dem aktuellen Dokument. Prüfen Sie den Upload oder schließen Sie ihn und aktualisieren Sie das Dokument.',
  documentsConflictClosed:
    'Dieser Upload wurde nach einem Konflikt abgelehnt. Schließen Sie ihn und prüfen Sie das aktuelle Dokument, bevor Sie erneut beginnen.',
  documentsCloseUpload: 'Upload schließen und aktualisieren',
  documentsUnpublished:
    'Nicht veröffentlichte Uploads laufen ab. Öffnen Sie nach einer unterbrochenen Veröffentlichung das Dokument erneut und prüfen Sie den Versionsverlauf.',
};
