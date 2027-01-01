export function getFrontendOrigins(
  value = [process.env.FRONTEND_URL, process.env.FRONTEND_ORIGIN].filter(Boolean).join(','),
) {
  const origins = ['http://localhost:5173'];
  if (!value.trim()) return origins;

  const configuredOrigins = value.split(',').map((entry) => {
    const configuredOrigin = entry.trim();
    let parsed;
    try {
      parsed = new URL(configuredOrigin);
    } catch {
      throw new Error('FRONTEND_URL and FRONTEND_ORIGIN must contain valid HTTP or HTTPS origins.');
    }

    if (
      !['http:', 'https:'].includes(parsed.protocol)
      || parsed.username
      || parsed.password
      || parsed.pathname !== '/'
      || parsed.search
      || parsed.hash
      || ![parsed.origin, `${parsed.origin}/`].includes(configuredOrigin)
    ) {
      throw new Error('FRONTEND_URL and FRONTEND_ORIGIN must contain valid HTTP or HTTPS origins without paths.');
    }

    return parsed.origin;
  });

  return [...new Set([...origins, ...configuredOrigins])];
}

export function isAllowedOrigin(origin, requestHost, allowedOrigins) {
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) return false;
  return allowedOrigins.includes(parsed.origin)
    || (typeof requestHost === 'string' && parsed.host.toLowerCase() === requestHost.toLowerCase());
}
