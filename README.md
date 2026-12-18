# EU Data Act (Jan 12, 2027) Cloud Switching & JSON Portability Linter (MCP Server)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-xiaomo945-eu-data-act-portability-mcp-f4dc09b9/badge.svg)](https://www.tensorblock.co/mcp/servers/github-xiaomo945-eu-data-act-portability-mcp-f4dc09b9)

[![Glama MCP Server](https://glama.ai/mcp/servers/xiaomo945/eu-data-act-portability-mcp/badges/score.svg)](https://glama.ai/mcp/servers/xiaomo945/eu-data-act-portability-mcp)

> 🔍 **Glama MCP Listing & Inspector**: Browse tool schemas, inspect quality checks, or test live via [Glama MCP Inspector](https://glama.ai/mcp/inspector) on [https://glama.ai/mcp/servers/xiaomo945/eu-data-act-portability-mcp](https://glama.ai/mcp/servers/xiaomo945/eu-data-act-portability-mcp).

> - 🧰 **Local Stdio MCP & All-Access Compliance Kit (`TryOurAITools` Track B)**: [`Complete /kit/`](https://tryouraitools.com/kit/) · [`BP1 All-Access Bundle ($149)`](https://www.creem.io/product/prod_4IW32tBICwiOF5P6j1QdEG)
> - ⚡ **Run Local MCP Server (`stdio`)**: `git clone https://github.com/xiaomo945/eu-data-act-portability-mcp && cd eu-data-act-portability-mcp && node src/main.mjs --mcp-stdio` (`data-act-export-lint`, `portability-schema-check`)

Zero-Playwright Apify Pay-Per-Event & Model Context Protocol (MCP) server auditing SaaS & cloud portability readiness prior to the **January 12, 2027 EU Data Act** ban on cloud switching exit charges.

## 5 Deterministic Portability Gates

1. **Zero Switching Fee Compliance**: Flags any non-zero `switchingFeeUsd > 0` (`DA_NONZERO_SWITCHING_FEE_VIOLATION`).
2. **OpenAPI Export Pagination & Open Format**: Checks `/export` OpenAPI specs for cursor/limit pagination parameters (`DA_MISSING_BULK_PAGINATION`) and machine-readable open formats (`json`, `csv`, `parquet`, `ndjson`, `avro`).
3. **Self-Describing Schema Attachment**: Verifies `includesSchema === true` (`DA_MISSING_EXPORT_FIELD_SCHEMA`).
4. **UTC ISO-8601 & UTF-8 Encoding Consistency**: Flags non-UTF-8 encodings or timestamp strings missing UTC `Z` / `+00:00` offsets (`DA_NON_UTC_ISO_TIMESTAMP`).
5. **Relational Foreign-Key Integrity**: Scans child export sample records against parent tenant/user IDs to catch orphaned export rows (`DA_ORPHAN_EXPORT_FOREIGN_KEY`).

Disclaimer: Engineering & technical readiness self-check only; does not constitute European Union legal counsel. Full local tool suite: <https://tryouraitools.com/kit/>.

## Quick Install (`Claude Desktop / Cursor mcp.json`)

```json
{
  "mcpServers": {
    "eu-data-act-portability-mcp": {
      "command": "node",
      "args": ["src/main.mjs", "--mcp-stdio"],
      "cwd": "/path/to/eu-data-act-portability-mcp"
    }
  }
}
```

## Verify Locally

```bash
npm test
```
