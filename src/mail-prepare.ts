import { computed, inject, Injectable } from '@angular/core';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { mailWorkGrants, type WorkMail } from './mail-work-api';
import { Preferences } from './preferences';
import { SearchCenter } from './search-center';

// What the assistant can prepare from a received mail (erp4us#827), by
// Documents' analysis, and the permission the proposal needs: a request
// becomes a quotation draft, an order the order of its quotation, a
// supplier's confirmation the dates on the purchase order.
const proposalGrant: Readonly<Record<string, string>> = {
  customer_request: 'sales.quotation.draft.write',
  customer_order: 'sales.quotation.convert',
  supplier_confirmation: 'procurement.purchase-order.confirmation.write',
};

/** "Prepare" on a mail: asks the assistant, which answers with a proposal
 * the person confirms, or explains why nothing is prepared. */
@Injectable({ providedIn: 'root' })
export class MailPrepare {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly center = inject(SearchCenter);
  private readonly t = inject(Preferences).t;
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  private readonly enabled = computed(
    () =>
      this.identity.available()?.workspaceAssistant === true &&
      this.permissions().includes(mailWorkGrants.read),
  );

  can(mail: WorkMail): boolean {
    const type = mail.analysis?.type;
    const grant =
      type && Object.hasOwn(proposalGrant, type) ? proposalGrant[type] : null;
    return (
      !!grant &&
      this.enabled() &&
      this.permissions().includes(grant) &&
      mail.direction === 'inbound' &&
      mail.state === 'received' &&
      mail.work?.state !== 'done' &&
      mail.work?.state !== 'deleted'
    );
  }

  prepare(mail: WorkMail) {
    const t = this.t();
    this.center.ask(
      t('mwPrepareQuestion').replace('{id}', mail.id),
      `${t('mwPrepare')}: ${mail.subject}`,
    );
  }
}
