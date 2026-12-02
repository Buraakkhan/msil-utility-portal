const ACTIVE_VIEW_KEY = 'msil_portal_active_view_v1';

const menuItems = document.querySelectorAll('.menu-item[data-view]');
const viewPanels = {
  reset: document.getElementById('view-reset'),
  onboard: document.getElementById('view-onboard'),
  employee: document.getElementById('view-employee'),
  myapp: document.getElementById('view-myapp'),
  history: document.getElementById('view-history'),
};

const tokenUi = {
  reset: {
    name: 'Reset Token',
    widget: document.getElementById('resetTokenWidget'),
    dot: document.getElementById('resetTokenDot'),
    label: document.getElementById('resetTokenLabel'),
    sub: document.getElementById('resetTokenSub'),
    btn: document.getElementById('refreshResetTokenBtn'),
    expiresAt: null,
  },
  onboard: {
    name: 'Onboard Token',
    widget: document.getElementById('onboardTokenWidget'),
    dot: document.getElementById('onboardTokenDot'),
    label: document.getElementById('onboardTokenLabel'),
    sub: document.getElementById('onboardTokenSub'),
    btn: document.getElementById('refreshOnboardTokenBtn'),
    expiresAt: null,
  },
};

// Reset Password elements
const resetForm = document.getElementById('resetForm');
const resetUsernameInput = document.getElementById('resetUsernameInput');
const tempPasswordInput = document.getElementById('tempPasswordInput');
const togglePwdBtn = document.getElementById('togglePwdBtn');
const resetDefaultPwdBtn = document.getElementById('resetDefaultPwdBtn');
const resetSubmitBtn = document.getElementById('resetSubmitBtn');
const resetResultBox = document.getElementById('resetResultBox');
const resetResultTitle = document.getElementById('resetResultTitle');
const resetResultMessage = document.getElementById('resetResultMessage');
const copyCredsBtn = document.getElementById('copyCredsBtn');
const resetRawDetails = document.getElementById('resetRawDetails');
const resetRawResponse = document.getElementById('resetRawResponse');

// Onboard elements
const tabMspin = document.getElementById('tabMspin');
const tabCsv = document.getElementById('tabCsv');
const mspinModePanel = document.getElementById('mspinModePanel');
const csvModePanel = document.getElementById('csvModePanel');
const onboardMspinInput = document.getElementById('onboardMspinInput');
const mspinCountBadge = document.getElementById('mspinCountBadge');
const appNameInput = document.getElementById('appNameInput');
const authGroupInput = document.getElementById('authGroupInput');
const dealerTypeInput = document.getElementById('dealerTypeInput');
const csvPreview = document.getElementById('csvPreview');
const resetOnboardDefaultsBtn = document.getElementById('resetOnboardDefaultsBtn');
const downloadCsvBtn = document.getElementById('downloadCsvBtn');
const dropzone = document.getElementById('dropzone');
const csvFileInput = document.getElementById('csvFileInput');
const uploadedPreviewBox = document.getElementById('uploadedPreviewBox');
const uploadedFileName = document.getElementById('uploadedFileName');
const uploadedCsvPreview = document.getElementById('uploadedCsvPreview');
const clearFileBtn = document.getElementById('clearFileBtn');
const onboardForm = document.getElementById('onboardForm');
const onboardSubmitBtn = document.getElementById('onboardSubmitBtn');
const onboardResultBox = document.getElementById('onboardResultBox');
const onboardResultTitle = document.getElementById('onboardResultTitle');
const onboardResultMessage = document.getElementById('onboardResultMessage');
const onboardRawDetails = document.getElementById('onboardRawDetails');
const onboardRawResponse = document.getElementById('onboardRawResponse');

// Employee Lookup elements
const employeeForm = document.getElementById('employeeForm');
const empMspinInput = document.getElementById('empMspinInput');
const empSubmitBtn = document.getElementById('empSubmitBtn');
const empErrorBox = document.getElementById('empErrorBox');
const empErrorTitle = document.getElementById('empErrorTitle');
const empErrorMessage = document.getElementById('empErrorMessage');
const empErrorDetails = document.getElementById('empErrorDetails');
const empErrorRaw = document.getElementById('empErrorRaw');
const empProfile = document.getElementById('empProfile');
const empName = document.getElementById('empName');
const empRole = document.getElementById('empRole');
const empContactGrid = document.getElementById('empContactGrid');
const empDealerGrid = document.getElementById('empDealerGrid');
const empRawResponse = document.getElementById('empRawResponse');
const empCopyBtn = document.getElementById('empCopyBtn');
const empGoResetBtn = document.getElementById('empGoResetBtn');
const empGoOnboardBtn = document.getElementById('empGoOnboardBtn');

let lastEmployee = null;

// MyApp Login Check elements
const myAppForm = document.getElementById('myAppForm');
const myAppMspinInput = document.getElementById('myAppMspinInput');
const myAppSubmitBtn = document.getElementById('myAppSubmitBtn');
const myAppResultBox = document.getElementById('myAppResultBox');
const myAppResultTitle = document.getElementById('myAppResultTitle');
const myAppResultMessage = document.getElementById('myAppResultMessage');
const myAppRawDetails = document.getElementById('myAppRawDetails');
const myAppRawResponse = document.getElementById('myAppRawResponse');

// History elements
const historyEmpty = document.getElementById('historyEmpty');
const historyTableWrap = document.getElementById('historyTableWrap');
const historyBody = document.getElementById('historyBody');
const refreshHistoryBtn = document.getElementById('refreshHistoryBtn');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

let lastSuccessCreds = null;
let onboardMode = 'mspin';
let uploadedFile = { name: '', content: '' };

let defaults = {
  tempPassword: 'WelcomeTemp@1234',
  applicationName: 'post-sales-followup',
  authGroup: 'PSSF-NRM-QCE',
  dealerType: 'S',
};

async function safeReadJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return {
      ok: false,
      status: res.status,
      message: text || `HTTP ${res.status}`,
    };
  }
}

async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) throw new Error('Clipboard copy failed');
}

function formatRemaining(seconds) {
  if (seconds <= 0) return 'Expired';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  return `${m}m ${s}s`;
}

function renderServiceTokenStatus(service, status) {
  const ui = tokenUi[service];
  if (!ui) return;

  ui.dot.className = 'dot';
  if (!status || !status.hasToken) {
    ui.expiresAt = null;
    ui.dot.classList.add('idle');
    ui.label.textContent = `${ui.name}: Ready`;
    ui.sub.textContent = 'Auto-generates on use';
    return;
  }

  ui.expiresAt = status.expiresAt;
  if (status.valid) {
    ui.dot.classList.add('active');
    ui.label.textContent = `${ui.name}: ${formatRemaining(status.expiresInSeconds)}`;
    ui.sub.textContent = status.email ? `${status.email} • Auto-renews` : 'Active & auto-renews';
  } else {
    ui.dot.classList.add('expired');
    ui.label.textContent = `${ui.name}: Expired`;
    ui.sub.textContent = 'Will auto-refresh on use';
  }
}

function renderAllTokenStatuses(allStatuses) {
  if (!allStatuses) return;
  if (allStatuses.reset) renderServiceTokenStatus('reset', allStatuses.reset);
  if (allStatuses.onboard) renderServiceTokenStatus('onboard', allStatuses.onboard);
}

async function fetchTokenStatus() {
  try {
    const res = await fetch('/api/token/status');
    const data = await res.json();
    renderAllTokenStatuses(data);
  } catch {
    Object.values(tokenUi).forEach((ui) => {
      ui.dot.className = 'dot expired';
      ui.label.textContent = `${ui.name}: Offline`;
      ui.sub.textContent = 'Check local Node server';
    });
  }
}

setInterval(() => {
  let needsSync = false;
  Object.values(tokenUi).forEach((ui) => {
    if (!ui.expiresAt) return;
    const remaining = Math.max(0, Math.floor((ui.expiresAt - Date.now()) / 1000));
    if (remaining > 60) {
      ui.label.textContent = `${ui.name}: ${formatRemaining(remaining)}`;
    } else if (remaining === 0) {
      needsSync = true;
    }
  });
  if (needsSync) fetchTokenStatus();
}, 1000);

async function loadConfig() {
  try {
    const res = await fetch('/api/config');
    const data = await safeReadJson(res);
    const prevTemp = defaults.tempPassword;
    defaults = {
      tempPassword: data.defaultTempPassword || defaults.tempPassword,
      applicationName: data.defaultApplicationName || defaults.applicationName,
      authGroup: data.defaultAuthGroup || defaults.authGroup,
      dealerType: data.defaultDealerType || defaults.dealerType,
    };
    if (document.activeElement !== tempPasswordInput && tempPasswordInput.value === prevTemp) {
      tempPasswordInput.value = defaults.tempPassword;
    }
    if (
      document.activeElement !== appNameInput &&
      document.activeElement !== authGroupInput &&
      document.activeElement !== dealerTypeInput
    ) {
      applyOnboardDefaults();
    }
  } catch {
    updateCsvPreview();
  }
}

async function refreshServiceToken(service) {
  const ui = tokenUi[service];
  if (!ui) return;

  ui.btn.disabled = true;
  ui.btn.textContent = 'Refreshing...';
  try {
    const res = await fetch('/api/token/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.message || 'Failed to refresh token');
    }
    renderServiceTokenStatus(service, data.status);
  } catch (err) {
    const showErr = service === 'onboard' ? showOnboardResult : showResetResult;
    showErr({
      ok: false,
      title: `${ui.name} Refresh Failed`,
      message: err.message,
      raw: err.message,
    });
  } finally {
    ui.btn.disabled = false;
    ui.btn.textContent = 'Refresh';
  }
}

tokenUi.reset.btn.addEventListener('click', () => refreshServiceToken('reset'));
tokenUi.onboard.btn.addEventListener('click', () => refreshServiceToken('onboard'));

// ---------------- Reset Password ----------------
togglePwdBtn.addEventListener('click', () => {
  const isPwd = tempPasswordInput.type === 'password';
  tempPasswordInput.type = isPwd ? 'text' : 'password';
  togglePwdBtn.textContent = isPwd ? 'Hide' : 'Show';
});

resetDefaultPwdBtn.addEventListener('click', () => {
  tempPasswordInput.value = defaults.tempPassword;
});

function showResetResult({ ok, title, message, raw, creds }) {
  resetResultBox.classList.remove('hidden', 'success', 'error');
  resetResultBox.classList.add(ok ? 'success' : 'error');
  resetResultTitle.textContent = title;
  resetResultMessage.textContent = message;

  if (creds) {
    lastSuccessCreds = creds;
    copyCredsBtn.classList.remove('hidden');
    copyCredsBtn.textContent = 'Copy Credentials';
  } else {
    lastSuccessCreds = null;
    copyCredsBtn.classList.add('hidden');
  }

  resetRawResponse.textContent = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
  resetRawDetails.open = !ok;
}

copyCredsBtn.addEventListener('click', async () => {
  if (!lastSuccessCreds) return;
  const text = `MSPIN: ${lastSuccessCreds.username}\nTemporary Password: ${lastSuccessCreds.temporaryPassword}`;
  try {
    await copyToClipboard(text);
    copyCredsBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyCredsBtn.textContent = 'Copy Credentials';
    }, 1800);
  } catch {
    copyCredsBtn.textContent = 'Copy failed';
  }
});

resetForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = resetUsernameInput.value.trim();
  const temporaryPassword = tempPasswordInput.value.trim();

  if (!username) {
    resetUsernameInput.focus();
    showResetResult({
      ok: false,
      title: 'Missing MSPIN',
      message: 'Please enter a valid MSPIN / Username.',
      raw: 'Validation error: username is required',
    });
    return;
  }

  resetSubmitBtn.disabled = true;
  resetSubmitBtn.querySelector('.btn-text').textContent = 'Resetting Password...';

  try {
    const res = await fetch('/api/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, temporaryPassword }),
    });
    const data = await safeReadJson(res);

    if (data.allStatuses) {
      renderAllTokenStatuses(data.allStatuses);
    } else if (data.tokenStatus) {
      renderServiceTokenStatus('reset', data.tokenStatus);
    } else {
      fetchTokenStatus();
    }

    const ok = Boolean(res.ok && data.ok);
    fetchHistory();

    if (ok) {
      showResetResult({
        ok: true,
        title: `Password Reset for ${username}`,
        message: `${data.message}${data.tokenRefreshed ? ' (Fresh token auto-generated)' : ''}`,
        raw: data.data ?? data,
        creds: { username, temporaryPassword },
      });
      resetUsernameInput.value = '';
      resetUsernameInput.focus();
    } else {
      showResetResult({
        ok: false,
        title: `Reset Failed (HTTP ${data.status || res.status})`,
        message: data.message || 'Upstream API returned an error.',
        raw: data.data ?? data,
      });
    }
  } catch (err) {
    showResetResult({
      ok: false,
      title: 'Request Error',
      message: err.message || 'Could not reach local server.',
      raw: err.message,
    });
  } finally {
    resetSubmitBtn.disabled = false;
    resetSubmitBtn.querySelector('.btn-text').textContent = 'Reset Password';
  }
});

// ---------------- Onboard User ----------------
function applyOnboardDefaults() {
  appNameInput.value = defaults.applicationName;
  authGroupInput.value = defaults.authGroup;
  dealerTypeInput.value = defaults.dealerType;
  updateCsvPreview();
}

function parseMspins(raw) {
  const list = String(raw || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(list)];
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvPreviewText() {
  const mspins = parseMspins(onboardMspinInput.value);
  const app = appNameInput.value.trim() || defaults.applicationName;
  const group = authGroupInput.value.trim() || defaults.authGroup;
  const dtype = dealerTypeInput.value.trim() || defaults.dealerType;

  const header = 'ApplicationName,MSPIN,AuthGroup,DEALERTYPE:ATTR';
  if (!mspins.length) {
    return `${header}\n${[app, '<MSPIN>', group, dtype].map(escapeCsvCell).join(',')}`;
  }
  const rows = mspins.map((m) => [app, m, group, dtype].map(escapeCsvCell).join(','));
  return `${header}\n${rows.join('\n')}`;
}

function updateCsvPreview() {
  const mspins = parseMspins(onboardMspinInput.value);
  mspinCountBadge.textContent = `${mspins.length} MSPIN${mspins.length === 1 ? '' : 's'}`;
  csvPreview.textContent = buildCsvPreviewText();
}

[onboardMspinInput, appNameInput, authGroupInput, dealerTypeInput].forEach((el) => {
  el.addEventListener('input', updateCsvPreview);
});

resetOnboardDefaultsBtn.addEventListener('click', applyOnboardDefaults);

downloadCsvBtn.addEventListener('click', () => {
  const mspins = parseMspins(onboardMspinInput.value);
  if (!mspins.length) {
    showOnboardResult({
      ok: false,
      title: 'Nothing to Download',
      message: 'Enter at least one MSPIN first.',
      raw: 'No MSPINs entered.',
    });
    return;
  }
  const blob = new Blob([buildCsvPreviewText() + '\r\n'], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Access_CXMS.csv';
  a.click();
  URL.revokeObjectURL(url);
});

function setOnboardMode(nextMode) {
  onboardMode = nextMode;
  tabMspin.classList.toggle('active', onboardMode === 'mspin');
  tabCsv.classList.toggle('active', onboardMode === 'csv');
  mspinModePanel.classList.toggle('hidden', onboardMode !== 'mspin');
  csvModePanel.classList.toggle('hidden', onboardMode !== 'csv');
}

tabMspin.addEventListener('click', () => setOnboardMode('mspin'));
tabCsv.addEventListener('click', () => setOnboardMode('csv'));

function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    uploadedFile = {
      name: file.name || 'Access_CXMS.csv',
      content: String(reader.result || ''),
    };
    uploadedFileName.textContent = uploadedFile.name;
    uploadedCsvPreview.textContent = uploadedFile.content.trim();
    uploadedPreviewBox.classList.remove('hidden');
  };
  reader.readAsText(file);
}

csvFileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});

dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));

dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});

clearFileBtn.addEventListener('click', () => {
  uploadedFile = { name: '', content: '' };
  csvFileInput.value = '';
  uploadedPreviewBox.classList.add('hidden');
});

function showOnboardResult({ ok, title, message, raw }) {
  onboardResultBox.classList.remove('hidden', 'success', 'error');
  onboardResultBox.classList.add(ok ? 'success' : 'error');
  onboardResultTitle.textContent = title;
  onboardResultMessage.textContent = message;
  onboardRawResponse.textContent = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
  onboardRawDetails.open = !ok;
}

onboardForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  let payload;
  if (onboardMode === 'csv') {
    if (!uploadedFile.content.trim()) {
      showOnboardResult({
        ok: false,
        title: 'No CSV Selected',
        message: 'Please select or drop a CSV file first.',
        raw: 'Validation error: CSV file required',
      });
      return;
    }
    payload = {
      csvContent: uploadedFile.content,
      fileName: uploadedFile.name || 'Access_CXMS.csv',
    };
  } else {
    const mspins = parseMspins(onboardMspinInput.value);
    if (!mspins.length) {
      onboardMspinInput.focus();
      showOnboardResult({
        ok: false,
        title: 'Missing MSPIN',
        message: 'Please enter at least one MSPIN.',
        raw: 'Validation error: MSPIN is required',
      });
      return;
    }
    payload = {
      mspins,
      applicationName: appNameInput.value.trim(),
      authGroup: authGroupInput.value.trim(),
      dealerType: dealerTypeInput.value.trim(),
    };
  }

  onboardSubmitBtn.disabled = true;
  onboardSubmitBtn.querySelector('.btn-text').textContent = 'Onboarding...';

  try {
    const res = await fetch('/api/onboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeReadJson(res);

    if (data.allStatuses) {
      renderAllTokenStatuses(data.allStatuses);
    } else if (data.tokenStatus) {
      renderServiceTokenStatus('onboard', data.tokenStatus);
    } else {
      fetchTokenStatus();
    }

    const ok = Boolean(res.ok && data.ok);
    fetchHistory();

    if (ok) {
      showOnboardResult({
        ok: true,
        title: `Onboard Submitted (${data.count || 1} user${data.count === 1 ? '' : 's'})`,
        message: `${data.message}${data.tokenRefreshed ? ' (Fresh token auto-generated)' : ''}`,
        raw: data.data ?? data,
      });
      if (onboardMode === 'mspin') {
        onboardMspinInput.value = '';
        updateCsvPreview();
      }
    } else {
      showOnboardResult({
        ok: false,
        title: `Onboard Failed (HTTP ${data.status || res.status})`,
        message: data.message || 'Upstream API returned an error.',
        raw: data.data ?? data,
      });
    }
  } catch (err) {
    showOnboardResult({
      ok: false,
      title: 'Request Error',
      message: err.message || 'Could not reach local server.',
      raw: err.message,
    });
  } finally {
    onboardSubmitBtn.disabled = false;
    onboardSubmitBtn.querySelector('.btn-text').textContent = 'Onboard User(s)';
  }
});

// ---------------- Employee Lookup ----------------
function renderKvGrid(container, entries) {
  container.innerHTML = '';
  for (const [label, value] of entries) {
    const item = document.createElement('div');
    item.className = 'kv-item';

    const lbl = document.createElement('div');
    lbl.className = 'kv-label';
    lbl.textContent = label;

    const val = document.createElement('div');
    val.className = 'kv-value';
    val.textContent = value !== null && value !== undefined && value !== '' ? String(value) : '-';

    item.append(lbl, val);
    container.appendChild(item);
  }
}

function renderEmployeeProfile(emp, raw) {
  lastEmployee = emp;
  empErrorBox.classList.add('hidden');
  empProfile.classList.remove('hidden');

  const fullName = emp.mspin_user_name || [emp.firstName, emp.lastName].filter(Boolean).join(' ') || '-';
  empName.textContent = `${fullName} (${emp.mspin || '-'})`;
  empRole.textContent = `Designation: ${emp.designation_desc || '-'}  |  Code: ${emp.designation_code || '-'}  |  Dept: ${emp.employeeDepartmentCode || '-'}`;

  renderKvGrid(empContactGrid, [
    ['MSPIN', emp.mspin],
    ['Employee Code', emp.employeeCode],
    ['Designation Desc', emp.designation_desc],
    ['Designation Code', emp.designation_code],
    ['Mobile', emp.mobile],
    ['Email', emp.email],
    ['Date of Birth', emp.dateOfBirth],
    ['Department', emp.employeeDepartmentCode],
  ]);

  renderKvGrid(empDealerGrid, [
    ['Dealer Name', emp.dealerName],
    ['Dealer Map Code', emp.dealerMapCode],
    ['Channel', emp.channelName ? `${emp.channelName} (${emp.channel || ''})` : emp.channel],
    ['Dealer Type', emp.dealerType],
    ['Location / Outlet', [emp.locationCode, emp.outletCode].filter(Boolean).join(' / ')],
    ['MUL / For Code', [emp.mulCode, emp.forCode].filter(Boolean).join(' / ')],
    ['Parent Group / Comp', [emp.parentGroup, emp.compFa].filter(Boolean).join(' / ')],
    ['City / State / Region', [emp.cityCode, emp.stateCode, emp.regionCd].filter(Boolean).join(' / ')],
  ]);

  empRawResponse.textContent = JSON.stringify(raw, null, 2);
}

employeeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mspin = empMspinInput.value.trim();
  if (!mspin) {
    empMspinInput.focus();
    empProfile.classList.add('hidden');
    empErrorBox.classList.remove('hidden');
    empErrorTitle.textContent = 'Missing MSPIN';
    empErrorMessage.textContent = 'Please enter an MSPIN to search.';
    empErrorRaw.textContent = 'Validation error: MSPIN is required';
    empErrorDetails.open = false;
    return;
  }

  empSubmitBtn.disabled = true;
  empSubmitBtn.querySelector('.btn-text').textContent = 'Searching...';

  try {
    const res = await fetch(`/api/employee?mspin=${encodeURIComponent(mspin)}`);
    const data = await safeReadJson(res);

    if (!res.ok || !data.ok || !data.employee) {
      empProfile.classList.add('hidden');
      empErrorBox.classList.remove('hidden');
      empErrorTitle.textContent = `Lookup Failed (HTTP ${data.status || res.status})`;
      empErrorMessage.textContent =
        typeof data.message === 'string'
          ? data.message
          : JSON.stringify(data.message || data.data || 'Could not find employee details.');
      empErrorRaw.textContent = JSON.stringify(data.data ?? data, null, 2);
      empErrorDetails.open = false;
      return;
    }

    renderEmployeeProfile(data.employee, data.data);
  } catch (err) {
    empProfile.classList.add('hidden');
    empErrorBox.classList.remove('hidden');
    empErrorTitle.textContent = 'Request Error';
    empErrorMessage.textContent = err.message || 'Could not reach local server.';
    empErrorRaw.textContent = err.message || 'Request error';
  } finally {
    empSubmitBtn.disabled = false;
    empSubmitBtn.querySelector('.btn-text').textContent = 'Search';
  }
});

empCopyBtn.addEventListener('click', async () => {
  if (!lastEmployee) return;
  const e = lastEmployee;
  const text = [
    `MSPIN: ${e.mspin || '-'}`,
    `Name: ${e.mspin_user_name || '-'}`,
    `Designation: ${e.designation_desc || '-'} (${e.designation_code || '-'})`,
    `Mobile: ${e.mobile || '-'}`,
    `Email: ${e.email || '-'}`,
    `Dealer: ${e.dealerName || '-'} (${e.dealerMapCode || '-'})`,
    `Channel: ${e.channelName || '-'} | Type: ${e.dealerType || '-'}`,
    `Location: ${e.locationCode || '-'} / ${e.outletCode || '-'} (${e.stateCode || '-'})`,
  ].join('\n');
  try {
    await copyToClipboard(text);
    empCopyBtn.textContent = 'Copied!';
    setTimeout(() => {
      empCopyBtn.textContent = 'Copy Details';
    }, 1800);
  } catch {
    empCopyBtn.textContent = 'Copy failed';
  }
});

empGoResetBtn.addEventListener('click', () => {
  if (!lastEmployee?.mspin) return;
  resetUsernameInput.value = lastEmployee.mspin;
  resetResultBox.classList.add('hidden');
  switchView('reset');
});

empGoOnboardBtn.addEventListener('click', () => {
  if (!lastEmployee?.mspin) return;
  setOnboardMode('mspin');
  onboardMspinInput.value = lastEmployee.mspin;
  onboardResultBox.classList.add('hidden');
  updateCsvPreview();
  switchView('onboard');
});

// ---------------- MyApp Login Check ----------------
function showMyAppResult({ ok, title, message, raw }) {
  myAppResultBox.classList.remove('hidden', 'success', 'error');
  myAppResultBox.classList.add(ok ? 'success' : 'error');
  myAppResultTitle.textContent = title;
  myAppResultMessage.textContent = message;
  myAppRawResponse.textContent = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
  myAppRawDetails.open = true;
}

myAppForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mspin = myAppMspinInput.value.trim();
  if (!mspin) {
    myAppMspinInput.focus();
    showMyAppResult({
      ok: false,
      title: 'Missing MSPIN',
      message: 'Please enter an MSPIN to check.',
      raw: 'Validation error: MSPIN is required',
    });
    return;
  }

  myAppSubmitBtn.disabled = true;
  myAppSubmitBtn.querySelector('.btn-text').textContent = 'Checking...';

  try {
    const res = await fetch('/api/myapp-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mspin }),
    });
    const data = await safeReadJson(res);
    const ok = Boolean(res.ok && data.ok);
    fetchHistory();

    showMyAppResult({
      ok,
      title: ok ? `MyApp Status for ${mspin}` : `Check Failed (HTTP ${data.status || res.status})`,
      message: data.message || (ok ? 'Response received.' : 'Upstream API returned an error.'),
      raw: data.data ?? data,
    });
  } catch (err) {
    showMyAppResult({
      ok: false,
      title: 'Request Error',
      message: err.message || 'Could not reach local server.',
      raw: err.message,
    });
  } finally {
    myAppSubmitBtn.disabled = false;
    myAppSubmitBtn.querySelector('.btn-text').textContent = 'Check Status';
  }
});

// ---------------- Activity History (Shared Server Log) ----------------
async function fetchHistory() {
  try {
    const res = await fetch('/api/activity');
    const data = await safeReadJson(res);
    if (res.ok && data.ok && Array.isArray(data.items)) {
      renderHistory(data.items);
    }
  } catch {
    // Ignore transient network errors
  }
}

function formatActivityDateTime(item) {
  if (item.timestamp) {
    const d = new Date(item.timestamp);
    if (!Number.isNaN(d.getTime())) {
      const datePart = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      return `${datePart}, ${timePart}`;
    }
  }
  return item.time || '-';
}

function renderHistory(items) {
  if (!items || !items.length) {
    historyEmpty.classList.remove('hidden');
    historyTableWrap.classList.add('hidden');
    historyBody.innerHTML = '';
    return;
  }

  historyEmpty.classList.add('hidden');
  historyTableWrap.classList.remove('hidden');
  historyBody.innerHTML = '';

  for (const item of items) {
    const tr = document.createElement('tr');

    const timeTd = document.createElement('td');
    timeTd.textContent = formatActivityDateTime(item);
    timeTd.style.whiteSpace = 'nowrap';

    const byTd = document.createElement('td');
    byTd.textContent = item.by || '-';
    byTd.style.color = 'var(--muted)';
    byTd.style.fontSize = '12px';

    const actionTd = document.createElement('td');
    const actionBadge = document.createElement('span');
    const actionClass =
      item.action === 'Reset'
        ? 'badge-reset'
        : item.action === 'MyApp'
          ? 'badge-myapp'
          : item.action === 'Lookup'
            ? 'badge-lookup'
            : 'badge-onboard';
    actionBadge.className = `badge ${actionClass}`;
    actionBadge.textContent = item.action;
    actionTd.appendChild(actionBadge);

    const mspinTd = document.createElement('td');
    mspinTd.textContent = item.mspins;
    mspinTd.style.fontWeight = '600';

    const detailsTd = document.createElement('td');
    detailsTd.textContent = item.details || '-';
    detailsTd.style.fontFamily = 'monospace';
    detailsTd.style.fontSize = '12px';

    const statusTd = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge ${item.ok ? 'badge-ok' : 'badge-err'}`;
    badge.textContent = item.ok ? 'Success' : `Failed (${item.status || 'Err'})`;
    badge.title = item.message || '';
    statusTd.appendChild(badge);

    tr.append(timeTd, byTd, actionTd, mspinTd, detailsTd, statusTd);
    historyBody.appendChild(tr);
  }
}

refreshHistoryBtn.addEventListener('click', fetchHistory);

clearHistoryBtn.addEventListener('click', async () => {
  try {
    await fetch('/api/activity', { method: 'DELETE' });
    renderHistory([]);
  } catch {
    // Ignore
  }
});

setInterval(() => {
  if (!viewPanels.history.classList.contains('hidden')) {
    fetchHistory();
  }
}, 5000);

function switchView(viewName) {
  const target = viewPanels[viewName] ? viewName : 'reset';
  menuItems.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === target);
  });
  Object.entries(viewPanels).forEach(([name, panel]) => {
    panel.classList.toggle('hidden', name !== target);
  });
  tokenUi.reset.widget.classList.toggle('hidden', target !== 'reset');
  tokenUi.onboard.widget.classList.toggle('hidden', target !== 'onboard');
  localStorage.setItem(ACTIVE_VIEW_KEY, target);

  if (target === 'reset') {
    resetUsernameInput.focus();
  } else if (target === 'onboard' && onboardMode === 'mspin') {
    onboardMspinInput.focus();
  } else if (target === 'employee') {
    empMspinInput.focus();
  } else if (target === 'myapp') {
    myAppMspinInput.focus();
  } else if (target === 'history') {
    fetchHistory();
  }
}

menuItems.forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

switchView(localStorage.getItem(ACTIVE_VIEW_KEY) || 'reset');
loadConfig();
fetchTokenStatus();
fetchHistory();
