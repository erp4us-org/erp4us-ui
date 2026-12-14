# Keycloak sign-in proposal

[Desktop and mobile proposal](references/keycloak-sign-in.svg) ·
[UI #152](https://github.com/erp4us-org/erp4us-ui/issues/152) ·
[Platform #41 and its opt-in theme candidate](https://github.com/erp4us-org/erp4us-platform/issues/41)

The Angular Workspace entry offers **Sign in with Keycloak**. Keycloak owns the form and credentials. Use the existing ERP4US symbol and palette; the desktop option adds a quiet brand area with an original geometric illustration. The mobile option keeps the same labels and one action in a single column. Use public installation or realm branding only; a visitor's allowed companies and personal preferences are unknown before sign-in.

Use the native provider locale control, labels and flows, including password managers, the enabled recovery and required actions, and return to the requested Workspace record through the normal OIDC callback. Place translated errors next to the affected fields, keep focus visible, and expose submit progress without removing the button label. Keep the provider's default theme as the fallback. No additional credential form is proposed in Angular.

**Review baseline:** the existing disposable HTTPS/OIDC job now captures the current pinned Keycloak form at 1440 × 900 and 390 × 844 before input. Look for `design-reference-workspace-https-keycloak-*` in the PR's existing HTTPS artifact. The SVG is a proposal, separate from those running-provider captures.

**Owner decision:** compare the proposal with Platform's already qualified opt-in candidate and decide which visual changes to carry forward. Platform owns integration and ingress; the identity image and realm owners must approve any theme adoption or session-policy change. An isolated owner run should verify the selected revision with keyboard, both languages, mobile, recovery and required actions before adopting it. The default pinned theme and realm stay in use.
