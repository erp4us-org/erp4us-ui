# ERP4US Keycloak login theme

`erp4us/` is a Keycloak login theme for the pinned Keycloak 26.8.2
(`keycloak.v2` parent). Keycloak keeps every sign-in page, form, credential,
flow and policy; the theme changes presentation, wording and installation
branding only. It succeeds Platform's opt-in candidate
[`erp4us-v1`](https://github.com/erp4us-org/erp4us-platform/tree/61e6cb544c684e6495cf882ace62f1bdb948a0ac/infrastructure/keycloak/themes/erp4us-v1)
and uses the Workspace palette, fonts and logo.

- Integration, branding keys, CSP, upgrade and rollback:
  [handoff for Platform](../docs/design/keycloak-theme-handoff.md).
- Design rationale: [Keycloak sign-in](../docs/design/keycloak-sign-in.md).
- Running screenshots: [evidence](../docs/ui-evidence/keycloak-theme/README.md).
- `examples/erp4us-example-installation/` shows synthetic installation branding
  with a child theme. Do not deploy the example.

The theme is not part of the Angular image and is not active in any realm
until an identity owner selects it.
