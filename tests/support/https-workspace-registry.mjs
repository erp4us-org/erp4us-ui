// Isolated HTTPS rehearsal peer. The Registry's owner and model sockets
// remain literal loopback inside this service's network namespace.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createConnection, createServer as tcpServer } from 'node:net';

function bridge(inHost, inPort, outHost, outPort) {
  tcpServer((client) => {
    const upstream = createConnection({ host: outHost, port: outPort });
    client.on('error', () => upstream.destroy());
    upstream.on('error', () => client.destroy());
    client.pipe(upstream).pipe(client);
  }).listen(inPort, inHost);
}

bridge('127.0.0.1', 8080, 'master-data', 8080);
bridge('0.0.0.0', 8096, '127.0.0.1', 8095);

createServer(async (request, response) => {
  try {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/v1/chat/completions');
    assert.equal(request.headers.authorization, undefined);
    assert(
      !Object.keys(request.headers).some((name) =>
        name.startsWith('x-erp4us-'),
      ),
    );
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    assert.equal(body.model, 'https-workspace-mock');
    const input = body.messages.at(-1).content;
    let decision;
    let call;
    if (input === 'Registry synthetic connection test. Return {"ok":true}.') {
      decision = { ok: true };
      call = 'probe';
    } else {
      const { question, tool_results: results } = JSON.parse(input);
      assert.equal(question, 'Which parts mention DeskProof motor?');
      if (!results.length) {
        decision = {
          action: 'call_tool',
          tool: 'article_search',
          arguments: { query: 'DeskProof motor' },
        };
        call = 'proposal';
      } else {
        const [match] = results[0].data.matches;
        assert.equal(match.sku, 'HTTPS-MODEL-MOTOR');
        assert.equal(match.name, 'DeskProof motor');
        assert(
          !(
            'tenant_id' in match ||
            'organization_id' in match ||
            'created_by' in match
          ),
        );
        decision = {
          action: 'final',
          answer: `${match.sku} is ${match.name}.`,
          evidence: [1],
        };
        call = 'answer';
      }
    }
    appendFileSync('/tmp/model-calls', `${call}\n`);
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify({
        choices: [
          {
            message: { role: 'assistant', content: JSON.stringify(decision) },
            finish_reason: 'stop',
          },
        ],
      }),
    );
  } catch {
    appendFileSync('/tmp/model-calls', 'unexpected\n');
    response.writeHead(400).end();
  }
}).listen(8081, '127.0.0.1');

const binary = '/fixture/registry/registry';
execFileSync(binary, ['provision-model-ledger'], { stdio: 'inherit' });
const registry = spawn(binary, { stdio: 'inherit' });
registry.once('exit', (code) => process.exit(code ?? 1));
process.once('SIGTERM', () => registry.kill('SIGTERM'));
