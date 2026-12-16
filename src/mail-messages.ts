// The company mailbox and mail of printable records (erp4us#727/#728/#734).
export const mailEn = {
  mailSettings: 'Mail',
  mailSettingsIntro:
    'The company mailbox the operator set up: received mail arrives by IMAP, sent mail leaves by SMTP. Passwords are kept by the operator.',
  mailboxStatus: 'Mailbox',
  mailboxNotConfigured:
    'No mailbox is set up for this company. Ask the operator to configure the IMAP inbox and SMTP account.',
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
  mailRetry: 'Read again',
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
};

export const mailDe: Record<keyof typeof mailEn, string> = {
  mailSettings: 'E-Mail',
  mailSettingsIntro:
    'Das Firmenpostfach, das der Betrieb eingerichtet hat: Eingehende Mail kommt per IMAP, ausgehende geht per SMTP. Passwörter verwahrt der Betrieb.',
  mailboxStatus: 'Postfach',
  mailboxNotConfigured:
    'Für diese Firma ist kein Postfach eingerichtet. Bitten Sie den Betrieb, IMAP-Posteingang und SMTP-Konto einzurichten.',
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
};
