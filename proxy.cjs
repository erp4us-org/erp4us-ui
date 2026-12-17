const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const supplierQuoteRoute = /^\/v[12]\/procurement\/supplier-quote-draft/;
const allowedSupplierQuoteRequest = new RegExp(
  `^(?:POST /v1/procurement/supplier-quote-draft-preview(?:\\?.*)?|` +
    `(?:GET|HEAD|POST) /v1/procurement/supplier-quote-drafts/${uuid}(?:\\?.*)?|` +
    `POST /v1/procurement/supplier-quote-draft-preview/policy-versioned|` +
    `GET /v1/procurement/supplier-quote-drafts/${uuid}/policy-versioned|` +
    `POST /v1/procurement/supplier-quote-drafts/${uuid}/policy-versioned(?:/preview)?)$`,
);

const procurement = {
  target: `http://127.0.0.1:${process.env.ERP4US_PROCUREMENT_PORT || '8094'}`,
  bypass(request) {
    const raw = request.url;
    try {
      const path = decodeURIComponent(
        new URL(raw, 'http://127.0.0.1').pathname,
      );
      if (
        (supplierQuoteRoute.test(path) || supplierQuoteRoute.test(raw)) &&
        !allowedSupplierQuoteRequest.test(`${request.method} ${raw}`)
      )
        return false;
    } catch {
      return false;
    }
  },
};

// Explicit local-only proof wiring. The default proxy retains its owner routes.
const registryPort = process.env.ERP4US_WORKSPACE_REGISTRY_PORT;
const registryTarget =
  registryPort &&
  /^[1-9]\d{0,4}$/.test(registryPort) &&
  Number(registryPort) <= 65535
    ? `http://127.0.0.1:${registryPort}`
    : undefined;
const workspace = registryTarget
  ? {
      '^/v1/workspace/goals(?:\\?|$)': {
        target: registryTarget,
        bypass(request, response) {
          if (request.url !== '/v1/workspace/goals' || !response) return false;
          if (request.method !== 'POST' && request.method !== 'HEAD')
            return false;
          response.setHeader('Cache-Control', 'no-store');
          if (request.method === 'HEAD') {
            response.setHeader(
              'X-Erp4us-Workspace-Assistant-Contract',
              'assistant-v1',
            );
            response.setHeader(
              'X-Erp4us-Workspace-Article-Evidence-Contract',
              'article-evidence-v1',
            );
            response.statusCode = 204;
            response.end();
            return request.url;
          }
        },
      },
    }
  : {};

const notificationRequest = new RegExp(
  `^(?:GET /v1/workspace/notifications(?:\\?[^#]*)?|` +
    `GET /v1/workspace/notifications/count|` +
    `PUT /v1/workspace/notifications/${uuid}/state)$`,
);
const accessAdminRequest = new RegExp(
  `^(?:(?:GET|POST) /v1/admin/(?:users|roles)|GET /v1/admin/permissions|` +
    `PUT /v1/admin/users/${uuid}/roles|` +
    `POST /v1/admin/users/${uuid}/(?:disable|enable|password-reset)|` +
    `DELETE /v1/admin/users/${uuid}|` +
    `(?:PUT|DELETE) /v1/admin/roles/[A-Za-z0-9._~%-]{1,192})$`,
);
const modelAdminRequest =
  /^(?:GET \/v1\/admin\/workspace-models|(?:GET|PUT) \/v1\/admin\/workspace-models\/policy|POST \/v1\/admin\/workspace-models\/(?:fast|assistant|reasoning|embedding)\/connection-test)$/;

const documentsPort = process.env.ERP4US_DOCUMENTS_PORT;
const documentsTarget =
  documentsPort &&
  /^[1-9]\d{0,4}$/.test(documentsPort) &&
  Number(documentsPort) <= 65535
    ? `http://127.0.0.1:${documentsPort}`
    : undefined;

module.exports = {
  ...workspace,
  '^/v1/documents(?:[/?]|$)': {
    target: documentsTarget || 'http://127.0.0.1:8100',
    bypass() {
      if (!documentsTarget) return false;
    },
  },
  ...(registryTarget
    ? {
        '^/v1/admin/workspace-models(?:[/?]|$)': {
          target: registryTarget,
          bypass(request) {
            if (!modelAdminRequest.test(`${request.method} ${request.url}`))
              return false;
          },
        },
        '^/v1/admin/(?:users|roles|permissions)(?:[/?]|$)': {
          target: registryTarget,
          bypass(request) {
            if (!accessAdminRequest.test(`${request.method} ${request.url}`))
              return false;
          },
        },
      }
    : {}),
  '^/v1/workspace/attention-today(?:[/?]|$)': {
    target: registryTarget || 'http://127.0.0.1:8080',
    bypass(request) {
      if (
        !registryTarget ||
        request.method !== 'GET' ||
        request.url !== '/v1/workspace/attention-today'
      )
        return false;
    },
  },
  '^/v1/workspace/preferences(?:[/?]|$)': {
    target: registryTarget || 'http://127.0.0.1:8080',
    bypass(request) {
      if (
        !registryTarget ||
        !/^(?:GET|PUT) \/v1\/workspace\/preferences\/[a-z][a-z0-9._-]{0,127}$/.test(
          `${request.method} ${request.url}`,
        )
      )
        return false;
    },
  },
  '^/v1/workspace/notifications(?:[/?]|$)': {
    target: registryTarget || 'http://127.0.0.1:8080',
    bypass(request) {
      if (
        !registryTarget ||
        !notificationRequest.test(`${request.method} ${request.url}`)
      )
        return false;
    },
  },
  '/v1/admin/**': {
    target: `http://127.0.0.1:${process.env.ERP4US_DIAGNOSTICS_PORT || '8091'}`,
  },
  '/v1/sales/**': {
    target: `http://127.0.0.1:${process.env.ERP4US_SALES_PORT || '8092'}`,
  },
  '/v1/inventory/**': {
    target: `http://127.0.0.1:${process.env.ERP4US_INVENTORY_PORT || '8093'}`,
  },
  '/v1/procurement/**': procurement,
  '/v2/procurement/**': procurement,
  '/v1/manufacturing/**': {
    target: `http://127.0.0.1:${process.env.ERP4US_MANUFACTURING_PORT || '8090'}`,
  },
  '/v1/**': { target: `http://127.0.0.1:${process.env.ERP4US_PORT || '8080'}` },
};
