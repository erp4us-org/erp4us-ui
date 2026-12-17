# Workspace HTTPS configuration

Use the [Platform installation guide](https://erp4us-org.github.io/docs/install/).
`erpctl init` generates `.erp4us/stack/demo-oidc.json`. The UI container serves
it at `/demo-oidc.json`. Only public sign-in settings belong here.

[Browser identity](../src/browser-identity.ts) checks the exact HTTPS
`workspaceOrigin`, trusted `issuer` and `clientId` (`erp4us-workspace`).
Register the origin, `/auth/callback` redirect and `/local-access` logout
return with the identity provider. Use the authorization code flow with S256 PKCE.
Tokens stay in memory. Never put secrets in this file.

The optional `workspaceAssistant` and `workspaceNotifications` flags describe
UI capabilities. They grant no access. Keep the [proxy routes](https://github.com/erp4us-org/erp4us-platform/blob/main/infrastructure/proxy/Caddyfile)
and service checks aligned: preserve bearer and selected scope on protected
requests and let the owner validate both. Keep internal service ports private.
