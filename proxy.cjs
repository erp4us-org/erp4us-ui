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

module.exports = {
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
