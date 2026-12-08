import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import handler, { validTarget } from '../api/proxy.js';
test('blocks invalid and private targets', () => { for (const u of ['file:///etc/passwd', 'http://localhost/', 'http://127.0.0.1/', 'http://10.0.0.1/', 'http://169.254.169.254/', 'http://[::1]/']) assert.equal(validTarget(u), false, u); assert.equal(validTarget('https://example.com/'), true); });
test('invalid request returns 400 and CORS', async () => { const response = await handler(new Request('https://onyx.test/api/proxy?url=http://localhost')); assert.equal(response.status, 400); assert.equal(response.headers.get('access-control-allow-origin'), '*'); });
