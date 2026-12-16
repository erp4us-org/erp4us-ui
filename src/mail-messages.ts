// The company mailbox and mail of printable records (erp4us#727/#728/#734).
export const mailEn = {
  mailSettings: 'Mail',
  mailSettingsIntro:
    'The company mailbox: received mail arrives by IMAP, sent mail leaves by SMTP.',
  mailboxStatus: 'Mailbox',
  mailboxNotConfigured:
    'No mailbox is set up for this company. An administrator sets up the IMAP inbox and SMTP account.',
  mailInbox: 'Inbox (IMAP)',
  mailOutbox: 'Sending (SMTP)',
  mailServer: 'Server',
  mailSecurity: 'Connection security',
  mailSecurity_tls: 'TLS',
  mailSecurity_starttls: 'STARTTLS',
  mailSecurity_none: 'Unencrypted',
  mailUser: 'User',
  mailFolder: 'Folder',
  mailFrom: 'Sender address',
  mailNotSet: 'Not set',
  mailLastPoll: 'Last inbox check',
  mailLastSuccess: 'Last successful check',
  mailLastError: 'Last problem',
  mailNever: 'Not yet',
  mailTest: 'Test connection',
  mailTestHelp:
    'Logs in to the inbox and authenticates at the sending server. No mail is sent.',
  mailTestOk: 'Works',
  mailTestFailed: 'Does not work',
  mailTestUnconfigured: 'No mailbox is set up, so there is nothing to test.',
  mailTestUnavailable: 'The connection test could not be run. Try again.',
  mailDenied: 'Your role cannot see the company mailbox.',
  mailUnavailable: 'The mailbox status could not be read. Try again.',
  mailRetry: 'Try again',
  mailAddress: 'E-mail',
  mailAddressNone: 'No mail address in the contact',
  mailWithPartner: 'Mail with this partner',
  mailNone: 'No mail yet.',
  mailReceived: 'Received',
  mailSent: 'Sent',
  mailSending: 'Sending',
  mailFailed: 'Not sent',
  mailListUnavailable: 'Mail could not be read.',
  mailSendCustomer: 'Send to customer',
  mailSendSupplier: 'Send to supplier',
  mailTo: 'To',
  mailDrawingsAttached:
    'With the PDF: {count} drawing(s) of the ordered article versions.',
  mailSubject: 'Subject',
  mailText: 'Text',
  mailSendHelp:
    'The PDF is attached. The mail leaves from the company mailbox when you select Send mail.',
  mailSendConfirm: 'Send mail',
  mailNoRecipient:
    'The partner’s contact has no mail address. Add one to the business partner first.',
  mailPartnerUnavailable: 'The partner could not be read. Try again.',
  mailSendInvalid: 'Enter a subject and a text.',
  mailSendRefused:
    'The mail was not accepted: check the address, subject and text, or the attachment is too large.',
  mailSendConflict:
    'No mailbox is set up, or this mail is being sent right now. Look at the sent mail before you try again.',
  mailSendDenied: 'Your role cannot send this mail.',
  mailSendUnknown:
    'It is not known whether the mail was sent. Send again: the same mail is not sent twice.',
  mailSentTo: 'Sent to {to}.',
  mailSendFailed: 'The mail could not be sent: {error}',
  mailHistory: 'Sent mail',
  mailOpenPdf: 'Open PDF',
  mailPdfUnavailable: 'The PDF could not be opened. Try again.',
  mailSetup: 'Settings',
  mailSetupHelp:
    'Save and test logs in to both servers first. The settings are saved only if both work.',
  mailSetupFromFile: 'Set on the server (mail file). Change it there.',
  mailSetupNotHere:
    'The mailbox cannot be set up here on this installation. The operator sets it on the server in the mail file.',
  mailSetupUnavailable: 'The mailbox settings could not be read. Try again.',
  mailHost: 'Server',
  mailPort: 'Port',
  mailPassword: 'Password',
  mailPasswordSet: 'Set',
  mailPasswordNotSet: 'Not set',
  mailPasswordChange: 'Change password',
  mailPasswordKeep: 'Keep the saved password',
  mailSetupSave: 'Save and test',
  mailSetupSaving: 'Testing the connection…',
  mailSetupSaved: 'Saved. Both connections work.',
  mailSetupNotSaved:
    'Not saved: a connection does not work. See the result above.',
  mailSetupFix: 'Fill in every field. The port is a number from 1 to 65535.',
  mailSetupInvalid: 'Not saved:',
  mailSetupConflict: 'Not saved:',
  mailSetupDenied: 'Your role cannot set up the company mailbox.',
  mailSetupSaveUnavailable: 'The settings could not be saved. Try again.',
  mailSetupOff: 'Switch off',
  mailSetupOffAsk:
    'Switch the mailbox off? No mail is received or sent until it is set up again. Stored mail stays.',
  mailSetupCancel: 'Cancel',
  mailSetupSwitchedOff: 'The mailbox is switched off.',
};

export const mailDe: Record<keyof typeof mailEn, string> = {
  mailSettings: 'E-Mail',
  mailSettingsIntro:
    'Das Firmenpostfach: Eingehende Mail kommt per IMAP, ausgehende geht per SMTP.',
  mailboxStatus: 'Postfach',
  mailboxNotConfigured:
    'Für diese Firma ist kein Postfach eingerichtet. Ein Administrator richtet IMAP-Posteingang und SMTP-Konto ein.',
  mailInbox: 'Posteingang (IMAP)',
  mailOutbox: 'Versand (SMTP)',
  mailServer: 'Server',
  mailSecurity: 'Verbindungssicherheit',
  mailSecurity_tls: 'TLS',
  mailSecurity_starttls: 'STARTTLS',
  mailSecurity_none: 'Unverschlüsselt',
  mailUser: 'Benutzer',
  mailFolder: 'Ordner',
  mailFrom: 'Absenderadresse',
  mailNotSet: 'Nicht gesetzt',
  mailLastPoll: 'Letzte Abfrage',
  mailLastSuccess: 'Letzte erfolgreiche Abfrage',
  mailLastError: 'Letztes Problem',
  mailNever: 'Noch nicht',
  mailTest: 'Verbindung testen',
  mailTestHelp:
    'Meldet sich am Posteingang an und authentifiziert sich am Versandserver. Es wird keine Mail gesendet.',
  mailTestOk: 'Funktioniert',
  mailTestFailed: 'Funktioniert nicht',
  mailTestUnconfigured:
    'Es ist kein Postfach eingerichtet, daher gibt es nichts zu testen.',
  mailTestUnavailable:
    'Der Verbindungstest konnte nicht ausgeführt werden. Versuchen Sie es erneut.',
  mailDenied: 'Ihre Rolle darf das Firmenpostfach nicht sehen.',
  mailUnavailable:
    'Der Postfachstatus konnte nicht gelesen werden. Versuchen Sie es erneut.',
  mailRetry: 'Neu lesen',
  mailAddress: 'E-Mail',
  mailAddressNone: 'Keine Mailadresse im Kontakt',
  mailWithPartner: 'Mail mit diesem Partner',
  mailNone: 'Noch keine Mail.',
  mailReceived: 'Empfangen',
  mailSent: 'Gesendet',
  mailSending: 'Wird gesendet',
  mailFailed: 'Nicht gesendet',
  mailListUnavailable: 'Mail konnte nicht gelesen werden.',
  mailSendCustomer: 'An Kunden senden',
  mailSendSupplier: 'An Lieferanten senden',
  mailTo: 'An',
  mailDrawingsAttached:
    'Mit der PDF: {count} Zeichnung(en) der bestellten Artikelversionen.',
  mailSubject: 'Betreff',
  mailText: 'Text',
  mailSendHelp:
    'Das PDF wird angehängt. Die Mail geht aus dem Firmenpostfach, wenn Sie Mail senden wählen.',
  mailSendConfirm: 'Mail senden',
  mailNoRecipient:
    'Der Kontakt des Partners enthält keine Mailadresse. Tragen Sie zuerst eine beim Geschäftspartner ein.',
  mailPartnerUnavailable:
    'Der Partner konnte nicht gelesen werden. Versuchen Sie es erneut.',
  mailSendInvalid: 'Geben Sie einen Betreff und einen Text ein.',
  mailSendRefused:
    'Die Mail wurde nicht angenommen: Prüfen Sie Adresse, Betreff und Text, oder der Anhang ist zu groß.',
  mailSendConflict:
    'Es ist kein Postfach eingerichtet, oder diese Mail wird gerade gesendet. Sehen Sie in die gesendete Mail, bevor Sie es erneut versuchen.',
  mailSendDenied: 'Ihre Rolle darf diese Mail nicht senden.',
  mailSendUnknown:
    'Es ist nicht bekannt, ob die Mail gesendet wurde. Senden Sie erneut: Dieselbe Mail geht nicht doppelt hinaus.',
  mailSentTo: 'An {to} gesendet.',
  mailSendFailed: 'Die Mail konnte nicht gesendet werden: {error}',
  mailHistory: 'Gesendete Mail',
  mailOpenPdf: 'PDF öffnen',
  mailPdfUnavailable:
    'Das PDF konnte nicht geöffnet werden. Versuchen Sie es erneut.',
  mailSetup: 'Einstellungen',
  mailSetupHelp:
    'Speichern und testen meldet sich zuerst an beiden Servern an. Gespeichert wird nur, wenn beide funktionieren.',
  mailSetupFromFile:
    'Auf dem Server festgelegt (Mail-Datei). Änderungen dort vornehmen.',
  mailSetupNotHere:
    'Das Postfach lässt sich auf dieser Installation nicht hier einrichten. Der Betrieb legt es auf dem Server in der Mail-Datei fest.',
  mailSetupUnavailable:
    'Die Postfach-Einstellungen konnten nicht gelesen werden. Versuchen Sie es erneut.',
  mailHost: 'Server',
  mailPort: 'Port',
  mailPassword: 'Passwort',
  mailPasswordSet: 'Gesetzt',
  mailPasswordNotSet: 'Nicht gesetzt',
  mailPasswordChange: 'Passwort ändern',
  mailPasswordKeep: 'Gespeichertes Passwort behalten',
  mailSetupSave: 'Speichern und testen',
  mailSetupSaving: 'Die Verbindung wird getestet…',
  mailSetupSaved: 'Gespeichert. Beide Verbindungen funktionieren.',
  mailSetupNotSaved:
    'Nicht gespeichert: Eine Verbindung funktioniert nicht. Siehe Ergebnis oben.',
  mailSetupFix:
    'Füllen Sie jedes Feld aus. Der Port ist eine Zahl von 1 bis 65535.',
  mailSetupInvalid: 'Nicht gespeichert:',
  mailSetupConflict: 'Nicht gespeichert:',
  mailSetupDenied: 'Ihre Rolle darf das Firmenpostfach nicht einrichten.',
  mailSetupSaveUnavailable:
    'Die Einstellungen konnten nicht gespeichert werden. Versuchen Sie es erneut.',
  mailSetupOff: 'Ausschalten',
  mailSetupOffAsk:
    'Postfach ausschalten? Bis es wieder eingerichtet ist, wird keine Mail empfangen oder gesendet. Gespeicherte Mail bleibt.',
  mailSetupCancel: 'Abbrechen',
  mailSetupSwitchedOff: 'Das Postfach ist ausgeschaltet.',
};
