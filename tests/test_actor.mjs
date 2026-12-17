import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditPortabilitySchema, executeDataActAudit, lintDataActExportSurface } from '../src/dataActAuditor.mjs';
import { handleMcpJsonRpc } from '../src/mcpServer.mjs';
import { runDataActActor } from '../src/main.mjs';

test('EU Data Act export surface linter flags switching fees, proprietary formats & missing pagination', () => {
  const res = lintDataActExportSurface({
    switchingFeeUsd: 250,
    openApiRaw: 'openapi: 3.0.3\npaths:\n  /export:\n    get:\n      summary: dump',
    exportSampleManifest: { format: 'proprietary_bin', paginationCursor: false },
  });
  assert.equal(res.zeroSwitchingFeeCompliant, false);
  const codes = new Set(res.findings.map((f) => f.code));
  assert.ok(codes.has('DA_NONZERO_SWITCHING_FEE_VIOLATION'));
  assert.ok(codes.has('DA_PROPRIETARY_EXPORT_FORMAT'));
  assert.ok(codes.has('DA_MISSING_BULK_PAGINATION'));
});

test('EU Data Act schema portability checker detects missing schema, non-UTC timestamp & orphan foreign keys', () => {
  const res = auditPortabilitySchema({
    exportSampleManifest: { includesSchema: false, encoding: 'ISO-8859-1', timestampsUtc: false },
    sampleRecords: {
      parentIds: ['tenant_01'],
      childRecords: [{ id: 'row_9', parentId: 'tenant_999', createdAt: '2027-01-12 08:30:00' }],
    },
  });
  const codes = new Set(res.findings.map((f) => f.code));
  assert.ok(codes.has('DA_MISSING_EXPORT_FIELD_SCHEMA'));
  assert.ok(codes.has('DA_NON_UTF8_ENCODING'));
  assert.ok(codes.has('DA_NON_UTC_ISO_TIMESTAMP'));
  assert.ok(codes.has('DA_ORPHAN_EXPORT_FOREIGN_KEY'));
});

test('EU Data Act clean export passes with score 100 and enforces PPE charge limit halt', async () => {
  const cleanPayload = {
    mode: 'batch_all',
    switchingFeeUsd: 0,
    openApiRaw: 'openapi: 3.0.3\npaths:\n  /v1/export:\n    get:\n      parameters:\n        - name: cursor',
    exportSampleManifest: { format: 'json', includesSchema: true, paginationCursor: true, encoding: 'UTF-8', timestampsUtc: true },
    sampleRecords: { parentIds: ['t1'], childRecords: [{ id: 'c1', parentId: 't1', createdAt: '2027-01-12T00:00:00Z' }] },
  };
  const ok = await executeDataActAudit(cleanPayload);
  assert.equal(ok.verdict, 'PASS');
  assert.equal(ok.readinessScore, 100);
  assert.equal(ok.zeroSwitchingFeeCompliant, true);

  const tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'data-act-'));
  try {
    const mockSdk = {
      async init() {},
      async charge({ eventName }) { return { eventChargeLimitReached: eventName === 'data-act-export-lint' }; },
      async pushData() {},
      async setValue() {},
      async exit() {},
    };
    const halted = await runDataActActor({ input: cleanPayload, storageDir: tmpStorage, actorSdk: mockSdk });
    assert.equal(halted.ppeSummary.haltedByChargeLimit, true);
    assert.equal(halted.results[0].verdict, 'HALTED_BY_CHARGE_LIMIT');
  } finally {
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  }
});

test('EU Data Act MCP JSON-RPC tools/list and tools/call execute accurately', async () => {
  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(listRes.result.tools.length, 2);

  const callRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'data-act-export-lint',
      arguments: { switchingFeeUsd: 0, openApiRaw: 'cursor limit', exportSampleManifest: { format: 'parquet', paginationCursor: true } },
    },
  });
  const parsed = JSON.parse(callRes.result.content[0].text);
  assert.equal(parsed.verdict, 'PASS');
  assert.equal(parsed.zeroSwitchingFeeCompliant, true);
});
