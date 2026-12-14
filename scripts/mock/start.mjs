import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createSimulation, send } from './simulation.mjs';

const port = process.env.ERP4US_MOCK_UI_PORT ?? '4200';
if (!/^[1-9]\d{3,4}$/.test(port) || Number(port) > 65535)
  throw new Error(
    'ERP4US_MOCK_UI_PORT must be a loopback port from 1000 to 65535',
  );
const simulation = createSimulation(`http://127.0.0.1:${port}`);
const api = createServer((request, response) => {
  void simulation(request, response).catch(() => {
    if (!response.headersSent)
      send(response, 500, { error: 'simulation_failed' });
    else response.end();
  });
});
api.listen(0, '127.0.0.1', () => {
  const angular = spawn(
    process.execPath,
    [
      'node_modules/@angular/cli/bin/ng.js',
      'serve',
      '--build-target=workspace:build:mock',
      '--host=127.0.0.1',
      `--port=${port}`,
      '--proxy-config=scripts/mock/proxy.cjs',
    ],
    {
      stdio: 'inherit',
      env: { ...process.env, ERP4US_MOCK_API_PORT: String(api.address().port) },
    },
  );
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      angular.kill(signal);
      api.close();
    });
  }
  angular.on('exit', (code) => {
    process.exitCode = code ?? 1;
    api.close();
  });
});
