/**
 * Build pg Client/Pool options from a Postgres connection string.
 *
 * pg-connection-string v2.9+ lets `sslmode` in the URL override an explicit
 * `ssl` option. Supabase's pooler certificate chain is not in Node's default
 * trust store, so a URL with `sslmode=require` fails with:
 *   self-signed certificate in certificate chain
 *
 * Strip `sslmode` from the URL and configure TLS explicitly instead:
 *   - disable                 -> no TLS
 *   - verify-ca / verify-full -> normal certificate verification
 *   - all other modes         -> encrypted TLS without chain verification
 */
export function pgOptionsFromConnectionString(connectionString) {
  if (!connectionString) {
    return { connectionString, ssl: false };
  }

  const queryIndex = connectionString.indexOf('?');
  const base = queryIndex === -1 ? connectionString : connectionString.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : connectionString.slice(queryIndex + 1);

  if (!query) {
    return { connectionString, ssl: { rejectUnauthorized: false } };
  }

  const params = new URLSearchParams(query);
  let sslmode = null;
  for (const key of [...params.keys()]) {
    if (key.toLowerCase() === 'sslmode') {
      sslmode = (params.get(key) || '').toLowerCase();
      params.delete(key);
    }
  }

  const remaining = params.toString();
  const cleaned = remaining ? `${base}?${remaining}` : base;

  let ssl;
  if (sslmode === 'disable') {
    ssl = false;
  } else if (sslmode === 'verify-full' || sslmode === 'verify-ca') {
    ssl = { rejectUnauthorized: true };
  } else {
    ssl = { rejectUnauthorized: false };
  }

  return { connectionString: cleaned, ssl };
}
