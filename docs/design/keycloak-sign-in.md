# Keycloak sign-in

[Desktop and mobile proposal](references/keycloak-sign-in.svg) ·
[theme](../../keycloak-theme/README.md) ·
[running evidence](../ui-evidence/keycloak-theme/README.md) ·
[handoff](keycloak-theme-handoff.md) ·
[UI #152](https://github.com/erp4us-org/erp4us-ui/issues/152) ·
[Platform #41](https://github.com/erp4us-org/erp4us-platform/issues/41)

The Angular Workspace entry offers **Sign in with Keycloak**. Keycloak owns the form, credentials and flows. The `erp4us` login theme presents them with the Workspace palette, fonts and symbol. On large screens a brand panel with an original process illustration sits beside the form; on phones the same form fills the screen in one column under a compact logo row. Light and dark follow the browser's colour-scheme preference. Public pages show installation or realm branding only (name, approved accent, optional logo); a visitor's allowed companies and personal preferences are unknown before sign-in.

Use the native provider locale control, labels and flows, including password managers, the enabled recovery and required actions, and return to the requested Workspace record through the normal OIDC callback. Translated errors appear next to the affected fields and are referenced by `aria-describedby`; page-level feedback uses one shape for error, warning, success and information. Focus stays visible, and a submitting button keeps its label. The language selector sits in the frame's top corner so that long titles keep the full width. No additional credential form is proposed in Angular.

**Review baseline:** the existing disposable HTTPS/OIDC job captures the current pinned Keycloak form at 1440 × 900 and 390 × 844 before input. Look for `design-reference-workspace-https-keycloak-*` in the PR's existing HTTPS artifact. The theme evidence above comes from a separate disposable provider with synthetic users.

**Owner decision:** the theme builds on Platform's opt-in `erp4us-v1` candidate and replaces it once adopted. Platform owns packaging and the rehearsal; the identity image and realm owners must approve selecting the theme or any session-policy change. An isolated owner run should verify the selected revision with keyboard, both languages, mobile, recovery and required actions before adoption. The default pinned theme and realm stay in use until then.
