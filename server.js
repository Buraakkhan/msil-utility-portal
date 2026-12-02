const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

loadEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT) || 3000;

const RESET_PASSWORD_URL =
  process.env.RESET_PASSWORD_URL ||
  'https://apiprd.developersinmarutisuzuki.in/partner/v1/common/Backoffice/auth/users/admin/set-password';
const RESET_API_KEY = process.env.RESET_API_KEY || process.env.X_API_KEY || '';
const DEFAULT_TEMP_PASSWORD = process.env.DEFAULT_TEMP_PASSWORD || 'WelcomeTemp@1234';

const ONBOARD_URL =
  process.env.ONBOARD_URL ||
  'https://apiprd.developersinmarutisuzuki.in/partnermgtext/v1/common/PartnerManagement/partner/bulk/register-dealer-agent';
const ONBOARD_API_KEY = process.env.ONBOARD_API_KEY || '';
const DEFAULT_APPLICATION_NAME = process.env.DEFAULT_APPLICATION_NAME || 'post-sales-followup';
const DEFAULT_AUTH_GROUP = process.env.DEFAULT_AUTH_GROUP || 'PSSF-NRM-QCE';
const DEFAULT_DEALER_TYPE = process.env.DEFAULT_DEALER_TYPE || 'S';

const EMP_DATA_URL =
  process.env.EMP_DATA_URL ||
  'https://apiprd.developersinmarutisuzuki.in/dms/v1/api/common/msil/dms/emp-data-by-mspin';
const EMP_DATA_PMC = process.env.EMP_DATA_PMC || '1';
const EMP_API_KEY = process.env.EMP_API_KEY || 'oFtR4zmDuXaEiQubXP0FG9cuhYhnRXBq5AxP1xOH';

const MYAPP_CHECK_URL =
  process.env.MYAPP_CHECK_URL ||
  'https://apiprd.developersinmarutisuzuki.in/loginviauserpass/v1/common/LoginViaUsernamePassword/partner/myApp-otp';
const MYAPP_API_KEY = process.env.MYAPP_API_KEY || RESET_API_KEY;

const TOKEN_REFRESH_BUFFER_MS = 60 * 1000;
const DEFAULT_TOKEN_TTL_MS = 50 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 20 * 1000;
const ACTIVITY_FILE = path.join(__dirname, 'activity.json');
const MAX_ACTIVITY_ITEMS = 100;

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function createTokenStore(config) {
  return {
    config,
    cache: {
      token: null,
      expiresAt: 0,
      fetchedAt: 0,
      cookies: '',
    },
    inFlightPromise: null,
  };
}

const tokenStores = {
  reset: createTokenStore({
    label: 'Reset Password',
    tokenUrl:
      process.env.RESET_TOKEN_URL ||
      process.env.TOKEN_URL ||
      'https://apiprd.developersinmarutisuzuki.in/auth/consumers/gettoken',
    clientId: process.env.RESET_CLIENT_ID || process.env.CLIENT_ID || '',
    clientSecret: process.env.RESET_CLIENT_SECRET || process.env.CLIENT_SECRET || '',
  }),
  onboard: createTokenStore({
    label: 'Onboard User',
    tokenUrl:
      process.env.ONBOARD_TOKEN_URL ||
      process.env.TOKEN_URL ||
      'https://apiprd.developersinmarutisuzuki.in/auth/consumers/gettoken',
    clientId: process.env.ONBOARD_CLIENT_ID || process.env.CLIENT_ID || '',
    clientSecret: process.env.ONBOARD_CLIENT_SECRET || process.env.CLIENT_SECRET || '',
  }),
};

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function decodeJwtPayload(token) {
  try {
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function extractTokenFromResponse(data) {
  if (!data) return null;
  if (typeof data === 'string') {
    const trimmed = data.trim();
    return trimmed.split('.').length === 3 ? trimmed : null;
  }
  if (typeof data !== 'object') return null;

  const candidateKeys = [
    'token',
    'access_token',
    'accessToken',
    'id_token',
    'idToken',
    'jwt',
    'Authorization',
    'authorization',
  ];

  for (const key of candidateKeys) {
    if (typeof data[key] === 'string' && data[key].trim()) {
      return data[key].trim();
    }
  }

  for (const nestedKey of ['data', 'result', 'body', 'payload']) {
    if (data[nestedKey] && typeof data[nestedKey] === 'object') {
      const found = extractTokenFromResponse(data[nestedKey]);
      if (found) return found;
    }
  }

  return null;
}

function extractExpiresAt(token, data) {
  const payload = decodeJwtPayload(token);
  if (payload && typeof payload.exp === 'number') {
    return payload.exp * 1000;
  }
  const expiresIn =
    (data && typeof data === 'object' && (data.expires_in || data.expiresIn || data.data?.expires_in || data.data?.expiresIn)) ||
    0;
  if (Number(expiresIn) > 0) {
    return Date.now() + Number(expiresIn) * 1000;
  }
  return Date.now() + DEFAULT_TOKEN_TTL_MS;
}

function isTokenValid(store) {
  return Boolean(store.cache.token && Date.now() + TOKEN_REFRESH_BUFFER_MS < store.cache.expiresAt);
}

function getTokenStatus(service) {
  const store = tokenStores[service];
  const now = Date.now();
  const hasToken = Boolean(store.cache.token);
  const expiresInMs = hasToken ? Math.max(0, store.cache.expiresAt - now) : 0;
  const valid = isTokenValid(store);
  const payload = hasToken ? decodeJwtPayload(store.cache.token) : null;

  return {
    service,
    hasToken,
    valid,
    expiresAt: hasToken ? store.cache.expiresAt : null,
    expiresInSeconds: Math.floor(expiresInMs / 1000),
    fetchedAt: store.cache.fetchedAt || null,
    email: payload?.email || null,
  };
}

function getAllTokenStatuses() {
  return {
    reset: getTokenStatus('reset'),
    onboard: getTokenStatus('onboard'),
  };
}

async function fetchNewToken(service) {
  const store = tokenStores[service];
  const { tokenUrl, clientId, clientSecret, label } = store.config;

  if (!clientId || !clientSecret) {
    throw new Error(`${label}: Client ID or Client Secret is not configured in .env`);
  }

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      clientId,
      clientSecret,
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = rawText;
  }

  if (!response.ok) {
    const errMsg =
      (parsed && typeof parsed === 'object' && (parsed.message || parsed.error || parsed.error_description)) ||
      rawText ||
      `HTTP ${response.status}`;
    throw new Error(`${label} token generation failed (${response.status}): ${errMsg}`);
  }

  const token = extractTokenFromResponse(parsed);
  if (!token) {
    throw new Error(`${label}: Token API responded successfully, but no token field was found.`);
  }

  const setCookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');

  store.cache = {
    token,
    expiresAt: extractExpiresAt(token, parsed),
    fetchedAt: Date.now(),
    cookies: cookieHeader,
  };

  return store.cache.token;
}

async function getValidToken(service, forceRefresh = false) {
  const store = tokenStores[service];
  if (!forceRefresh && isTokenValid(store)) {
    return { token: store.cache.token, cookies: store.cache.cookies, refreshed: false };
  }

  if (!store.inFlightPromise) {
    store.inFlightPromise = fetchNewToken(service).finally(() => {
      store.inFlightPromise = null;
    });
  }

  const token = await store.inFlightPromise;
  return { token, cookies: store.cache.cookies, refreshed: true };
}

async function callWithAutoTokenRetry(service, apiCallFn) {
  const store = tokenStores[service];
  let { token, cookies, refreshed } = await getValidToken(service, false);
  let result = await apiCallFn(token, cookies);

  if (result.status === 401 || result.status === 403) {
    store.cache.token = null;
    store.cache.expiresAt = 0;
    const fresh = await getValidToken(service, true);
    token = fresh.token;
    cookies = fresh.cookies;
    refreshed = true;
    result = await apiCallFn(token, cookies);
  }

  return { result, refreshed };
}

async function callResetPasswordApi(username, temporaryPassword, token, cookies) {
  const url = new URL(RESET_PASSWORD_URL);
  url.searchParams.set('temporaryPassword', temporaryPassword);
  url.searchParams.set('username', username);

  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': RESET_API_KEY,
    Authorization: token,
  };

  if (cookies) {
    headers.Cookie = cookies;
  }

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = rawText;
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvFromMspins(mspins, applicationName, authGroup, dealerType) {
  const header = 'ApplicationName,MSPIN,AuthGroup,DEALERTYPE:ATTR';
  const rows = mspins.map((mspin) =>
    [applicationName, mspin, authGroup, dealerType].map(escapeCsvCell).join(',')
  );
  return `${header}\r\n${rows.join('\r\n')}\r\n`;
}

async function callOnboardApi(csvContent, fileName, token, cookies) {
  const formData = new FormData();
  const blob = new Blob([csvContent], { type: 'text/csv' });
  formData.append('file', blob, fileName || 'Access_CXMS.csv');

  const headers = {
    'x-api-key': ONBOARD_API_KEY,
    Authorization: token,
  };

  if (cookies) {
    headers.Cookie = cookies;
  }

  const response = await fetch(ONBOARD_URL, {
    method: 'POST',
    headers,
    body: formData,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = rawText;
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

async function callEmployeeLookupApi(mspin) {
  const url = new URL(EMP_DATA_URL);
  url.searchParams.set('pmc', EMP_DATA_PMC);
  url.searchParams.set('mspin', mspin);

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  };
  if (EMP_API_KEY) {
    headers['x-api-key'] = EMP_API_KEY;
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = rawText;
  }

  return {
    ok: response.ok && !(data && typeof data === 'object' && data.error === true),
    status: response.status,
    data,
  };
}

async function callMyAppCheckApi(mspin) {
  const response = await fetch(MYAPP_CHECK_URL, {
    method: 'POST',
    headers: {
      'x-api-key': MYAPP_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ mspin }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = rawText;
  }

  return {
    ok: response.ok && !(data && typeof data === 'object' && data.error === true),
    status: response.status,
    data,
  };
}

function stringifyErrorValue(val) {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val)) {
    return val.map(stringifyErrorValue).filter(Boolean).join(', ');
  }
  if (typeof val === 'object') {
    const nested =
      val.errorMessage ||
      val.message ||
      val.msg ||
      val.error_description ||
      val.detail ||
      val.error;
    if (nested && nested !== val) {
      const str = stringifyErrorValue(nested);
      if (str) return str;
    }
    return JSON.stringify(val);
  }
  return String(val);
}

function extractMessage(data, ok, status, fallbackSuccess) {
  if (data && typeof data === 'object') {
    const candidate =
      data.message ||
      data.msg ||
      data.errorMessage ||
      data.errors ||
      data.error ||
      (typeof data.data === 'string' ? data.data : null) ||
      data.status;
    const str = stringifyErrorValue(candidate);
    if (str && str !== 'true' && str !== 'false') return str;
  }
  if (typeof data === 'string' && data.trim()) return data.trim();
  return ok ? fallbackSuccess : `Upstream API returned HTTP ${status}`;
}

function loadActivity() {
  try {
    if (!fs.existsSync(ACTIVITY_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(ACTIVITY_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let activityLog = loadActivity();

function saveActivity() {
  try {
    fs.writeFileSync(ACTIVITY_FILE, JSON.stringify(activityLog, null, 2), 'utf8');
  } catch (err) {
    console.error('[Activity Save Error]', err.message);
  }
}

function getClientLabel(req) {
  const raw = req.socket?.remoteAddress || '';
  const ip = raw.replace(/^::ffff:/, '');
  if (!ip || ip === '127.0.0.1' || ip === '::1') return 'Host (localhost)';
  return ip;
}

function recordActivity(req, entry) {
  const now = new Date();
  const item = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now.getTime(),
    time: `${now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`,
    by: getClientLabel(req),
    ...entry,
  };
  activityLog.unshift(item);
  if (activityLog.length > MAX_ACTIVITY_ITEMS) {
    activityLog = activityLog.slice(0, MAX_ACTIVITY_ITEMS);
  }
  saveActivity();
  return item;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Request body too large (max 5MB)'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/config') {
      return sendJson(res, 200, {
        defaultTempPassword: DEFAULT_TEMP_PASSWORD,
        defaultApplicationName: DEFAULT_APPLICATION_NAME,
        defaultAuthGroup: DEFAULT_AUTH_GROUP,
        defaultDealerType: DEFAULT_DEALER_TYPE,
      });
    }

    if (req.method === 'GET' && pathname === '/api/token/status') {
      const service = urlObj.searchParams.get('service');
      if (service) {
        if (!tokenStores[service]) {
          return sendJson(res, 400, { ok: false, message: `Unknown service: ${service}` });
        }
        return sendJson(res, 200, getTokenStatus(service));
      }
      return sendJson(res, 200, getAllTokenStatuses());
    }

    if (req.method === 'POST' && pathname === '/api/token/refresh') {
      const body = await readJsonBody(req);
      const service = String(body.service || urlObj.searchParams.get('service') || '').trim();
      if (!tokenStores[service]) {
        return sendJson(res, 400, {
          ok: false,
          message: 'Please specify a valid service ("reset" or "onboard").',
        });
      }
      await getValidToken(service, true);
      return sendJson(res, 200, {
        ok: true,
        service,
        message: `${tokenStores[service].config.label} token refreshed`,
        status: getTokenStatus(service),
        allStatuses: getAllTokenStatuses(),
      });
    }

    if (req.method === 'GET' && pathname === '/api/activity') {
      return sendJson(res, 200, { ok: true, items: activityLog });
    }

    if (req.method === 'DELETE' && pathname === '/api/activity') {
      activityLog = [];
      saveActivity();
      return sendJson(res, 200, { ok: true, items: [] });
    }

    if (req.method === 'GET' && pathname === '/api/employee') {
      const mspin = String(urlObj.searchParams.get('mspin') || '').trim();
      if (!mspin) {
        return sendJson(res, 400, { ok: false, message: 'MSPIN is required.' });
      }

      const result = await callEmployeeLookupApi(mspin);
      const emp = result.data && typeof result.data === 'object' ? result.data.data : null;
      const errMsg = extractMessage(result.data, result.ok, result.status, 'Employee details fetched.');

      if (result.ok && !emp) {
        recordActivity(req, {
          action: 'Lookup',
          mspins: mspin,
          details: 'No employee found',
          ok: false,
          status: 404,
          message: 'No employee found for this MSPIN.',
        });
        return sendJson(res, 404, {
          ok: false,
          status: 404,
          mspin,
          message: 'No employee found for this MSPIN.',
          data: result.data,
        });
      }

      const message = result.ok ? `${emp.mspin_user_name || 'Found'} (${emp.designation_code || '-'})` : errMsg;
      recordActivity(req, {
        action: 'Lookup',
        mspins: mspin,
        details: message,
        ok: result.ok,
        status: result.status,
        message,
      });

      return sendJson(res, result.ok ? 200 : result.status || 502, {
        ok: result.ok,
        status: result.status,
        mspin,
        employee: emp,
        message: result.ok ? 'Employee details fetched.' : errMsg,
        data: result.data,
      });
    }

    if (req.method === 'POST' && pathname === '/api/myapp-check') {
      const body = await readJsonBody(req);
      const mspin = String(body.mspin || '').trim();
      if (!mspin) {
        return sendJson(res, 400, { ok: false, message: 'MSPIN is required.' });
      }

      const result = await callMyAppCheckApi(mspin);
      const message = extractMessage(result.data, result.ok, result.status, 'MyApp login status checked.');
      recordActivity(req, {
        action: 'MyApp',
        mspins: mspin,
        details: message,
        ok: result.ok,
        status: result.status,
        message,
      });
      return sendJson(res, result.ok ? 200 : result.status || 502, {
        ok: result.ok,
        status: result.status,
        mspin,
        message,
        data: result.data,
      });
    }

    if (req.method === 'POST' && pathname === '/api/reset-password') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const temporaryPassword = String(body.temporaryPassword || DEFAULT_TEMP_PASSWORD).trim();

      if (!username) {
        return sendJson(res, 400, { ok: false, message: 'MSPIN / Username is required.' });
      }
      if (!temporaryPassword) {
        return sendJson(res, 400, { ok: false, message: 'Temporary password cannot be empty.' });
      }

      const { result, refreshed } = await callWithAutoTokenRetry('reset', (token, cookies) =>
        callResetPasswordApi(username, temporaryPassword, token, cookies)
      );
      const message = extractMessage(result.data, result.ok, result.status, 'Password reset successfully.');
      recordActivity(req, {
        action: 'Reset',
        mspins: username,
        details: temporaryPassword,
        ok: result.ok,
        status: result.status,
        message,
      });

      return sendJson(res, result.ok ? 200 : result.status || 502, {
        ok: result.ok,
        status: result.status,
        username,
        temporaryPassword,
        message,
        data: result.data,
        tokenRefreshed: refreshed,
        tokenStatus: getTokenStatus('reset'),
        allStatuses: getAllTokenStatuses(),
      });
    }

    if (req.method === 'POST' && pathname === '/api/onboard') {
      const body = await readJsonBody(req);
      let csvContent = '';
      const fileName = String(body.fileName || 'Access_CXMS.csv').trim() || 'Access_CXMS.csv';
      let mspinList = [];

      if (typeof body.csvContent === 'string' && body.csvContent.trim()) {
        csvContent = body.csvContent.trim() + '\r\n';
        const lines = csvContent.split(/\r?\n/).filter((l) => l.trim());
        if (lines.length < 2) {
          return sendJson(res, 400, {
            ok: false,
            message: 'Uploaded CSV must contain a header row and at least one data row.',
          });
        }
        mspinList = lines
          .slice(1)
          .map((l) => (l.split(',')[1] || '').replace(/^"|"$/g, '').trim())
          .filter(Boolean);
      } else {
        const rawMspins = Array.isArray(body.mspins)
          ? body.mspins
          : String(body.mspins || '')
              .split(/[\s,;]+/)
              .map((s) => s.trim());

        mspinList = [...new Set(rawMspins.filter(Boolean))];

        if (!mspinList.length) {
          return sendJson(res, 400, {
            ok: false,
            message: 'Please enter at least one MSPIN or upload a CSV file.',
          });
        }

        const applicationName = String(body.applicationName || DEFAULT_APPLICATION_NAME).trim();
        const authGroup = String(body.authGroup || DEFAULT_AUTH_GROUP).trim();
        const dealerType = String(body.dealerType || DEFAULT_DEALER_TYPE).trim();

        if (!applicationName || !authGroup || !dealerType) {
          return sendJson(res, 400, {
            ok: false,
            message: 'ApplicationName, AuthGroup, and DEALERTYPE:ATTR are required.',
          });
        }

        csvContent = buildCsvFromMspins(mspinList, applicationName, authGroup, dealerType);
      }

      const { result, refreshed } = await callWithAutoTokenRetry('onboard', (token, cookies) =>
        callOnboardApi(csvContent, fileName, token, cookies)
      );
      const message = extractMessage(result.data, result.ok, result.status, 'Onboarding request submitted successfully.');
      const mspinLabel = mspinList.length
        ? mspinList.slice(0, 2).join(', ') + (mspinList.length > 2 ? ` +${mspinList.length - 2}` : '')
        : fileName;
      recordActivity(req, {
        action: 'Onboard',
        mspins: mspinLabel,
        details: `${mspinList.length || 1} user(s)`,
        ok: result.ok,
        status: result.status,
        message,
      });

      return sendJson(res, result.ok ? 200 : result.status || 502, {
        ok: result.ok,
        status: result.status,
        message,
        data: result.data,
        count: mspinList.length,
        mspins: mspinList,
        fileName,
        csvPreview: csvContent,
        tokenRefreshed: refreshed,
        tokenStatus: getTokenStatus('onboard'),
        allStatuses: getAllTokenStatuses(),
      });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, {
        ok: false,
        message: `API endpoint not found: ${req.method} ${pathname}`,
      });
    }

    if (req.method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
  } catch (err) {
    console.error('[Server Error]', err);
    return sendJson(res, 500, {
      ok: false,
      message: err.message || 'Internal server error',
    });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`MSIL Backoffice Portal (Reset + Onboard) running:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  Network: http://${net.address}:${PORT} (${name})`);
      }
    }
  }
});
