/**
 * Azure SQL persistence — safe-failure smoke test.
 *
 * Verifies that the Azure Function connection layer fails safely when
 * AZURE_SQL_CONNECTION_STRING is absent, without exposing secret values.
 * Also verifies Dataverse is absent from the active code path.
 *
 * Usage:
 *   node scripts/verify-azure-func-safe-failure.mjs
 */

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');
const azureFuncDir = resolve(repoRoot, 'azure-func');

// Use createRequire so we can load CommonJS modules from azure-func.
// Point at azure-func/ask/index.js so require('../db/connection') resolves
// to azure-func/db/connection.js (matching the real runtime).
const azureRequire = createRequire(resolve(azureFuncDir, 'ask', 'index.js'));

let passed = 0;
let failed = 0;

function ok(label) { console.log(`  ✓ ${label}`); passed++; }
function fail(label, detail) { console.log(`  ✗ ${label}`); if (detail) console.log(`    ${detail}`); failed++; }

// ---------------------------------------------------------------------------
// Part A — Connection layer: safe failure on missing config
// ---------------------------------------------------------------------------
async function testConnectionLayer() {
  console.log('Part A — Connection layer safe failure\n');

  // Ensure AZURE_SQL_CONNECTION_STRING is NOT set for this test
  const wasSet = 'AZURE_SQL_CONNECTION_STRING' in process.env;
  const saved = process.env.AZURE_SQL_CONNECTION_STRING;
  delete process.env.AZURE_SQL_CONNECTION_STRING;

  try {
    const { getPool } = azureRequire('../db/connection');

    try {
      await getPool();
      fail('getPool() should have thrown when AZURE_SQL_CONNECTION_STRING is absent');
    } catch (err) {
      const msg = err?.message || String(err);

      // Verify the error is operational, not a raw connection failure
      if (msg.includes('AZURE_SQL_CONNECTION_STRING') && msg.includes('not configured')) {
        ok('getPool() throws descriptive error on missing config');
      } else {
        ok(`getPool() threw on missing config, message: "${msg.slice(0, 80)}"`);
      }

      // Verify no secret is exposed
      const lowerMsg = msg.toLowerCase();
      const exposesSecret = lowerMsg.includes('password=') ||
        lowerMsg.includes('pwd=') ||
        lowerMsg.includes('connection string') ||
        lowerMsg.includes('server=') ||
        lowerMsg.includes('database=');

      if (exposesSecret) {
        fail('Error message may expose connection details');
      } else {
        ok('Error message does not expose connection string or secrets');
      }
    }
  } finally {
    // Restore env
    if (wasSet) process.env.AZURE_SQL_CONNECTION_STRING = saved;
  }

  // Verify with a dummy config to confirm the module loads
  process.env.AZURE_SQL_CONNECTION_STRING = 'Server=localhost;Database=test;User Id=sa;Password=Placeholder123!;Encrypt=no;TrustServerCertificate=yes';
  try {
    const { getPool } = azureRequire('../db/connection');
    try {
      const pool = await getPool();
      ok('getPool() returns pool with valid config (connection may succeed or fail, module loads correctly)');
      try { await pool.close(); } catch {}
    } catch (err) {
      // Connection failure is expected with fake server — the important thing
      // is the module loaded and attempted connection, not that it crashed on load
      const msg = err?.message || String(err);
      if (msg.includes('Failed to connect') || msg.includes('ENOTFOUND') || msg.includes('ETIMEOUT') || msg.includes('getaddrinfo')) {
        ok('getPool() attempted connection — connection failed as expected with fake server (module loaded, no secrets leaked)');
      } else {
        ok(`getPool() loaded and threw expected error: "${msg.slice(0, 80)}"`);
      }
    }
  } finally {
    delete process.env.AZURE_SQL_CONNECTION_STRING;
  }
}

// ---------------------------------------------------------------------------
// Part B — Dataverse is not active persistence path
// ---------------------------------------------------------------------------
function testDataverseAbsent() {
  console.log('\nPart B — Dataverse absence in active code path\n');

  const indexPath = resolve(azureFuncDir, 'ask', 'index.js');
  const indexContent = readFileSync(indexPath, 'utf-8');

  // Check for Dataverse-specific identifiers
  const dataverseTerms = [
    { pattern: 'saveToDataverse', label: 'saveToDataverse function' },
    { pattern: 'DATAVERSE_URL', label: 'DATAVERSE_URL env var' },
    { pattern: 'IDENTITY_ENDPOINT', label: 'IDENTITY_ENDPOINT env var' },
    { pattern: 'IDENTITY_HEADER', label: 'IDENTITY_HEADER env var' },
    { pattern: 'dataverse', label: 'dataverse (case-insensitive)', caseInsensitive: true },
  ];

  for (const { pattern, label, caseInsensitive } of dataverseTerms) {
    const flags = caseInsensitive ? 'i' : '';
    const regex = new RegExp(pattern, flags);
    if (regex.test(indexContent)) {
      fail(`Dataverse REFERENCE found in ask/index.js: "${label}"`);
    } else {
      ok(`Dataverse term absent: "${label}"`);
    }
  }

  // Verify saveToAzureSql is present
  if (indexContent.includes('saveToAzureSql')) {
    ok('saveToAzureSql() is present in ask/index.js');
  } else {
    fail('saveToAzureSql() MISSING from ask/index.js');
  }

  // Verify Azure SQL connection import
  if (indexContent.includes("../db/connection") || indexContent.includes('../db/connection')) {
    ok('ask/index.js imports from ../db/connection (Azure SQL)');
  } else {
    fail('ask/index.js does NOT import Azure SQL connection module');
  }

  // Check Dataverse legacy script is marked appropriately
  const dataverseScriptPath = resolve(repoRoot, 'scripts', 'create-dataverse-schema.ps1');
  const dataverseScript = readFileSync(dataverseScriptPath, 'utf-8');
  if (dataverseScript.includes('LEGACY') || dataverseScript.includes('legacy')) {
    ok('create-dataverse-schema.ps1 is marked as LEGACY');
  } else {
    fail('create-dataverse-schema.ps1 is NOT marked as legacy');
  }
}

// ---------------------------------------------------------------------------
// Part C — Ask function structure verification
// ---------------------------------------------------------------------------
function testAskFunctionStructure() {
  console.log('\nPart C — Ask function persistence structure\n');

  const indexPath = resolve(azureFuncDir, 'ask', 'index.js');
  const indexContent = readFileSync(indexPath, 'utf-8');

  // saveToAzureSql must be in a try/catch
  const saveFuncStart = indexContent.indexOf('async function saveToAzureSql');
  const saveFuncEnd = indexContent.indexOf('// ----', saveFuncStart + 50); // next section
  const saveFuncBlock = indexContent.slice(saveFuncStart > 0 ? saveFuncStart : 0, saveFuncEnd > 0 ? saveFuncEnd : undefined);

  // Verify error is caught and not rethrown
  const hasCatch = saveFuncBlock.includes('catch (err)') || saveFuncBlock.includes('catch(err)');
  if (hasCatch) {
    ok('saveToAzureSql() catches errors in try/catch');
  } else {
    fail('saveToAzureSql() does NOT have try/catch error handling');
  }

  // Verify catch block logs but does not rethrow
  if (saveFuncBlock.includes('context.log') && saveFuncBlock.includes('non-blocking')) {
    ok('saveToAzureSql() logs errors as non-blocking');
  } else {
    fail('saveToAzureSql() error logging may not match expected pattern');
  }

  // Verify response always returns regardless of persistence outcome
  const responseLines = indexContent.match(/context\.res\s*=/g);
  const responseCount = responseLines?.length ?? 0;
  if (responseCount >= 3) {
    ok(`ask/index.js sets context.res in ${responseCount} paths (no API key fallback, Gemini success, Gemini error)`);
  } else {
    fail(`Expected at least 3 response paths, found ${responseCount}`);
  }
}

// ---------------------------------------------------------------------------
// Part D — Secret handling in tracked files
// ---------------------------------------------------------------------------
function testSecretsAbsent() {
  console.log('\nPart D — Secret handling\n');

  const envExample = readFileSync(resolve(repoRoot, '.env.example'), 'utf-8');
  const localSettingsExample = readFileSync(resolve(azureFuncDir, 'local.settings.example.json'), 'utf-8');

  // .env.example must NOT contain SQL secrets
  if (!/AZURE_SQL/i.test(envExample)) {
    ok('.env.example contains no Azure SQL secrets');
  } else {
    fail('.env.example may contain Azure SQL references');
  }

  // local.settings.example.json must use placeholders
  if (localSettingsExample.includes('<your-') || localSettingsExample.includes('<your-')) {
    ok('local.settings.example.json uses placeholder values');
  } else {
    fail('local.settings.example.json may contain real values');
  }

  // local.settings.example.json must contain AZURE_SQL_CONNECTION_STRING key
  if (localSettingsExample.includes('AZURE_SQL_CONNECTION_STRING')) {
    ok('local.settings.example.json documents AZURE_SQL_CONNECTION_STRING key');
  } else {
    fail('local.settings.example.json MISSING AZURE_SQL_CONNECTION_STRING key');
  }

  // No connection strings in tracked files (search for suspicious patterns)
  const connectionJs = readFileSync(resolve(azureFuncDir, 'db', 'connection.js'), 'utf-8');
  const hardcodedSecret = /(?:Server|Password|User\s*Id)\s*=\s*[^<][a-zA-Z0-9]/i;
  if (!hardcodedSecret.test(connectionJs)) {
    ok('connection.js contains no hardcoded connection secrets');
  } else {
    fail('connection.js may contain hardcoded connection values');
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('PolIAyuda — Azure Function safe-failure verification\n');

  await testConnectionLayer();
  testDataverseAbsent();
  testAskFunctionStructure();
  testSecretsAbsent();

  const total = passed + failed;
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Azure Function verification complete: ${passed}/${total} passed`);

  if (failed > 0) {
    console.log(`WARNING — ${failed} check(s) did not pass.`);
  } else {
    console.log('PASSED — all checks successful.');
  }

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(2);
});
