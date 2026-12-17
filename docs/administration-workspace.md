# Administration

Open **Administration** in the sidebar. Access depends on the verified session.

- **Users** and **Roles** use the [Registry access API](https://github.com/erp4us-org/erp4us/blob/main/contracts/openapi/registry-access-v1.yaml).
  The service checks each change, including whether another active administrator remains.
- **Letterhead** supplies the company details for printed business documents.
  **Mail** configures the company mailbox. A mailbox set by the operator's file takes precedence.
- **AI & Models** uses [Registry model settings](https://github.com/erp4us-org/erp4us/blob/main/contracts/openapi/registry-workspace-models-v1.yaml).
- **System** shows checks and services. With Diagnostics and the host agent, an
  administrator can review and confirm service actions or a release update.
  See [updates and backups](https://erp4us-org.github.io/docs/updates-and-backups/).

See [administration routes](../src/administration-routes.ts) and the
[service view](../src/admin-services.ts).
