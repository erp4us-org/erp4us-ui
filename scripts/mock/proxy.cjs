const port = Number(process.env.ERP4US_MOCK_API_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('Start the mock proxy with npm run start:mock');

module.exports = {
  '^/(?:v\\d+(?:/|$)|demo-oidc\\.json$|release\\.json$|maintenance\\.json$|__mock(?:/|$))':
    {
      target: `http://127.0.0.1:${port}`,
    },
};
