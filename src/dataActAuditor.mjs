/**
 * Deterministic EU Data Act (Jan 12, 2027) Cloud Switching & JSON Portability Linter.
 * Zero external network calls, zero Playwright, zero customer database ingestion.
 */

const OPEN_FORMATS = new Set(['json', 'csv', 'parquet', 'ndjson', 'jsonl', 'avro']);
const UTC_ISO_RX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/;

export function lintDataActExportSurface({ openApiRaw = '', exportSampleManifest = {}, switchingFeeUsd = 0 } = {}) {
  const findings = [];
  const fee = Number(switchingFeeUsd) || 0;
  const zeroSwitchingFeeCompliant = fee <= 0;

  if (!zeroSwitchingFeeCompliant) {
    findings.push({
      code: 'DA_NONZERO_SWITCHING_FEE_VIOLATION',
      severity: 'CRITICAL',
      target: `switchingFeeUsd=${fee}`,
      detail: 'EU Data Act mandates eliminating cloud switching / data egress exit charges effective January 12, 2027.',
      fix: 'Set switchingFeeUsd to 0 and remove contractual exit-fee triggers.',
    });
  }

  const fmt = String(exportSampleManifest?.format || '').trim().toLowerCase();
  if (!OPEN_FORMATS.has(fmt)) {
    findings.push({
      code: 'DA_PROPRIETARY_EXPORT_FORMAT',
      severity: 'HIGH',
      target: `format=${fmt || '(missing)'}`,
      detail: `Export format "${fmt || 'unset'}" is not a recognized open machine-readable format (json, csv, parquet, ndjson, avro).`,
      fix: 'Provide machine-readable JSON, CSV, or Parquet bulk export streams.',
    });
  }

  const rawSpec = String(openApiRaw || '');
  const hasPagination =
    Boolean(exportSampleManifest?.paginationCursor) ||
    /\b(?:cursor|page|pageToken|limit|offset)\b/i.test(rawSpec);
  if (!hasPagination) {
    findings.push({
      code: 'DA_MISSING_BULK_PAGINATION',
      severity: 'HIGH',
      target: 'openApiRaw / paginationCursor',
      detail: 'Bulk data portability endpoint lacks cursor or limit pagination for high-volume exports.',
      fix: 'Add cursor/limit query parameters in OpenAPI spec and manifest.',
    });
  }

  return {
    zeroSwitchingFeeCompliant,
    findings,
  };
}

export function auditPortabilitySchema({ exportSampleManifest = {}, sampleRecords = null } = {}) {
  const findings = [];

  if (exportSampleManifest?.includesSchema !== true) {
    findings.push({
      code: 'DA_MISSING_EXPORT_FIELD_SCHEMA',
      severity: 'HIGH',
      target: 'exportSampleManifest.includesSchema',
      detail: 'Export bundle does not bundle self-describing field type schemas (JSON Schema / SQL DDL / Parquet header).',
      fix: 'Include machine-readable schema metadata alongside exported records.',
    });
  }

  const enc = String(exportSampleManifest?.encoding || 'UTF-8').trim().toUpperCase();
  if (enc !== 'UTF-8' && enc !== 'UTF8') {
    findings.push({
      code: 'DA_NON_UTF8_ENCODING',
      severity: 'HIGH',
      target: `encoding=${enc}`,
      detail: `Character encoding "${enc}" risks multi-lingual EU corruption; standardize strictly on UTF-8.`,
      fix: 'Export all JSON/CSV streams strictly encoded as UTF-8 without BOM.',
    });
  }

  if (exportSampleManifest?.timestampsUtc === false) {
    findings.push({
      code: 'DA_NON_UTC_ISO_TIMESTAMP',
      severity: 'HIGH',
      target: 'exportSampleManifest.timestampsUtc',
      detail: 'Exported timestamps lack canonical UTC ISO-8601 suffixes.',
      fix: 'Normalize all date-time fields to ISO-8601 UTC ("...Z").',
    });
  }

  if (sampleRecords && typeof sampleRecords === 'object') {
    const parentSet = new Set(Array.isArray(sampleRecords.parentIds) ? sampleRecords.parentIds.map(String) : []);
    const children = Array.isArray(sampleRecords.childRecords) ? sampleRecords.childRecords : [];
    for (let i = 0; i < children.length; i += 1) {
      const rec = children[i] || {};
      if (rec.createdAt && !UTC_ISO_RX.test(String(rec.createdAt))) {
        findings.push({
          code: 'DA_NON_UTC_ISO_TIMESTAMP',
          severity: 'HIGH',
          target: `childRecords[${i}].createdAt=${rec.createdAt}`,
          detail: 'Timestamp lacks explicit ISO-8601 UTC ("Z" or "+00:00") timezone indicator.',
          fix: 'Format exported timestamps in ISO-8601 UTC.',
        });
      }
      if (parentSet.size > 0 && rec.parentId !== undefined && !parentSet.has(String(rec.parentId))) {
        findings.push({
          code: 'DA_ORPHAN_EXPORT_FOREIGN_KEY',
          severity: 'CRITICAL',
          target: `childRecords[${i}].parentId=${rec.parentId}`,
          detail: `Child record "${rec.id || i}" references parentId "${rec.parentId}" absent from parentIds export set.`,
          fix: 'Ensure consistent point-in-time snapshot exports so all foreign keys resolve cleanly.',
        });
      }
    }
  }

  return { findings };
}

export async function executeDataActAudit(payload = {}, { mode = 'batch_all', ppeBilling = null } = {}) {
  const findings = [];
  let zeroSwitchingFeeCompliant = (Number(payload.switchingFeeUsd) || 0) <= 0;

  if (mode === 'batch_all' || mode === 'data-act-export-lint') {
    if (ppeBilling) {
      const ch = await ppeBilling.charge('data-act-export-lint', 1);
      if (ch.eventChargeLimitReached) {
        return { mode, verdict: 'HALTED_BY_CHARGE_LIMIT', readinessScore: 0, zeroSwitchingFeeCompliant, findings: [] };
      }
    }
    const eRes = lintDataActExportSurface(payload);
    zeroSwitchingFeeCompliant = eRes.zeroSwitchingFeeCompliant;
    findings.push(...eRes.findings);
  }

  if (mode === 'batch_all' || mode === 'portability-schema-check') {
    if (ppeBilling) {
      const ch = await ppeBilling.charge('portability-schema-check', 1);
      if (ch.eventChargeLimitReached) {
        return { mode, verdict: 'HALTED_BY_CHARGE_LIMIT', readinessScore: 0, zeroSwitchingFeeCompliant, findings };
      }
    }
    const sRes = auditPortabilitySchema(payload);
    findings.push(...sRes.findings);
  }

  const critCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const highCount = findings.filter((f) => f.severity === 'HIGH').length;
  const readinessScore = Math.max(0, 100 - critCount * 30 - highCount * 15);

  return {
    mode,
    regulation: 'Regulation (EU) 2023/2854 (EU Data Act - Switching Deadline Jan 12, 2027)',
    verdict: findings.length === 0 ? 'PASS' : 'GAPS_FOUND',
    readinessScore,
    zeroSwitchingFeeCompliant,
    findings,
    disclaimer: 'Engineering & schema portability self-audit helper only; does not constitute legal advice.',
    offlineProExportUrl: 'https://tryouraitools.com/kit/',
  };
}
