/**
 * Azure SQL connection pool (mssql).
 *
 * Uses the AZURE_SQL_CONNECTION_STRING app setting.
 * Managed Identity via `Authentication=Active Directory Managed Identity`
 * in the connection string is the recommended production path.
 *
 * Secrets must NEVER appear in client code or responses.
 */

const { ConnectionPool } = require('mssql');

let pool = null;

/**
 * Returns a connected mssql ConnectionPool.
 *
 * On first call the pool is created and connected. Subsequent calls return
 * the cached pool.  The caller is responsible for calling `pool.close()` on
 * shutdown (Azure Functions runtime handles this automatically for
 * singleton patterns).
 *
 * @throws {Error} When AZURE_SQL_CONNECTION_STRING is not configured or
 *                 connection fails.  Callers MUST catch this — persistence
 *                 failure must never break the answer response.
 */
async function getPool() {
  if (pool) {
    return pool;
  }

  const connectionString = process.env.AZURE_SQL_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error('AZURE_SQL_CONNECTION_STRING is not configured');
  }

  pool = new ConnectionPool(connectionString);
  await pool.connect();
  return pool;
}

module.exports = { getPool };
