export const originPatternForUrl = (rawUrl = '') => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) return '';
    return `${parsed.protocol}//${parsed.hostname}/*`;
  } catch {
    return '';
  }
};

const callPermissionsApi = (permissionsApi, method, query) => {
  const fn = permissionsApi?.[method];
  if (typeof fn !== 'function') return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(Boolean(value));
    };
    try {
      const result = fn.call(permissionsApi, query, (granted) => {
        if (globalThis.chrome?.runtime?.lastError) {
          finish(false);
          return;
        }
        finish(granted);
      });
      if (result && typeof result.then === 'function') {
        result.then(
          (granted) => finish(granted),
          () => finish(false)
        );
      }
    } catch {
      finish(false);
    }
  });
};

export const hasOriginPermission = async (rawUrl = '', permissionsApi = globalThis.chrome?.permissions) => {
  const pattern = originPatternForUrl(rawUrl);
  if (!pattern) return false;
  if (typeof permissionsApi?.contains !== 'function') return true;
  return callPermissionsApi(permissionsApi, 'contains', { origins: [pattern] });
};

export const requestOriginPermission = async (rawUrl = '', permissionsApi = globalThis.chrome?.permissions) => {
  const pattern = originPatternForUrl(rawUrl);
  if (!pattern) return false;
  if (typeof permissionsApi?.request !== 'function') return true;
  return callPermissionsApi(permissionsApi, 'request', { origins: [pattern] });
};

export const hasOriginsPermission = async (origins = [], permissionsApi = globalThis.chrome?.permissions) => {
  const list = Array.isArray(origins) ? origins.filter(Boolean) : [];
  if (!list.length) return false;
  if (typeof permissionsApi?.contains !== 'function') return false;
  return callPermissionsApi(permissionsApi, 'contains', { origins: list });
};
