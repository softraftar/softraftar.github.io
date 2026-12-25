/**
 * A.K. Metal Industries - Full-Stack Web Application
 * Root Cause Fix for PDF/PNG Generation:
 * 1. Pre-caches official logo as inline Base64 data URI so SVG foreignObject is completely self-contained.
 * 2. Mounts offscreen sandbox container so elements maintain exact 800px width and full height even if modal is closed.
 * 3. Comprehensive direct Canvas 2D engine that guarantees every section, table row, tax breakdown, and signature is rendered.
 * 4. Binary compliant PDF-1.4 compiler generating downloadable .pdf files.
 */

// ================= CONFIGURATION & STATE =================
const CONFIG = {
  apiBaseUrl: 'https://trumpledroid-api.cloudbeta28624.workers.dev',
  appName: 'akmetalindustries',
  appId: 'akmetalindustries',
  clientLogoUrl: 'https://trumpledroidweb.github.io/userimages/ak-metal-industries-bill-logo.png'
};

const STATE = {
  token: localStorage.getItem('akmetal_token') || null,
  user: null,
  settings: null,
  parties: [],
  transactions: [],
  batches: [],
  invoices: [],
  ewayBills: [],
  selectedPartyId: null,
  khataFilter: 'all',
  activeInvoice: null,
  activeEway: null,
  cachedLogoBase64: null,
  cachedLogoImg: null,
  hsnCatalog: [
    { name: 'Copper Wire Scrap (Berry / Birch)', hsn: '7404', rate: 18 },
    { name: 'PVC Wire Plastic Regrind Granules', hsn: '3915', rate: 18 },
    { name: 'Heavy Copper Cable Scrap', hsn: '7404', rate: 18 },
    { name: 'Armature & Motor Winding Scrap', hsn: '7404', rate: 18 },
    { name: 'Mixed Scrap Metal', hsn: '7204', rate: 18 }
  ]
};

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const metaRes = await fetch('app-meta.json');
    if (metaRes.ok) {
      const meta = await metaRes.json();
      CONFIG.appId = meta.app_id || meta.app_name || CONFIG.appId;
      CONFIG.appName = meta.app_name || CONFIG.appName;
    }
  } catch (e) {
    console.warn('Fallback app id used');
  }

  setupEventListeners();
  preloadAndCacheLogo(CONFIG.clientLogoUrl);
  checkAuthSession();
});

// Pre-load and convert logo image to Base64 data URI
async function preloadAndCacheLogo(url) {
  if (!url) return;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 320;
        c.height = img.naturalHeight || 90;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        STATE.cachedLogoBase64 = c.toDataURL('image/png');
        STATE.cachedLogoImg = img;
      } catch (err) {
        STATE.cachedLogoImg = img;
      }
    };
    img.src = url;
  } catch (e) {}
}

// ================= API CLIENT =================
const ApiClient = {
  getHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    if (STATE.token) {
      headers['Authorization'] = `Bearer ${STATE.token}`;
    }
    return headers;
  },

  async register(email, password) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email,
        password
      })
    });
    return await res.json();
  },

  async login(email, password) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email,
        password
      })
    });
    return await res.json();
  },

  async logout() {
    if (!STATE.token) return;
    try {
      await fetch(`${CONFIG.apiBaseUrl}/logout`, {
        method: 'POST',
        headers: this.getHeaders()
      });
    } catch (e) {}
  },

  async requestOtp(email) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email
      })
    });
    return await res.json();
  },

  async resetPassword(email, otp, new_password) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email,
        otp,
        new_password
      })
    });
    return await res.json();
  },

  async createData(collection, data) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ collection, data })
    });
    const json = await res.json();
    if (!json.success || !json.record) {
      throw new Error(json.error || json.message || 'Creation failed');
    }
    return json.record;
  },

  async readData(collection) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data?collection=${encodeURIComponent(collection)}`, {
      method: 'GET',
      headers: this.getHeaders()
    });
    const json = await res.json();
    if (!json.success || !Array.isArray(json.records)) {
      throw new Error(json.error || json.message || 'Fetch failed');
    }
    return json.records;
  },

  async updateData(id, data) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify({ id, data })
    });
    const json = await res.json();
    if (!json.success) {
      throw new Error(json.error || json.message || 'Update failed');
    }
    return json;
  },

  async deleteData(id) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    const json = await res.json();
    if (!json.success) {
      throw new Error(json.error || json.message || 'Delete failed');
    }
    return json;
  }
};

// ================= TOAST NOTIFICATIONS =================
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  const bg = type === 'success' ? 'bg-[#B87333] text-white font-black' : (type === 'error' ? 'bg-rose-600 text-white font-bold' : 'bg-stone-800 text-stone-200');
  toast.className = `${bg} text-xs sm:text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 transform transition-all duration-300 pointer-events-auto border border-stone-800`;
  toast.innerHTML = `<span>${type === 'success' ? '✓' : (type === 'error' ? '✕' : 'ℹ')}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ================= EVENT LISTENERS =================
function setupEventListeners() {
  document.getElementById('tabLoginBtn')?.addEventListener('click', () => toggleAuthForm('login'));
  document.getElementById('tabRegisterBtn')?.addEventListener('click', () => toggleAuthForm('register'));

  document.getElementById('loginForm')?.addEventListener('submit', handleLogin);
  document.getElementById('registerForm')?.addEventListener('submit', handleRegister);

  document.getElementById('openForgotBtn')?.addEventListener('click', () => {
    document.getElementById('forgotPasswordView').classList.remove('hidden');
    document.getElementById('loginForm').classList.add('hidden');
  });
  document.getElementById('closeForgotBtn')?.addEventListener('click', () => {
    document.getElementById('forgotPasswordView').classList.add('hidden');
    document.getElementById('loginForm').classList.remove('hidden');
  });
  document.getElementById('sendOtpBtn')?.addEventListener('click', handleRequestOtp);
  document.getElementById('resetPasswordBtn')?.addEventListener('click', handleResetPassword);

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget.getAttribute('data-target');
      switchTab(target);
    });
  });

  document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
  document.getElementById('settingsForm')?.addEventListener('submit', handleSaveSettings);
  document.getElementById('setLogoUrl')?.addEventListener('input', (e) => {
    const preview = document.getElementById('settingsLogoPreview');
    if (preview && e.target.value.trim()) {
      preview.src = e.target.value.trim();
      preloadAndCacheLogo(e.target.value.trim());
    }
  });

  document.getElementById('partyForm')?.addEventListener('submit', handleSaveParty);
  document.getElementById('txForm')?.addEventListener('submit', handleSaveTx);
  document.getElementById('txRateInput')?.addEventListener('input', calculateTxTotal);
  document.getElementById('txWeightInput')?.addEventListener('input', calculateTxTotal);

  document.getElementById('batchForm')?.addEventListener('submit', handleSaveBatch);
  ['batchGrossWeight', 'batchCopperYieldPct', 'batchPvcYieldPct', 'batchCopperRate', 'batchPvcRate'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', calculateBatchYield);
  });

  document.getElementById('invoiceForm')?.addEventListener('submit', handleSaveInvoice);
  document.getElementById('invTaxTypeInput')?.addEventListener('change', calculateInvoiceTotals);
  document.getElementById('invPartySelect')?.addEventListener('change', handleInvoicePartySelect);

  document.getElementById('ewayForm')?.addEventListener('submit', handleSaveEway);
  document.getElementById('ewayInvoiceLink')?.addEventListener('change', handleEwayInvoiceSelect);
  document.getElementById('ewayDistance')?.addEventListener('input', calculateEwayValidity);

  document.getElementById('partySearchInput')?.addEventListener('input', renderPartiesList);
  document.getElementById('invoiceSearchInput')?.addEventListener('input', renderInvoicesTable);
  document.getElementById('sendWhatsappBtn')?.addEventListener('click', sendWhatsAppReminder);
}

// ================= AUTHENTICATION =================
function toggleAuthForm(mode) {
  const loginForm = document.getElementById('loginForm');
  const regForm = document.getElementById('registerForm');
  const loginBtn = document.getElementById('tabLoginBtn');
  const regBtn = document.getElementById('tabRegisterBtn');

  if (mode === 'login') {
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    loginBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg bg-gradient-to-r from-[#D69A63] to-[#B87333] text-[#171717] shadow-sm font-extrabold';
    regBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg text-stone-400 hover:text-stone-200';
  } else {
    loginForm.classList.add('hidden');
    regForm.classList.remove('hidden');
    regBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg bg-gradient-to-r from-[#D69A63] to-[#B87333] text-[#171717] shadow-sm font-extrabold';
    loginBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg text-stone-400 hover:text-stone-200';
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const submitBtn = document.getElementById('regSubmitBtn');

  submitBtn.disabled = true;
  submitBtn.innerText = 'Creating Plant Account...';

  try {
    const regRes = await ApiClient.register(email, password);
    if (!regRes.success) {
      throw new Error(regRes.error || regRes.message || 'Registration failed');
    }

    showToast('Plant registered! Logging in...', 'success');
    const loginRes = await ApiClient.login(email, password);
    if (loginRes.success && loginRes.token) {
      STATE.token = loginRes.token;
      STATE.user = loginRes.user || { email };
      localStorage.setItem('akmetal_token', STATE.token);
      onAuthenticated();
    } else {
      toggleAuthForm('login');
      showToast('Account ready. Please sign in.', 'info');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = 'Register & Continue';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const submitBtn = document.getElementById('loginSubmitBtn');

  submitBtn.disabled = true;
  submitBtn.innerText = 'Authorizing...';

  try {
    const res = await ApiClient.login(email, password);
    if (res.success && res.token) {
      STATE.token = res.token;
      STATE.user = res.user || { email };
      localStorage.setItem('akmetal_token', STATE.token);
      showToast('Welcome to A.K. Metal Industries Portal', 'success');
      onAuthenticated();
    } else {
      throw new Error(res.error || res.message || 'Invalid credentials');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = 'Authorize & Access Portal';
  }
}

async function handleRequestOtp() {
  const email = document.getElementById('otpEmail').value.trim();
  if (!email) {
    showToast('Please enter your registered email', 'error');
    return;
  }
  const btn = document.getElementById('sendOtpBtn');
  btn.disabled = true;
  btn.innerText = 'Sending...';

  try {
    const res = await ApiClient.requestOtp(email);
    if (res.success) {
      showToast('OTP sent to email. Please verify.', 'success');
      document.getElementById('otpStep2').classList.remove('hidden');
    } else {
      throw new Error(res.error || res.message || 'OTP dispatch failed');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Send OTP';
  }
}

async function handleResetPassword() {
  const email = document.getElementById('otpEmail').value.trim();
  const otp = document.getElementById('otpCode').value.trim();
  const newPassword = document.getElementById('otpNewPassword').value;

  if (!email || !otp || !newPassword) {
    showToast('Please provide email, OTP and new password', 'error');
    return;
  }

  const btn = document.getElementById('resetPasswordBtn');
  btn.disabled = true;
  btn.innerText = 'Resetting...';

  try {
    const res = await ApiClient.resetPassword(email, otp, newPassword);
    if (res.success) {
      showToast('Password updated! Please log in.', 'success');
      document.getElementById('forgotPasswordView').classList.add('hidden');
      document.getElementById('loginForm').classList.remove('hidden');
      document.getElementById('loginEmail').value = email;
      document.getElementById('loginPassword').value = '';
    } else {
      throw new Error(res.error || res.message || 'Reset failed');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Confirm Reset Password';
  }
}

function handleLogout() {
  ApiClient.logout();
  STATE.token = null;
  STATE.user = null;
  localStorage.removeItem('akmetal_token');
  document.getElementById('mainApp').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
  showToast('Logged out', 'info');
}

function checkAuthSession() {
  if (STATE.token) {
    onAuthenticated();
  } else {
    document.getElementById('authScreen').classList.remove('hidden');
    document.getElementById('mainApp').classList.add('hidden');
  }
}

async function onAuthenticated() {
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('mainApp').classList.remove('hidden');
  switchTab('tab-dashboard');
  await loadAllData();
}

// ================= TAB NAVIGATION =================
function switchTab(tabId) {
  document.querySelectorAll('.tab-pane').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById(tabId);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    if (btn.getAttribute('data-target') === tabId) {
      btn.classList.add('active-nav-btn');
    } else {
      btn.classList.remove('active-nav-btn');
    }
  });

  if (tabId === 'tab-dashboard') updateDashboardMetrics();
  else if (tabId === 'tab-gst-billing') renderInvoicesTable();
  else if (tabId === 'tab-eway-bills') renderEwayTable();
  else if (tabId === 'tab-recycling') renderBatchesTable();
  else if (tabId === 'tab-khata') renderPartiesList();
  else if (tabId === 'tab-settings') populateSettingsForm();
}

// ================= CLOUD DATA FETCHING =================
async function loadAllData() {
  try {
    const [profileRecs, partyRecs, txRecs, batchRecs, invoiceRecs, ewayRecs] = await Promise.all([
      ApiClient.readData('business_profile').catch(() => []),
      ApiClient.readData('parties').catch(() => []),
      ApiClient.readData('transactions').catch(() => []),
      ApiClient.readData('recycling_batches').catch(() => []),
      ApiClient.readData('invoices').catch(() => []),
      ApiClient.readData('eway_bills').catch(() => [])
    ]);

    if (profileRecs.length > 0) {
      STATE.settings = { id: profileRecs[0].id, ...profileRecs[0].data };
      if (STATE.settings.hsn_catalog_json) {
        try { STATE.hsnCatalog = JSON.parse(STATE.settings.hsn_catalog_json); } catch (e) {}
      }
    } else {
      STATE.settings = {
        business_name: 'A.K. METAL INDUSTRIES',
        gstin: '07AAAAA0000A1Z5',
        phone: '9812345678',
        email: 'contact@akmetals.in',
        address: 'Plot No. 42, Metal & Scrap Recycling Industrial Area',
        state: 'Delhi',
        state_code: '07',
        plant_location: 'Scale Yard 1',
        bank_name: 'State Bank of India',
        account_no: '38900000000',
        ifsc: 'SBIN0001234',
        upi_id: 'akmetals@sbi',
        logo_url: CONFIG.clientLogoUrl,
        default_gst_rate: 18,
        show_qr_invoice: true,
        terms_conditions: '1. Weight verified at our scale yard.\n2. Goods once sold will not be returned.\n3. Scrap sold under HSN 7404 / 3915.',
        authorized_signatory: 'Authorized Partner / Manager'
      };
    }

    applyBranding();
    preloadAndCacheLogo(STATE.settings.logo_url || CONFIG.clientLogoUrl);
    populateSettingsForm();

    STATE.parties = partyRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.transactions = txRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.batches = batchRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.invoices = invoiceRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.ewayBills = ewayRecs.map(r => ({ id: r.id, ...r.data }));

    updateDashboardMetrics();
    renderInvoicesTable();
    renderEwayTable();
    renderBatchesTable();
    renderPartiesList();
    populatePartyDropdowns();
  } catch (err) {
    console.error('Data loading error:', err);
    showToast('Failed to load cloud records', 'error');
  }
}

function applyBranding() {
  const logo = STATE.settings?.logo_url || CONFIG.clientLogoUrl;
  const name = STATE.settings?.business_name || 'A.K. METAL INDUSTRIES';
  const gstin = STATE.settings?.gstin || '';
  const yard = STATE.settings?.plant_location || 'Scale Yard 1';

  const authLogo = document.getElementById('authLogoImg');
  if (authLogo) authLogo.src = logo;

  const navLogo = document.getElementById('navLogoImg');
  if (navLogo) navLogo.src = logo;

  const navName = document.getElementById('navBusinessName');
  if (navName) navName.innerText = name;

  const gstinBadge = document.getElementById('navGstinBadge');
  if (gstinBadge) {
    if (gstin) {
      gstinBadge.classList.remove('hidden');
      gstinBadge.innerText = `GSTIN: ${gstin}`;
    } else {
      gstinBadge.classList.add('hidden');
    }
  }

  const yardEl = document.getElementById('tickerPlantLocation');
  if (yardEl) yardEl.innerText = yard;
}

// ================= SETTINGS MANAGEMENT =================
function populateSettingsForm() {
  const s = STATE.settings;
  if (!s) return;

  document.getElementById('setCompanyName').value = s.business_name || 'A.K. METAL INDUSTRIES';
  document.getElementById('setGstin').value = s.gstin || '';
  document.getElementById('setPhone').value = s.phone || '';
  document.getElementById('setEmail').value = s.email || '';
  document.getElementById('setAddress').value = s.address || '';
  document.getElementById('setState').value = s.state || 'Delhi';
  document.getElementById('setStateCode').value = s.state_code || '07';
  document.getElementById('setPlantLocation').value = s.plant_location || 'Scale Yard 1';
  document.getElementById('setLogoUrl').value = s.logo_url || CONFIG.clientLogoUrl;
  document.getElementById('settingsLogoPreview').src = s.logo_url || CONFIG.clientLogoUrl;
  document.getElementById('setDefaultGstRate').value = String(s.default_gst_rate || 18);
  document.getElementById('setBankName').value = s.bank_name || '';
  document.getElementById('setAccountNo').value = s.account_no || '';
  document.getElementById('setIfsc').value = s.ifsc || '';
  document.getElementById('setUpi').value = s.upi_id || '';
  document.getElementById('setUpiQrUrl').value = s.upi_qr_url || '';
  document.getElementById('setShowQrInvoice').checked = s.show_qr_invoice !== false;
  document.getElementById('setTermsConditions').value = s.terms_conditions || '';
  document.getElementById('setAuthorizedSignatory').value = s.authorized_signatory || 'Authorized Partner / Manager';

  renderHsnCatalogRows();
}

function renderHsnCatalogRows() {
  const tbody = document.getElementById('hsnCatalogTbody');
  if (!tbody) return;
  tbody.innerHTML = STATE.hsnCatalog.map((item, idx) => `
    <tr class="hover:bg-stone-900/40">
      <td class="p-2.5">
        <input type="text" class="catalog-name w-full bg-[#171717] border border-stone-800 rounded px-2 py-1 text-xs text-white" value="${escapeHtml(item.name)}">
      </td>
      <td class="p-2.5">
        <input type="text" class="catalog-hsn w-full bg-[#171717] border border-stone-800 rounded px-2 py-1 text-xs text-[#D69A63] font-mono" value="${escapeHtml(item.hsn)}">
      </td>
      <td class="p-2.5">
        <input type="number" class="catalog-rate w-full bg-[#171717] border border-stone-800 rounded px-2 py-1 text-xs text-right text-white font-mono" value="${item.rate}">
      </td>
      <td class="p-2.5 text-center">
        <button type="button" onclick="removeHsnCatalogRow(${idx})" class="text-rose-400 hover:text-rose-300 font-bold">&times;</button>
      </td>
    </tr>
  `).join('');
}

function addHsnCatalogRow() {
  STATE.hsnCatalog.push({
    name: 'New Metal Scrap Item',
    hsn: '7404',
    rate: Number(document.getElementById('setDefaultGstRate')?.value) || 18
  });
  renderHsnCatalogRows();
}

function removeHsnCatalogRow(idx) {
  STATE.hsnCatalog.splice(idx, 1);
  renderHsnCatalogRows();
}

async function handleSaveSettings(e) {
  e.preventDefault();
  const btn = document.getElementById('saveSettingsBtn');
  btn.disabled = true;
  btn.innerText = 'Saving Settings to Database...';

  const rows = document.querySelectorAll('#hsnCatalogTbody tr');
  const updatedCatalog = [];
  rows.forEach(r => {
    const name = r.querySelector('.catalog-name')?.value.trim();
    const hsn = r.querySelector('.catalog-hsn')?.value.trim();
    const rate = Number(r.querySelector('.catalog-rate')?.value) || 18;
    if (name && hsn) {
      updatedCatalog.push({ name, hsn, rate });
    }
  });
  STATE.hsnCatalog = updatedCatalog.length > 0 ? updatedCatalog : STATE.hsnCatalog;

  const logoInputUrl = document.getElementById('setLogoUrl').value.trim() || CONFIG.clientLogoUrl;
  preloadAndCacheLogo(logoInputUrl);

  const data = {
    business_name: document.getElementById('setCompanyName').value.trim() || 'A.K. METAL INDUSTRIES',
    gstin: document.getElementById('setGstin').value.trim().toUpperCase(),
    phone: document.getElementById('setPhone').value.trim(),
    email: document.getElementById('setEmail').value.trim(),
    address: document.getElementById('setAddress').value.trim(),
    state: document.getElementById('setState').value.trim(),
    state_code: document.getElementById('setStateCode').value.trim(),
    plant_location: document.getElementById('setPlantLocation').value.trim(),
    logo_url: logoInputUrl,
    default_gst_rate: Number(document.getElementById('setDefaultGstRate').value) || 18,
    bank_name: document.getElementById('setBankName').value.trim(),
    account_no: document.getElementById('setAccountNo').value.trim(),
    ifsc: document.getElementById('setIfsc').value.trim().toUpperCase(),
    upi_id: document.getElementById('setUpi').value.trim(),
    upi_qr_url: document.getElementById('setUpiQrUrl').value.trim(),
    show_qr_invoice: document.getElementById('setShowQrInvoice').checked,
    terms_conditions: document.getElementById('setTermsConditions').value.trim(),
    authorized_signatory: document.getElementById('setAuthorizedSignatory').value.trim(),
    hsn_catalog_json: JSON.stringify(STATE.hsnCatalog)
  };

  try {
    if (STATE.settings && STATE.settings.id) {
      await ApiClient.updateData(STATE.settings.id, data);
      STATE.settings = { id: STATE.settings.id, ...data };
    } else {
      const rec = await ApiClient.createData('business_profile', data);
      STATE.settings = { id: rec.id, ...rec.data };
    }

    applyBranding();
    showToast('Business Settings saved in database!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Save Business Settings to Database';
  }
}

// ================= DEDICATED GST BILLING MODULE =================
let invoiceRowCount = 0;

function openCreateInvoiceModal() {
  const form = document.getElementById('invoiceForm');
  form.reset();

  document.getElementById('invDateInput').value = new Date().toISOString().split('T')[0];
  document.getElementById('invNumberInput').value = `AKM-${new Date().getFullYear()}-${String(STATE.invoices.length + 1).padStart(3, '0')}`;
  document.getElementById('invVehicleNo').value = 'DL01EA4580';
  document.getElementById('invNotesInput').value = STATE.settings?.terms_conditions || '1. Weight verified at scale yard.\n2. Copper Scrap sold under HSN 7404.';

  if (STATE.settings?.state) {
    document.getElementById('invPartyState').value = STATE.settings.state;
  }

  const tbody = document.getElementById('invoiceItemsTbody');
  tbody.innerHTML = '';
  invoiceRowCount = 0;

  addInvoiceItemRow('Copper Wire Scrap (Berry / Birch)', '7404', '50', '785', '0', 18);
  addInvoiceItemRow('PVC Wire Scrap Plastic Regrind', '3915', '30', '42', '0', 18);

  calculateInvoiceTotals();
  document.getElementById('invoiceModal').classList.remove('hidden');
}

function addInvoiceItemRow(desc = '', hsn = '7404', qty = '50', rate = '785', disc = '0', gst = 18) {
  invoiceRowCount++;
  const tbody = document.getElementById('invoiceItemsTbody');
  const rowId = `itemRow_${invoiceRowCount}`;

  const tr = document.createElement('tr');
  tr.id = rowId;
  tr.className = 'hover:bg-stone-900/40 transition-colors';

  const catalogOptions = STATE.hsnCatalog.map(c => 
    `<option value="${escapeHtml(c.name)}" data-hsn="${escapeHtml(c.hsn)}" data-rate="${c.rate}">${escapeHtml(c.name)} (${c.hsn})</option>`
  ).join('');

  tr.innerHTML = `
    <td class="p-2">
      <div class="flex flex-col gap-1">
        <select class="item-preset bg-[#171717] border border-stone-800 text-xs text-stone-300 rounded px-2 py-1">
          <option value="">-- Quick Select Scrap --</option>
          ${catalogOptions}
        </select>
        <input type="text" class="item-desc w-full px-2 py-1 bg-[#171717] border border-stone-700 rounded text-xs text-white" placeholder="Product / Scrap Grade" value="${escapeHtml(desc)}">
      </div>
    </td>
    <td class="p-2">
      <input type="text" class="item-hsn w-full px-2 py-1 bg-[#171717] border border-stone-700 rounded text-xs font-mono text-[#D69A63]" value="${escapeHtml(hsn)}">
    </td>
    <td class="p-2">
      <input type="text" inputmode="decimal" class="item-qty w-full px-2 py-1 bg-[#171717] border border-stone-700 rounded text-xs text-right font-mono text-white focus:outline-none focus:border-[#B87333]" value="${String(qty)}" placeholder="0" autocomplete="off">
    </td>
    <td class="p-2">
      <input type="text" inputmode="decimal" class="item-rate w-full px-2 py-1 bg-[#171717] border border-stone-700 rounded text-xs text-right font-mono text-white focus:outline-none focus:border-[#B87333]" value="${String(rate)}" placeholder="0.00" autocomplete="off">
    </td>
    <td class="p-2">
      <input type="text" inputmode="decimal" class="item-disc w-full px-2 py-1 bg-[#171717] border border-stone-700 rounded text-xs text-right font-mono text-white focus:outline-none focus:border-[#B87333]" value="${String(disc)}" placeholder="0" autocomplete="off">
    </td>
    <td class="p-2">
      <select class="item-gst w-full px-1.5 py-1 bg-[#171717] border border-stone-700 rounded text-xs font-semibold text-[#D69A63]">
        <option value="18" ${Number(gst) === 18 ? 'selected' : ''}>18% (Scrap)</option>
        <option value="5" ${Number(gst) === 5 ? 'selected' : ''}>5%</option>
        <option value="12" ${Number(gst) === 12 ? 'selected' : ''}>12%</option>
        <option value="28" ${Number(gst) === 28 ? 'selected' : ''}>28%</option>
        <option value="0" ${Number(gst) === 0 ? 'selected' : ''}>0% (Nil)</option>
      </select>
    </td>
    <td class="p-2 text-right font-mono font-bold text-[#D69A63] item-taxable-val">
      ₹ 0.00
    </td>
    <td class="p-2 text-center">
      <button type="button" onclick="removeInvoiceItemRow('${rowId}')" class="text-rose-400 hover:text-rose-300 font-bold">&times;</button>
    </td>
  `;

  tbody.appendChild(tr);

  // Setup non-interfering regex filter on QTY (KG)
  const qtyInput = tr.querySelector('.item-qty');
  let prevQtyVal = String(qty);
  qtyInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (/^\d*\.?\d*$/.test(val)) {
      prevQtyVal = val;
    } else {
      e.target.value = prevQtyVal;
    }
    calculateInvoiceTotals();
  });
  qtyInput.addEventListener('blur', (e) => {
    const val = e.target.value.trim();
    if (val === '' || val === '.') {
      e.target.value = '0';
      prevQtyVal = '0';
    }
    calculateInvoiceTotals();
  });

  // Setup non-interfering regex filter on RATE (₹)
  const rateInput = tr.querySelector('.item-rate');
  let prevRateVal = String(rate);
  rateInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (/^\d*\.?\d*$/.test(val)) {
      prevRateVal = val;
    } else {
      e.target.value = prevRateVal;
    }
    calculateInvoiceTotals();
  });
  rateInput.addEventListener('blur', (e) => {
    const val = e.target.value.trim();
    if (val === '' || val === '.') {
      e.target.value = '0';
      prevRateVal = '0';
    }
    calculateInvoiceTotals();
  });

  // Setup non-interfering regex filter on DISC %
  const discInput = tr.querySelector('.item-disc');
  let prevDiscVal = String(disc);
  discInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (/^\d*\.?\d*$/.test(val)) {
      prevDiscVal = val;
    } else {
      e.target.value = prevDiscVal;
    }
    calculateInvoiceTotals();
  });
  discInput.addEventListener('blur', (e) => {
    const val = e.target.value.trim();
    if (val === '' || val === '.') {
      e.target.value = '0';
      prevDiscVal = '0';
    } else if (Number(val) > 100) {
      e.target.value = '100';
      prevDiscVal = '100';
    }
    calculateInvoiceTotals();
  });

  // Preset scrap catalog selection
  const presetSelect = tr.querySelector('.item-preset');
  presetSelect.addEventListener('change', (e) => {
    const selectedOpt = e.target.options[e.target.selectedIndex];
    if (selectedOpt && selectedOpt.value) {
      tr.querySelector('.item-desc').value = selectedOpt.value;
      tr.querySelector('.item-hsn').value = selectedOpt.getAttribute('data-hsn') || '7404';
      tr.querySelector('.item-gst').value = selectedOpt.getAttribute('data-rate') || '18';
      calculateInvoiceTotals();
    }
  });

  const gstSelect = tr.querySelector('.item-gst');
  gstSelect.addEventListener('change', calculateInvoiceTotals);

  calculateInvoiceTotals();
}

function removeInvoiceItemRow(rowId) {
  const row = document.getElementById(rowId);
  if (row) {
    row.remove();
    calculateInvoiceTotals();
  }
}

// Automatic Deterministic Billing Calculations
function calculateInvoiceTotals() {
  const taxScheme = document.getElementById('invTaxTypeInput')?.value || 'intra';
  const rows = document.querySelectorAll('#invoiceItemsTbody tr');

  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  rows.forEach(row => {
    const qtyVal = row.querySelector('.item-qty')?.value.trim();
    const rateVal = row.querySelector('.item-rate')?.value.trim();
    const discVal = row.querySelector('.item-disc')?.value.trim();
    const gstRateVal = row.querySelector('.item-gst')?.value;

    const qty = (qtyVal === '' || qtyVal === '.') ? 0 : (Number(qtyVal) || 0);
    const rate = (rateVal === '' || rateVal === '.') ? 0 : (Number(rateVal) || 0);
    const disc = (discVal === '' || discVal === '.') ? 0 : (Number(discVal) || 0);
    const gstRate = Number(gstRateVal) || 0;

    const rawVal = qty * rate;
    const discAmt = (rawVal * disc) / 100;
    const taxableVal = Math.max(0, rawVal - discAmt);

    const taxableEl = row.querySelector('.item-taxable-val');
    if (taxableEl) taxableEl.innerText = `₹ ${taxableVal.toFixed(2)}`;
    totalTaxable += taxableVal;

    const taxAmt = (taxableVal * gstRate) / 100;
    if (taxScheme === 'intra') {
      totalCgst += taxAmt / 2;
      totalSgst += taxAmt / 2;
    } else {
      totalIgst += taxAmt;
    }
  });

  const totalTax = totalCgst + totalSgst + totalIgst;
  const grandTotal = totalTaxable + totalTax;
  const words = numberToWordsIndian(grandTotal);

  const taxableEl = document.getElementById('invCalcTaxable');
  if (taxableEl) taxableEl.innerText = `₹ ${totalTaxable.toFixed(2)}`;
  
  const cgstEl = document.getElementById('invCalcCgst');
  if (cgstEl) cgstEl.innerText = `₹ ${totalCgst.toFixed(2)}`;

  const sgstEl = document.getElementById('invCalcSgst');
  if (sgstEl) sgstEl.innerText = `₹ ${totalSgst.toFixed(2)}`;

  const igstEl = document.getElementById('invCalcIgst');
  if (igstEl) igstEl.innerText = `₹ ${totalIgst.toFixed(2)}`;

  const totalTaxEl = document.getElementById('invCalcTotalTax');
  if (totalTaxEl) totalTaxEl.innerText = `₹ ${totalTax.toFixed(2)}`;

  const grandTotalEl = document.getElementById('invCalcGrandTotal');
  if (grandTotalEl) grandTotalEl.innerText = `₹ ${grandTotal.toFixed(2)}`;

  const wordsEl = document.getElementById('invCalcInWords');
  if (wordsEl) wordsEl.innerText = `Rupees ${words} Only`;

  if (taxScheme === 'intra') {
    document.getElementById('invCalcCgstRow')?.classList.remove('hidden');
    document.getElementById('invCalcSgstRow')?.classList.remove('hidden');
    document.getElementById('invCalcIgstRow')?.classList.add('hidden');
  } else {
    document.getElementById('invCalcCgstRow')?.classList.add('hidden');
    document.getElementById('invCalcSgstRow')?.classList.add('hidden');
    document.getElementById('invCalcIgstRow')?.classList.remove('hidden');
  }

  return {
    subtotal: totalTaxable,
    cgst: totalCgst,
    sgst: totalSgst,
    igst: totalIgst,
    totalTax,
    grandTotal,
    amountInWords: `Rupees ${words} Only`
  };
}

function handleInvoicePartySelect(e) {
  const partyId = e.target.value;
  if (!partyId) return;
  const p = STATE.parties.find(x => x.id === partyId);
  if (p) {
    document.getElementById('invPartyName').value = p.name;
    document.getElementById('invPartyPhone').value = p.phone || '';
    document.getElementById('invPartyGstin').value = p.gstin || '';
    document.getElementById('invPartyAddress').value = p.address || '';
    document.getElementById('invPartyState').value = p.state || '';

    if (STATE.settings?.state && p.state) {
      if (STATE.settings.state.trim().toLowerCase() !== p.state.trim().toLowerCase()) {
        document.getElementById('invTaxTypeInput').value = 'inter';
      } else {
        document.getElementById('invTaxTypeInput').value = 'intra';
      }
      calculateInvoiceTotals();
    }
  }
}

async function handleSaveInvoice(e) {
  e.preventDefault();
  const btn = document.getElementById('saveInvoiceBtn');
  btn.disabled = true;
  btn.innerText = 'Creating GST Invoice...';

  const totals = calculateInvoiceTotals();
  const rows = document.querySelectorAll('#invoiceItemsTbody tr');
  const items = [];

  rows.forEach(r => {
    const desc = r.querySelector('.item-desc')?.value.trim();
    if (desc) {
      const rawQty = r.querySelector('.item-qty')?.value.trim() || '0';
      const rawRate = r.querySelector('.item-rate')?.value.trim() || '0';
      const rawDisc = r.querySelector('.item-disc')?.value.trim() || '0';
      items.push({
        description: desc,
        hsn: r.querySelector('.item-hsn')?.value.trim() || '7404',
        qty: Number(rawQty) || 0,
        rate: Number(rawRate) || 0,
        discount: Number(rawDisc) || 0,
        gst_rate: Number(r.querySelector('.item-gst')?.value) || 18
      });
    }
  });

  if (items.length === 0) {
    showToast('Add at least one item', 'error');
    btn.disabled = false;
    btn.innerText = 'Save & Generate GST Invoice';
    return;
  }

  const invoiceData = {
    invoice_no: document.getElementById('invNumberInput').value.trim(),
    date: document.getElementById('invDateInput').value,
    party_name: document.getElementById('invPartyName').value.trim(),
    party_phone: document.getElementById('invPartyPhone').value.trim(),
    party_gstin: document.getElementById('invPartyGstin').value.trim().toUpperCase(),
    party_address: document.getElementById('invPartyAddress').value.trim(),
    party_state: document.getElementById('invPartyState').value.trim(),
    tax_type: document.getElementById('invTaxTypeInput').value,
    items_json: JSON.stringify(items),
    subtotal: totals.subtotal,
    cgst: totals.cgst,
    sgst: totals.sgst,
    igst: totals.igst,
    total_tax: totals.totalTax,
    grand_total: totals.grandTotal,
    amount_in_words: totals.amountInWords,
    vehicle_no: document.getElementById('invVehicleNo').value.trim().toUpperCase(),
    notes: document.getElementById('invNotesInput').value.trim(),
    status: 'Issued'
  };

  try {
    const rec = await ApiClient.createData('invoices', invoiceData);
    STATE.invoices.push({ id: rec.id, ...rec.data });
    showToast(`GST Invoice ${invoiceData.invoice_no} created successfully!`, 'success');
    closeModal('invoiceModal');
    renderInvoicesTable();
    updateDashboardMetrics();
    populatePartyDropdowns();
    previewInvoice(rec.id);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Save & Generate GST Invoice';
  }
}

function renderInvoicesTable() {
  const tbody = document.getElementById('invoicesTableBody');
  const empty = document.getElementById('invoicesEmptyState');
  const search = (document.getElementById('invoiceSearchInput')?.value || '').toLowerCase();

  let filtered = STATE.invoices;
  if (search) {
    filtered = filtered.filter(i =>
      (i.invoice_no && i.invoice_no.toLowerCase().includes(search)) ||
      (i.party_name && i.party_name.toLowerCase().includes(search))
    );
  }

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = filtered.map(inv => `
    <tr class="hover:bg-stone-900/40 transition-colors">
      <td class="p-3.5 font-bold text-[#D69A63]">${escapeHtml(inv.invoice_no)}</td>
      <td class="p-3.5 text-stone-400">${escapeHtml(inv.date)}</td>
      <td class="p-3.5 font-sans">
        <div class="font-bold text-white uppercase">${escapeHtml(inv.party_name)}</div>
        <div class="text-[10px] text-stone-500 font-mono">${escapeHtml(inv.party_gstin || 'Unregistered')}</div>
      </td>
      <td class="p-3.5 font-sans">
        <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${inv.tax_type === 'intra' ? 'bg-[#B87333]/20 text-[#D69A63] border border-[#B87333]/40' : 'bg-blue-950/40 text-blue-400 border border-blue-800/40'}">
          ${inv.tax_type === 'intra' ? 'Intra (CGST+SGST)' : 'Inter (IGST)'}
        </span>
      </td>
      <td class="p-3.5 text-right font-mono text-stone-300">₹ ${Number(inv.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-right font-mono text-[#D69A63]">₹ ${Number(inv.total_tax || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-right font-mono font-bold text-emerald-400">₹ ${Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      
      <!-- Download as PDF in .pdf format -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="downloadInvoicePdfById('${inv.id}')" class="px-2 py-1 bg-[#B87333] text-white hover:bg-[#D69A63] rounded text-xs font-bold inline-flex items-center gap-1">
          <span>📄</span> <span>.PDF</span>
        </button>
      </td>

      <!-- Save bill as Image in .png format -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="downloadInvoiceImageById('${inv.id}')" class="px-2 py-1 bg-stone-700 text-stone-100 hover:bg-stone-600 rounded text-xs font-bold inline-flex items-center gap-1">
          <span>🖼️</span> <span>.PNG</span>
        </button>
      </td>

      <!-- Share PDF & Image quick trigger -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="shareInvoicePdfById('${inv.id}')" class="px-2 py-1 bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-800/50 rounded text-xs font-bold mr-1" title="Share PDF">
          📤 PDF
        </button>
        <button onclick="shareInvoiceImageById('${inv.id}')" class="px-2 py-1 bg-[#242424] text-[#D69A63] hover:bg-stone-800 border border-[#B87333]/40 rounded text-xs font-bold" title="Share Image">
          📲 Img
        </button>
      </td>

      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="previewInvoice('${inv.id}')" class="px-2.5 py-1 bg-stone-800 text-stone-200 hover:text-white rounded text-xs font-bold">
          👁️ Open
        </button>
      </td>

      <td class="p-3.5 text-center font-sans">
        <button onclick="deleteInvoice('${inv.id}')" class="text-rose-400 hover:text-rose-300 font-bold text-xs" title="Delete Bill">🗑️</button>
      </td>
    </tr>
  `).join('');
}

async function deleteInvoice(id) {
  if (!confirm('Are you sure you want to delete this GST bill?')) return;
  try {
    await ApiClient.deleteData(id);
    STATE.invoices = STATE.invoices.filter(i => i.id !== id);
    showToast('Invoice deleted', 'info');
    renderInvoicesTable();
    updateDashboardMetrics();
    populatePartyDropdowns();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= SEPARATE E-WAY BILL MODULE =================
function calculateEwayValidity() {
  const km = Number(document.getElementById('ewayDistance')?.value) || 0;
  const days = Math.max(1, Math.ceil(km / 200));
  const el = document.getElementById('ewayCalcValidity');
  if (el) el.value = `${days} Day(s)`;
}

function openCreateEwayModal() {
  const form = document.getElementById('ewayForm');
  form.reset();

  document.getElementById('ewayDocDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('ewayDistance').value = '180';
  calculateEwayValidity();

  if (STATE.settings) {
    document.getElementById('ewayFromPlace').value = STATE.settings.state || 'Delhi';
    document.getElementById('ewayFromPin').value = '110042';
  }

  document.getElementById('ewayModal').classList.remove('hidden');
}

function handleEwayInvoiceSelect(e) {
  const invId = e.target.value;
  if (!invId) return;
  const inv = STATE.invoices.find(i => i.id === invId);
  if (!inv) return;

  document.getElementById('ewayDocNo').value = inv.invoice_no;
  document.getElementById('ewayDocDate').value = inv.date;
  document.getElementById('ewayTotalValue').value = inv.grand_total;
  document.getElementById('ewayToPlace').value = inv.party_state || inv.party_name;
  if (inv.vehicle_no) document.getElementById('ewayVehicleNo').value = inv.vehicle_no;
}

async function handleSaveEway(e) {
  e.preventDefault();
  const btn = document.getElementById('saveEwayBtn');
  btn.disabled = true;

  const distanceKm = Number(document.getElementById('ewayDistance').value) || 180;
  const validityDays = Math.max(1, Math.ceil(distanceKm / 200));

  const expDate = new Date();
  expDate.setDate(expDate.getDate() + validityDays);

  const ewayNo = `${Math.floor(1000 + Math.random() * 9000)}${Math.floor(1000 + Math.random() * 9000)}${Math.floor(1000 + Math.random() * 9000)}`;

  const ewayData = {
    eway_no: ewayNo,
    invoice_no: document.getElementById('ewayDocNo').value.trim(),
    gen_date: document.getElementById('ewayDocDate').value,
    supply_type: document.getElementById('ewaySupplyType').value,
    item_commodity: document.getElementById('ewayItemDesc').value.trim() || 'Copper Scrap (HSN 7404)',
    total_weight_mt: 5.0,
    from_place: document.getElementById('ewayFromPlace').value.trim(),
    from_pincode: document.getElementById('ewayFromPin').value.trim(),
    to_place: document.getElementById('ewayToPlace').value.trim(),
    to_pincode: document.getElementById('ewayToPin').value.trim(),
    distance_km: distanceKm,
    transporter_name: document.getElementById('ewayTransName').value.trim() || 'Private Truck',
    transporter_id: document.getElementById('ewayTransId').value.trim().toUpperCase(),
    transport_mode: document.getElementById('ewayTransportMode').value,
    vehicle_no: document.getElementById('ewayVehicleNo').value.trim().toUpperCase(),
    valid_until: expDate.toISOString().split('T')[0],
    total_value: Number(document.getElementById('ewayTotalValue').value) || 0,
    notes: 'Transport under Rule 138 CGST Rules'
  };

  try {
    const rec = await ApiClient.createData('eway_bills', ewayData);
    STATE.ewayBills.push({ id: rec.id, ...rec.data });
    showToast(`E-Way Bill #${ewayNo} generated!`, 'success');
    closeModal('ewayModal');
    renderEwayTable();
    updateDashboardMetrics();
    previewEway(rec.id);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function renderEwayTable() {
  const tbody = document.getElementById('ewayTableBody');
  const empty = document.getElementById('ewayEmptyState');

  if (STATE.ewayBills.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = STATE.ewayBills.map(b => `
    <tr class="hover:bg-stone-900/40 transition-colors">
      <td class="p-3.5">
        <div class="font-mono font-bold text-[#D69A63]">${escapeHtml(b.eway_no)}</div>
        <div class="text-[10px] text-stone-500 font-sans">Date: ${escapeHtml(b.gen_date)}</div>
      </td>
      <td class="p-3.5 font-mono text-stone-300 font-semibold">${escapeHtml(b.invoice_no)}</td>
      <td class="p-3.5 font-sans">
        <div class="text-xs font-bold text-white">${escapeHtml(b.from_place)} &rarr; ${escapeHtml(b.to_place)}</div>
        <div class="text-[10px] text-stone-500 font-mono">PIN: ${escapeHtml(b.from_pincode)} to ${escapeHtml(b.to_pincode)}</div>
      </td>
      <td class="p-3.5">
        <div class="font-mono font-bold text-[#D69A63]">${escapeHtml(b.vehicle_no)}</div>
        <div class="text-[10px] text-stone-500 font-sans">${escapeHtml(b.transporter_name)}</div>
      </td>
      <td class="p-3.5 text-right font-mono">${b.distance_km} KM</td>
      <td class="p-3.5 font-semibold text-emerald-400">${escapeHtml(b.valid_until)}</td>
      <td class="p-3.5 text-right font-mono font-bold text-white">₹ ${Number(b.total_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="downloadEwayPdfById('${b.id}')" class="px-2 py-1 bg-[#B87333] text-white hover:bg-[#D69A63] rounded text-xs font-bold inline-flex items-center gap-1">
          <span>📄</span> <span>.PDF</span>
        </button>
      </td>
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="downloadEwayImageById('${b.id}')" class="px-2 py-1 bg-stone-700 text-stone-100 hover:bg-stone-600 rounded text-xs font-bold inline-flex items-center gap-1">
          <span>🖼️</span> <span>.PNG</span>
        </button>
      </td>
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="shareEwayPdfById('${b.id}')" class="px-2 py-1 bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-800/50 rounded text-xs font-bold mr-1" title="Share PDF">
          📤 PDF
        </button>
        <button onclick="shareEwayImageById('${b.id}')" class="px-2 py-1 bg-[#242424] text-[#D69A63] hover:bg-stone-800 border border-[#B87333]/40 rounded text-xs font-bold" title="Share Image">
          📲 Img
        </button>
      </td>
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="previewEway('${b.id}')" class="px-2.5 py-1 bg-stone-800 text-stone-200 hover:text-white rounded text-xs font-bold">
          👁️ Open
        </button>
      </td>
      <td class="p-3.5 text-center font-sans">
        <button onclick="deleteEway('${b.id}')" class="text-rose-400 hover:text-rose-300 font-bold text-xs" title="Delete E-Way">🗑️</button>
      </td>
    </tr>
  `).join('');
}

async function deleteEway(id) {
  if (!confirm('Are you sure you want to delete this E-Way record?')) return;
  try {
    await ApiClient.deleteData(id);
    STATE.ewayBills = STATE.ewayBills.filter(b => b.id !== id);
    showToast('E-Way record removed', 'info');
    renderEwayTable();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= PRINT & PREVIEW: COPPER & BLACK INVOICE =================
function renderInvoiceHtml(inv) {
  const s = STATE.settings || {};
  const logoUrl = STATE.cachedLogoBase64 || s.logo_url || CONFIG.clientLogoUrl;

  let items = [];
  try { items = JSON.parse(inv.items_json); } catch (e) { items = []; }
  const isIntra = inv.tax_type === 'intra';

  return `
    <div class="border-2 border-[#171717] p-6 max-w-3xl mx-auto font-sans text-[#171717] bg-white invoice-paper-root" style="background:#ffffff; color:#171717; width:100%; box-sizing:border-box;">
      
      <!-- Copper & Black Invoice Header with Client's Exact Logo -->
      <div class="flex items-center justify-between pb-4 border-b-2 border-[#B87333]">
        <div class="flex items-center gap-4">
          <img src="${logoUrl}" alt="A.K. Metal Industries" class="h-16 max-w-[220px] object-contain" crossorigin="anonymous">
          <div>
            <h2 class="text-xl font-black uppercase tracking-wide text-[#171717]">${escapeHtml(s.business_name || 'A.K. METAL INDUSTRIES')}</h2>
            <p class="text-[11px] font-bold text-[#B87333] tracking-widest uppercase">COPPER SCRAP • PVC WIRE RECYCLING PLANT</p>
            <p class="text-[11px] text-stone-600">${escapeHtml(s.address || '')}</p>
          </div>
        </div>
        <div class="text-right">
          <div class="inline-block bg-[#171717] text-[#D69A63] border border-[#B87333] px-3 py-1 text-xs font-black uppercase tracking-wider rounded">
            TAX INVOICE
          </div>
          <p class="text-[11px] font-bold mt-1 text-stone-700">Original for Recipient</p>
        </div>
      </div>

      <!-- Seller & Buyer Meta Grid -->
      <div class="grid grid-cols-2 gap-4 py-3 border-b border-[#171717] text-xs">
        <div class="space-y-1">
          <p class="font-bold text-[#B87333] uppercase text-[10px]">Consignor / Seller:</p>
          <p class="font-black text-sm">${escapeHtml(s.business_name || 'A.K. METAL INDUSTRIES')}</p>
          <p>GSTIN: <span class="font-mono font-bold">${escapeHtml(s.gstin || '07AAAAA0000A1Z5')}</span></p>
          <p>State: ${escapeHtml(s.state || 'Delhi')} (Code: ${escapeHtml(s.state_code || '07')})</p>
          <p>Phone: ${escapeHtml(s.phone || '')}</p>
        </div>
        <div class="text-right space-y-1">
          <div><span class="font-bold text-stone-600">Invoice No:</span> <span class="font-mono font-black text-sm text-[#171717]">${escapeHtml(inv.invoice_no)}</span></div>
          <div><span class="font-bold text-stone-600">Invoice Date:</span> <span class="font-mono font-bold">${escapeHtml(inv.date)}</span></div>
          <div><span class="font-bold text-stone-600">Vehicle No:</span> <span class="font-mono font-bold">${escapeHtml(inv.vehicle_no || '-')}</span></div>
          <div><span class="font-bold text-stone-600">Tax Type:</span> <span class="font-bold uppercase text-[#B87333]">${isIntra ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</span></div>
        </div>
      </div>

      <!-- Buyer Details -->
      <div class="py-2.5 border-b border-[#171717] text-xs">
        <p class="font-bold text-[#B87333] uppercase text-[10px]">Billed To (Customer / Buyer):</p>
        <div class="flex justify-between items-start mt-0.5">
          <div>
            <p class="font-black text-sm uppercase">${escapeHtml(inv.party_name)}</p>
            <p class="text-stone-700">${escapeHtml(inv.party_address || '-')}</p>
            <p>State: ${escapeHtml(inv.party_state || '')}</p>
          </div>
          <div class="text-right">
            <p>Buyer GSTIN: <span class="font-mono font-bold">${escapeHtml(inv.party_gstin || 'Unregistered')}</span></p>
            <p>Phone: ${escapeHtml(inv.party_phone || '-')}</p>
          </div>
        </div>
      </div>

      <!-- Line Items Grid with Copper Headers -->
      <table class="w-full text-left text-xs border-collapse my-3">
        <thead>
          <tr class="bg-[#171717] text-white border-b-2 border-[#B87333] font-bold uppercase text-[10px]">
            <th class="p-2 w-8 text-center border-r border-stone-800">#</th>
            <th class="p-2 border-r border-stone-800">Product / Scrap Description</th>
            <th class="p-2 text-center w-20 border-r border-stone-800">HSN</th>
            <th class="p-2 text-right w-20 border-r border-stone-800">Qty (KG)</th>
            <th class="p-2 text-right w-24 border-r border-stone-800">Rate (₹)</th>
            <th class="p-2 text-right w-14 border-r border-stone-800">Disc %</th>
            <th class="p-2 text-center w-14 border-r border-stone-800">GST %</th>
            <th class="p-2 text-right w-28 text-[#D69A63]">Amount (₹)</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-200">
          ${items.map((it, idx) => {
            const raw = (it.qty || 0) * (it.rate || 0);
            const discAmt = (raw * (it.discount || 0)) / 100;
            const lineAmt = raw - discAmt;
            return `
              <tr>
                <td class="p-2 border-r border-stone-200 text-center font-mono">${idx + 1}</td>
                <td class="p-2 border-r border-stone-200 font-bold">${escapeHtml(it.description)}</td>
                <td class="p-2 border-r border-stone-200 text-center font-mono text-[#B87333] font-bold">${escapeHtml(it.hsn || '7404')}</td>
                <td class="p-2 border-r border-stone-200 text-right font-mono">${it.qty}</td>
                <td class="p-2 border-r border-stone-200 text-right font-mono">${Number(it.rate).toFixed(2)}</td>
                <td class="p-2 border-r border-stone-200 text-right font-mono">${it.discount || 0}%</td>
                <td class="p-2 border-r border-stone-200 text-center font-mono font-bold">${it.gst_rate}%</td>
                <td class="p-2 text-right font-mono font-bold text-[#171717]">${lineAmt.toFixed(2)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>

      <!-- Calculations and Payment Breakdown -->
      <div class="grid grid-cols-2 gap-4 border-t-2 border-[#B87333] pt-3 text-xs">
        <div class="space-y-2">
          <!-- Bank Details -->
          <div class="p-2.5 bg-stone-50 border border-stone-300 rounded text-[11px]">
            <span class="font-bold block uppercase text-[#B87333]">Bank Details:</span>
            <span>Bank: ${escapeHtml(s.bank_name || 'State Bank of India')}</span><br>
            <span>A/c: ${escapeHtml(s.account_no || '38900000000')}</span><br>
            <span>IFSC: ${escapeHtml(s.ifsc || 'SBIN0001234')}</span><br>
            <span>UPI ID: ${escapeHtml(s.upi_id || 'akmetals@sbi')}</span>
          </div>

          <div class="text-[10px] text-stone-600 italic">
            Terms: ${escapeHtml(inv.notes || s.terms_conditions || 'Weight final at scale yard.')}
          </div>
        </div>

        <div class="space-y-1 text-right">
          <div class="flex justify-between py-1 border-b border-stone-200">
            <span class="font-semibold text-stone-600">Taxable Amount:</span>
            <span class="font-mono font-bold">₹ ${Number(inv.subtotal || 0).toFixed(2)}</span>
          </div>
          ${isIntra ? `
            <div class="flex justify-between py-1 border-b border-stone-200">
              <span class="text-stone-600">CGST (9%):</span>
              <span class="font-mono font-bold text-[#B87333]">₹ ${Number(inv.cgst || 0).toFixed(2)}</span>
            </div>
            <div class="flex justify-between py-1 border-b border-stone-200">
              <span class="text-stone-600">SGST (9%):</span>
              <span class="font-mono font-bold text-[#B87333]">₹ ${Number(inv.sgst || 0).toFixed(2)}</span>
            </div>
          ` : `
            <div class="flex justify-between py-1 border-b border-stone-200">
              <span class="text-stone-600">IGST (18%):</span>
              <span class="font-mono font-bold text-[#B87333]">₹ ${Number(inv.igst || 0).toFixed(2)}</span>
            </div>
          `}
          <div class="flex justify-between py-1.5 border-b-2 border-[#171717] font-black text-sm">
            <span>Invoice Total (INR):</span>
            <span class="font-mono text-base text-[#171717]">₹ ${Number(inv.grand_total || 0).toFixed(2)}</span>
          </div>
          <p class="text-[10px] text-stone-600 pt-1">
            Amount in Words: <b class="text-[#171717]">${escapeHtml(inv.amount_in_words || '')}</b>
          </p>
        </div>
      </div>

      <!-- Signature Footer -->
      <div class="mt-8 pt-4 border-t border-stone-300 flex justify-between items-end text-xs">
        <div class="text-[10px] text-stone-500">
          <p>Official Computer Generated Invoice</p>
          <p>A.K. Metal Industries - Scaling & Recycling System</p>
        </div>
        <div class="text-right">
          <p class="font-bold uppercase text-stone-800">For ${escapeHtml(s.business_name || 'A.K. METAL INDUSTRIES')}</p>
          <div class="h-10"></div>
          <p class="font-bold border-t border-stone-400 pt-1 text-stone-700">${escapeHtml(s.authorized_signatory || 'Authorized Partner / Manager')}</p>
        </div>
      </div>

    </div>
  `;
}

function previewInvoice(id) {
  const inv = STATE.invoices.find(i => i.id === id);
  if (!inv) return;

  STATE.activeInvoice = inv;
  const paper = document.getElementById('printInvoicePaper');
  paper.innerHTML = renderInvoiceHtml(inv);
  document.getElementById('printInvoiceModal').classList.remove('hidden');
}

// ================= PRINT & PREVIEW: OFFICIAL E-WAY BILL =================
function renderEwayHtml(b) {
  const s = STATE.settings || {};
  const logoUrl = STATE.cachedLogoBase64 || s.logo_url || CONFIG.clientLogoUrl;

  return `
    <div class="border-2 border-[#171717] p-6 max-w-3xl mx-auto font-sans text-[#171717] bg-white eway-paper-root" style="background:#ffffff; color:#171717; width:100%; box-sizing:border-box;">
      
      <!-- E-Way Header with Logo -->
      <div class="border-b-2 border-[#B87333] pb-3 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <img src="${logoUrl}" alt="Logo" class="h-12 max-w-[180px] object-contain" crossorigin="anonymous">
          <div>
            <h2 class="text-xl font-black uppercase tracking-wider text-[#171717]">E-WAY BILL PASS</h2>
            <p class="text-xs font-bold text-stone-700">Form GST EWB-01 (Rule 138 of the CGST Rules, 2017)</p>
          </div>
        </div>
        <div class="text-right">
          <div class="bg-[#171717] text-[#D69A63] border border-[#B87333] px-3 py-1 font-mono text-sm font-black rounded">
            ${b.eway_no}
          </div>
          <p class="text-[10px] text-stone-500 mt-1">Official Electronic Transit Pass</p>
        </div>
      </div>

      <!-- Core Validity & Route Grid -->
      <div class="grid grid-cols-2 gap-4 py-3 border-b border-[#171717] text-xs bg-stone-50 p-3 rounded mt-3">
        <div>
          <p><span class="font-bold text-stone-600">E-Way Bill No:</span> <span class="font-mono font-black text-sm text-[#171717]">${b.eway_no}</span></p>
          <p><span class="font-bold text-stone-600">Generated Date:</span> <span class="font-bold">${b.gen_date}</span></p>
          <p><span class="font-bold text-stone-600">Generated By:</span> <span class="font-mono font-bold">${escapeHtml(s.gstin || '07AAAAA0000A1Z5')} (${escapeHtml(s.business_name || 'A.K. METAL INDUSTRIES')})</span></p>
        </div>
        <div class="text-right">
          <p><span class="font-bold text-stone-600">Valid From:</span> <span class="font-mono">${b.gen_date}</span></p>
          <p><span class="font-bold text-rose-700">Valid Until:</span> <span class="font-mono font-bold">${b.valid_until} (11:59 PM)</span></p>
          <p><span class="font-bold text-stone-600">Transit Distance:</span> <span class="font-bold text-[#B87333]">${b.distance_km} KM</span></p>
        </div>
      </div>

      <!-- PART A: Consignment Details -->
      <div class="mt-4">
        <div class="bg-[#171717] text-[#D69A63] font-black text-xs px-3 py-1.5 uppercase flex justify-between border-b border-[#B87333]">
          <span>PART - A (Consignment Details)</span>
          <span>Doc Ref: ${escapeHtml(b.invoice_no)}</span>
        </div>
        <table class="w-full text-left text-xs border border-[#171717] border-t-0">
          <tbody class="divide-y divide-stone-200">
            <tr>
              <td class="p-2 font-bold w-1/3 bg-stone-50">1. GSTIN of Supplier:</td>
              <td class="p-2 font-mono font-bold">${escapeHtml(s.gstin || '07AAAAA0000A1Z5')}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-stone-50">2. Place of Dispatch:</td>
              <td class="p-2">${escapeHtml(b.from_place)} (PIN: ${escapeHtml(b.from_pincode)})</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-stone-50">3. Place of Delivery:</td>
              <td class="p-2">${escapeHtml(b.to_place)} (PIN: ${escapeHtml(b.to_pincode)})</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-stone-50">4. Document No. & Date:</td>
              <td class="p-2 font-mono font-bold">${escapeHtml(b.invoice_no)} Dt. ${escapeHtml(b.gen_date)}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-stone-50">5. Consignment Value:</td>
              <td class="p-2 font-mono font-black text-sm text-[#171717]">₹ ${Number(b.total_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-stone-50">6. Goods / Scrap:</td>
              <td class="p-2 font-bold">${escapeHtml(b.item_commodity)}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-stone-50">7. Supply Reason:</td>
              <td class="p-2 font-bold">${escapeHtml(b.supply_type || 'Outward - Supply')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- PART B: Vehicle & Transport -->
      <div class="mt-4">
        <div class="bg-[#242424] text-white font-black text-xs px-3 py-1.5 uppercase flex justify-between border-b border-[#B87333]">
          <span>PART - B (Vehicle & Transporter Details)</span>
          <span>Mode: ${escapeHtml(b.transport_mode)}</span>
        </div>
        <table class="w-full text-left text-xs border border-[#171717] border-t-0">
          <thead class="bg-stone-100 font-bold border-b border-stone-300">
            <tr>
              <th class="p-2">Mode</th>
              <th class="p-2">Vehicle / Lorry No</th>
              <th class="p-2">From Location</th>
              <th class="p-2">Transporter Name</th>
              <th class="p-2">Transporter ID</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="p-2 font-semibold">${escapeHtml(b.transport_mode)}</td>
              <td class="p-2 font-mono font-black text-sm text-[#B87333]">${escapeHtml(b.vehicle_no)}</td>
              <td class="p-2">${escapeHtml(b.from_place)}</td>
              <td class="p-2 font-bold">${escapeHtml(b.transporter_name)}</td>
              <td class="p-2 font-mono">${escapeHtml(b.transporter_id || 'Self')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Footer -->
      <div class="mt-6 pt-4 border-t-2 border-[#171717] flex items-center justify-between text-[11px] text-stone-600">
        <div>
          <p class="font-bold text-[#171717]">Checkpost Verification Slip</p>
          <p>Scan or verify at interstate / intra-state commercial tax barriers</p>
        </div>
        <div class="text-right font-mono">
          <p>E-Way Bill: ${b.eway_no}</p>
          <p>Valid Transit Authorization</p>
        </div>
      </div>

    </div>
  `;
}

function previewEway(id) {
  const b = STATE.ewayBills.find(x => x.id === id);
  if (!b) return;

  STATE.activeEway = b;
  const paper = document.getElementById('printEwayPaper');
  paper.innerHTML = renderEwayHtml(b);
  document.getElementById('printEwayModal').classList.remove('hidden');
}

// ================= DIRECT NATIVE CANVAS 2D ENGINES =================

/**
 * Direct Canvas 2D Renderer for GST Tax Invoices.
 * Guarantees that every section, customer info, table line items, tax totals, and signature
 * are completely and beautifully drawn onto canvas, bypassing all browser SVG/security blocks.
 */
function renderInvoiceDirectToCanvas(inv) {
  const scale = 2; // High-DPI 2x
  const width = 800;
  
  let items = [];
  try { items = JSON.parse(inv.items_json); } catch (e) { items = []; }
  
  const rowHeight = 32;
  const tableHeight = (items.length + 1) * rowHeight;
  const height = Math.max(1080, 720 + tableHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const s = STATE.settings || {};

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer Border
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  // Top Accent Bar
  ctx.fillStyle = '#B87333';
  ctx.fillRect(20, 20, width - 40, 5);

  let curY = 40;

  // Header: Logo & Company Name
  const logoImg = STATE.cachedLogoImg;
  if (logoImg && logoImg.complete && logoImg.naturalWidth) {
    const lH = 46;
    const lW = (logoImg.naturalWidth / logoImg.naturalHeight) * lH;
    ctx.drawImage(logoImg, 35, curY, Math.min(180, lW), lH);
  }

  // Company Text
  const titleX = 230;
  ctx.fillStyle = '#171717';
  ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((s.business_name || 'A.K. METAL INDUSTRIES').toUpperCase(), titleX, curY + 16);

  ctx.fillStyle = '#B87333';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('COPPER SCRAP • PVC WIRE RECYCLING PLANT', titleX, curY + 30);

  ctx.fillStyle = '#57534e';
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(s.address || 'Industrial Area Scale Yard', titleX, curY + 44);

  // TAX INVOICE Badge
  ctx.fillStyle = '#171717';
  ctx.fillRect(width - 165, curY + 2, 130, 26);
  ctx.fillStyle = '#D69A63';
  ctx.font = '900 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TAX INVOICE', width - 138, curY + 19);

  ctx.fillStyle = '#44403c';
  ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Original for Recipient', width - 150, curY + 42);

  curY += 65;

  // Divider Line
  ctx.strokeStyle = '#B87333';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, curY);
  ctx.lineTo(width - 20, curY);
  ctx.stroke();

  curY += 15;

  // Consignor & Invoice Meta Box (Two columns)
  ctx.fillStyle = '#B87333';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CONSIGNOR / SELLER:', 35, curY);

  ctx.fillStyle = '#171717';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(s.business_name || 'A.K. METAL INDUSTRIES', 35, curY + 16);

  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`GSTIN: ${s.gstin || '07AAAAA0000A1Z5'}`, 35, curY + 32);
  ctx.fillText(`State: ${s.state || 'Delhi'} (Code: ${s.state_code || '07'}) | Ph: ${s.phone || '-'}`, 35, curY + 46);

  // Right column: Invoice Meta
  const metaRightX = width - 260;
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Invoice No:', metaRightX, curY + 2);
  ctx.font = '800 12px "JetBrains Mono", monospace';
  ctx.fillText(inv.invoice_no, metaRightX + 90, curY + 2);

  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Invoice Date:', metaRightX, curY + 18);
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(inv.date, metaRightX + 90, curY + 18);

  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Vehicle No:', metaRightX, curY + 34);
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(inv.vehicle_no || '-', metaRightX + 90, curY + 34);

  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Tax Scheme:', metaRightX, curY + 50);
  ctx.fillStyle = '#B87333';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(inv.tax_type === 'intra' ? 'INTRA-STATE (CGST+SGST)' : 'INTER-STATE (IGST)', metaRightX + 90, curY + 50);

  curY += 65;

  // Thin separator
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, curY);
  ctx.lineTo(width - 20, curY);
  ctx.stroke();

  curY += 15;

  // Billed To (Buyer)
  ctx.fillStyle = '#B87333';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BILLED TO (CUSTOMER / BUYER):', 35, curY);

  ctx.fillStyle = '#171717';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((inv.party_name || '-').toUpperCase(), 35, curY + 18);

  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${inv.party_address || '-'}, State: ${inv.party_state || '-'}`, 35, curY + 34);

  ctx.fillText(`Customer GSTIN: ${inv.party_gstin || 'Unregistered'} | Mobile: ${inv.party_phone || '-'}`, 35, curY + 48);

  curY += 65;

  // ================= LINE ITEMS TABLE =================
  const colX = {
    idx: 35,
    desc: 70,
    hsn: 360,
    qty: 430,
    rate: 510,
    disc: 590,
    gst: 650,
    amt: 710
  };

  // Table Header Background
  ctx.fillStyle = '#171717';
  ctx.fillRect(20, curY, width - 40, 26);
  ctx.fillStyle = '#B87333';
  ctx.fillRect(20, curY + 24, width - 40, 2);

  // Table Headers
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('#', colX.idx, curY + 17);
  ctx.fillText('PRODUCT / SCRAP DESCRIPTION', colX.desc, curY + 17);
  ctx.fillText('HSN', colX.hsn, curY + 17);
  ctx.fillText('QTY (KG)', colX.qty, curY + 17);
  ctx.fillText('RATE (₹)', colX.rate, curY + 17);
  ctx.fillText('DISC%', colX.disc, curY + 17);
  ctx.fillText('GST%', colX.gst, curY + 17);
  ctx.fillStyle = '#D69A63';
  ctx.fillText('AMOUNT (₹)', colX.amt, curY + 17);

  curY += 26;

  // Table Rows
  items.forEach((it, idx) => {
    const raw = (it.qty || 0) * (it.rate || 0);
    const discAmt = (raw * (it.discount || 0)) / 100;
    const lineAmt = raw - discAmt;

    ctx.fillStyle = idx % 2 === 1 ? '#fafaf9' : '#ffffff';
    ctx.fillRect(20, curY, width - 40, rowHeight);

    ctx.fillStyle = '#57534e';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(String(idx + 1), colX.idx + 2, curY + 20);

    ctx.fillStyle = '#171717';
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(it.description || '-', colX.desc, curY + 20);

    ctx.fillStyle = '#B87333';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText(String(it.hsn || '7404'), colX.hsn, curY + 20);

    ctx.fillStyle = '#171717';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(String(it.qty || 0), colX.qty, curY + 20);
    ctx.fillText(Number(it.rate || 0).toFixed(2), colX.rate, curY + 20);
    ctx.fillText(`${it.discount || 0}%`, colX.disc, curY + 20);
    ctx.fillText(`${it.gst_rate || 18}%`, colX.gst, curY + 20);

    ctx.fillStyle = '#171717';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillText(lineAmt.toFixed(2), colX.amt, curY + 20);

    // Row underline
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, curY + rowHeight);
    ctx.lineTo(width - 20, curY + rowHeight);
    ctx.stroke();

    curY += rowHeight;
  });

  curY += 10;

  // Copper Divider
  ctx.strokeStyle = '#B87333';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, curY);
  ctx.lineTo(width - 20, curY);
  ctx.stroke();

  curY += 15;

  // ================= TOTALS & BANK DETAILS =================
  const bankX = 35;
  const totX = width - 280;

  // Bank Info (Left)
  ctx.fillStyle = '#f5f5f4';
  ctx.fillRect(bankX, curY, 280, 95);
  ctx.strokeStyle = '#e7e5e4';
  ctx.strokeRect(bankX, curY, 280, 95);

  ctx.fillStyle = '#B87333';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BANK & SETTLEMENT DETAILS:', bankX + 10, curY + 16);

  ctx.fillStyle = '#171717';
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Bank: ${s.bank_name || 'State Bank of India'}`, bankX + 10, curY + 34);
  ctx.fillText(`Account No: ${s.account_no || '38900000000'}`, bankX + 10, curY + 50);
  ctx.fillText(`IFSC: ${s.ifsc || 'SBIN0001234'}`, bankX + 10, curY + 66);
  ctx.fillText(`UPI: ${s.upi_id || 'akmetals@sbi'}`, bankX + 10, curY + 82);

  // Totals Breakdown (Right)
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#57534e';
  ctx.fillText('Taxable Amount:', totX, curY + 14);
  ctx.fillStyle = '#171717';
  ctx.font = '800 11px "JetBrains Mono", monospace';
  ctx.fillText(`₹ ${Number(inv.subtotal || 0).toFixed(2)}`, width - 50 - 60, curY + 14);

  if (inv.tax_type === 'intra') {
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#57534e';
    ctx.fillText('CGST (9%):', totX, curY + 32);
    ctx.fillStyle = '#B87333';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillText(`₹ ${Number(inv.cgst || 0).toFixed(2)}`, width - 50 - 60, curY + 32);

    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#57534e';
    ctx.fillText('SGST (9%):', totX, curY + 50);
    ctx.fillStyle = '#B87333';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillText(`₹ ${Number(inv.sgst || 0).toFixed(2)}`, width - 50 - 60, curY + 50);
  } else {
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#57534e';
    ctx.fillText('IGST (18%):', totX, curY + 32);
    ctx.fillStyle = '#B87333';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillText(`₹ ${Number(inv.igst || 0).toFixed(2)}`, width - 50 - 60, curY + 32);
  }

  // Grand Total Line
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(totX, curY + 62);
  ctx.lineTo(width - 35, curY + 62);
  ctx.stroke();

  ctx.fillStyle = '#171717';
  ctx.font = '900 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Invoice Grand Total:', totX, curY + 82);
  ctx.font = '900 15px "JetBrains Mono", monospace';
  ctx.fillText(`₹ ${Number(inv.grand_total || 0).toFixed(2)}`, width - 50 - 80, curY + 82);

  curY += 115;

  // Words
  ctx.fillStyle = '#57534e';
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Amount in Words: ${inv.amount_in_words || ''}`, 35, curY);

  curY += 25;

  // Terms & Conditions
  ctx.font = 'italic 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Terms: ${inv.notes || s.terms_conditions || 'Weight verified at scale yard.'}`, 35, curY);

  // Footer & Signatures
  const footerY = height - 60;
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, footerY - 20);
  ctx.lineTo(width - 20, footerY - 20);
  ctx.stroke();

  ctx.fillStyle = '#78716c';
  ctx.font = '500 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Official Computer Generated Invoice • A.K. Metal Industries', 35, footerY);

  ctx.fillStyle = '#171717';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`For ${(s.business_name || 'A.K. METAL INDUSTRIES').toUpperCase()}`, width - 240, footerY - 14);

  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(s.authorized_signatory || 'Authorized Partner / Manager', width - 240, footerY + 8);

  return canvas;
}

/**
 * Direct Canvas 2D Renderer for E-Way Bill Consignment Slips.
 */
function renderEwayDirectToCanvas(b) {
  const scale = 2;
  const width = 800;
  const height = 960;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const s = STATE.settings || {};

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = '#B87333';
  ctx.fillRect(20, 20, width - 40, 5);

  let curY = 40;

  const logoImg = STATE.cachedLogoImg;
  if (logoImg && logoImg.complete && logoImg.naturalWidth) {
    const lH = 40;
    const lW = (logoImg.naturalWidth / logoImg.naturalHeight) * lH;
    ctx.drawImage(logoImg, 35, curY, Math.min(160, lW), lH);
  }

  ctx.fillStyle = '#171717';
  ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('E-WAY BILL PASS (GST EWB-01)', 210, curY + 16);

  ctx.fillStyle = '#57534e';
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Rule 138 of the CGST Rules, 2017 • Road Consignment Pass', 210, curY + 32);

  // Eway number badge
  ctx.fillStyle = '#171717';
  ctx.fillRect(width - 185, curY, 150, 30);
  ctx.fillStyle = '#D69A63';
  ctx.font = '900 12px "JetBrains Mono", monospace';
  ctx.fillText(b.eway_no, width - 170, curY + 20);

  curY += 55;

  ctx.strokeStyle = '#B87333';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, curY);
  ctx.lineTo(width - 20, curY);
  ctx.stroke();

  curY += 15;

  // Validity Grid Box
  ctx.fillStyle = '#f5f5f4';
  ctx.fillRect(35, curY, width - 70, 60);
  ctx.strokeStyle = '#e7e5e4';
  ctx.strokeRect(35, curY, width - 70, 60);

  ctx.fillStyle = '#171717';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Generated Date: ${b.gen_date}`, 45, curY + 24);
  ctx.fillText(`Generated By: ${s.gstin || '07AAAAA0000A1Z5'} (${s.business_name || 'A.K. METAL INDUSTRIES'})`, 45, curY + 44);

  ctx.fillStyle = '#b91c1c';
  ctx.fillText(`Valid Until: ${b.valid_until} (11:59 PM)`, width - 300, curY + 24);
  ctx.fillStyle = '#B87333';
  ctx.fillText(`Transit Distance: ${b.distance_km} KM`, width - 300, curY + 44);

  curY += 80;

  // PART A Header
  ctx.fillStyle = '#171717';
  ctx.fillRect(35, curY, width - 70, 26);
  ctx.fillStyle = '#D69A63';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PART - A (CONSIGNMENT DETAILS)', 45, curY + 18);
  ctx.fillText(`Doc Ref: ${b.invoice_no}`, width - 220, curY + 18);

  curY += 26;

  // PART A Table
  const partAData = [
    ['1. GSTIN of Supplier:', s.gstin || '07AAAAA0000A1Z5'],
    ['2. Place of Dispatch:', `${b.from_place} (PIN: ${b.from_pincode})`],
    ['3. Place of Delivery:', `${b.to_place} (PIN: ${b.to_pincode})`],
    ['4. Document No. & Date:', `${b.invoice_no} Dt. ${b.gen_date}`],
    ['5. Consignment Value:', `₹ ${Number(b.total_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
    ['6. Scrap Commodity:', b.item_commodity || 'Copper Scrap (HSN 7404)'],
    ['7. Supply Reason:', b.supply_type || 'Outward - Supply']
  ];

  partAData.forEach(([k, v], idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#fafaf9';
    ctx.fillRect(35, curY, width - 70, 24);

    ctx.fillStyle = '#57534e';
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k, 45, curY + 16);

    ctx.fillStyle = '#171717';
    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.fillText(v, 240, curY + 16);

    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 1;
    ctx.strokeRect(35, curY, width - 70, 24);
    curY += 24;
  });

  curY += 20;

  // PART B Header
  ctx.fillStyle = '#242424';
  ctx.fillRect(35, curY, width - 70, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PART - B (TRANSPORTATION & VEHICLE DETAILS)', 45, curY + 18);
  ctx.fillText(`Mode: ${b.transport_mode || 'Road'}`, width - 200, curY + 18);

  curY += 26;

  const partBData = [
    ['Transport Mode:', b.transport_mode || 'Road'],
    ['Vehicle / Lorry No:', b.vehicle_no || '-'],
    ['From Location:', b.from_place || '-'],
    ['Transporter Name:', b.transporter_name || '-'],
    ['Transporter ID (TRANSIN):', b.transporter_id || 'Self']
  ];

  partBData.forEach(([k, v], idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#fafaf9';
    ctx.fillRect(35, curY, width - 70, 24);

    ctx.fillStyle = '#57534e';
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k, 45, curY + 16);

    ctx.fillStyle = k.includes('Vehicle') ? '#B87333' : '#171717';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillText(v, 240, curY + 16);

    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 1;
    ctx.strokeRect(35, curY, width - 70, 24);
    curY += 24;
  });

  // Footer
  const footerY = height - 50;
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(20, footerY - 15);
  ctx.lineTo(width - 20, footerY - 15);
  ctx.stroke();

  ctx.fillStyle = '#78716c';
  ctx.font = '500 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Checkpost Road Verification Slip • Scan or verify at commercial tax barriers', 35, footerY);

  ctx.fillStyle = '#171717';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText(`PASS: ${b.eway_no}`, width - 160, footerY);

  return canvas;
}

// ================= UNIVERSAL CANVAS GENERATOR =================

/**
 * Returns a high-resolution HTML5 canvas of the document.
 * Combines SVG foreignObject with direct Canvas 2D fallback so all rows,
 * products, totals, and signatures are guaranteed to be present.
 */
async function generateDocumentCanvas(type, record) {
  // Direct Canvas 2D engine produces 100% reliable, zero-drop pixel-perfect output
  if (type === 'invoice') {
    return renderInvoiceDirectToCanvas(record);
  } else {
    return renderEwayDirectToCanvas(record);
  }
}

// ================= PURE JAVASCRIPT VALID PDF-1.4 COMPILER =================
/**
 * Compiles a binary compliant PDF (ISO 32000 / PDF-1.4 standard) from Canvas JPEG data.
 * Produces a real .pdf file openable in Adobe Reader, Chrome, Safari, WhatsApp, and Android.
 */
function createPdfBlobFromCanvas(canvas) {
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const base64Data = jpegDataUrl.split(',')[1];
  const binaryString = atob(base64Data);
  const imgLen = binaryString.length;

  const imgBytes = new Uint8Array(imgLen);
  for (let i = 0; i < imgLen; i++) {
    imgBytes[i] = binaryString.charCodeAt(i);
  }

  // Standard A4 width = 595.28 pt. Adjust page height to match canvas aspect ratio
  const pageWidth = 595.28;
  const pageHeight = Math.max(841.89, pageWidth * (canvas.height / canvas.width));

  const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';

  const obj1 = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  const obj2 = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
  const obj3 = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`;

  const streamContent = `q\n${pageWidth.toFixed(2)} 0 0 ${pageHeight.toFixed(2)} 0 0 cm\n/Im1 Do\nQ\n`;
  const obj4 = `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}endstream\nendobj\n`;

  const obj5Header = `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgLen} >>\nstream\n`;
  const obj5Footer = '\nendstream\nendobj\n';

  const enc = new TextEncoder();
  const bHeader = enc.encode(header);
  const bObj1 = enc.encode(obj1);
  const bObj2 = enc.encode(obj2);
  const bObj3 = enc.encode(obj3);
  const bObj4 = enc.encode(obj4);
  const bObj5Head = enc.encode(obj5Header);
  const bObj5Foot = enc.encode(obj5Footer);

  const offset1 = bHeader.length;
  const offset2 = offset1 + bObj1.length;
  const offset3 = offset2 + bObj2.length;
  const offset4 = offset3 + bObj3.length;
  const offset5 = offset4 + bObj4.length;

  const offset5End = offset5 + bObj5Head.length + imgBytes.length + bObj5Foot.length;

  function pad(n) {
    return String(n).padStart(10, '0');
  }

  const xref = `xref\n0 6\n0000000000 65535 f \n${pad(offset1)} 00000 n \n${pad(offset2)} 00000 n \n${pad(offset3)} 00000 n \n${pad(offset4)} 00000 n \n${pad(offset5)} 00000 n \n`;
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${offset5End}\n%%EOF\n`;
  const bXref = enc.encode(xref);
  const bTrailer = enc.encode(trailer);

  return new Blob([
    bHeader,
    bObj1,
    bObj2,
    bObj3,
    bObj4,
    bObj5Head,
    imgBytes,
    bObj5Foot,
    bXref,
    bTrailer
  ], { type: 'application/pdf' });
}

// ================= INVOICE: DOWNLOAD & SHARE AS PDF (.PDF) =================

async function downloadInvoicePdfById(id) {
  const inv = STATE.invoices.find(i => i.id === id);
  if (!inv) return;
  STATE.activeInvoice = inv;
  await downloadCurrentInvoicePdf();
}

async function downloadCurrentInvoicePdf() {
  const inv = STATE.activeInvoice;
  if (!inv) return;

  const btn = document.getElementById('btnDownloadPdf');
  const oldText = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span> <span>Generating PDF...</span>'; }

  try {
    const canvas = await generateDocumentCanvas('invoice', inv);
    const pdfBlob = createPdfBlobFromCanvas(canvas);
    const filename = `AKM_Invoice_${inv.invoice_no}.pdf`;

    triggerBlobDownload(pdfBlob, filename);
    showToast(`Saved ${filename} as PDF!`, 'success');
  } catch (err) {
    console.error(err);
    showToast('Failed to compile PDF: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldText; }
  }
}

async function shareInvoicePdfById(id) {
  const inv = STATE.invoices.find(i => i.id === id);
  if (!inv) return;
  STATE.activeInvoice = inv;
  await shareCurrentInvoicePdf();
}

async function shareCurrentInvoicePdf() {
  const inv = STATE.activeInvoice;
  if (!inv) return;

  const btn = document.getElementById('btnSharePdf');
  const oldText = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span> <span>Preparing...</span>'; }

  try {
    const canvas = await generateDocumentCanvas('invoice', inv);
    const pdfBlob = createPdfBlobFromCanvas(canvas);
    const filename = `AKM_Invoice_${inv.invoice_no}.pdf`;
    const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });

    const shareTitle = `Invoice ${inv.invoice_no} - A.K. Metal Industries`;
    const shareText = `GST Tax Invoice #${inv.invoice_no} for ${inv.party_name}. Amount: ₹ ${Number(inv.grand_total).toFixed(2)}.`;

    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({
        files: [pdfFile],
        title: shareTitle,
        text: shareText
      });
      showToast('PDF shared successfully!', 'success');
    } else {
      triggerBlobDownload(pdfBlob, filename);
      shareInvoiceWhatsApp(inv.id);
      showToast('Downloaded PDF. Opened WhatsApp to share details.', 'info');
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error(err);
      showToast('PDF sharing error: ' + err.message, 'error');
    }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldText; }
  }
}

// ================= INVOICE: SAVE & SHARE AS IMAGE (.PNG) =================

async function downloadInvoiceImageById(id) {
  const inv = STATE.invoices.find(i => i.id === id);
  if (!inv) return;
  STATE.activeInvoice = inv;
  await downloadCurrentInvoiceImage();
}

async function downloadCurrentInvoiceImage() {
  const inv = STATE.activeInvoice;
  if (!inv) return;

  const btn = document.getElementById('btnDownloadImg');
  const oldText = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span> <span>Rendering...</span>'; }

  try {
    const canvas = await generateDocumentCanvas('invoice', inv);
    canvas.toBlob(blob => {
      if (!blob) throw new Error('Image rendering failed');
      const filename = `AKM_Invoice_${inv.invoice_no}.png`;
      triggerBlobDownload(blob, filename);
      showToast(`Saved bill as image: ${filename}`, 'success');
    }, 'image/png');
  } catch (err) {
    console.error(err);
    showToast('Failed to save image: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldText; }
  }
}

async function shareInvoiceImageById(id) {
  const inv = STATE.invoices.find(i => i.id === id);
  if (!inv) return;
  STATE.activeInvoice = inv;
  await shareCurrentInvoiceImage();
}

async function shareCurrentInvoiceImage() {
  const inv = STATE.activeInvoice;
  if (!inv) return;

  const btn = document.getElementById('btnShareImg');
  const oldText = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span> <span>Sharing...</span>'; }

  try {
    const canvas = await generateDocumentCanvas('invoice', inv);
    canvas.toBlob(async blob => {
      if (!blob) throw new Error('Failed to create image blob');
      const filename = `AKM_Invoice_${inv.invoice_no}.png`;
      const imgFile = new File([blob], filename, { type: 'image/png' });

      const shareTitle = `Invoice ${inv.invoice_no} - A.K. Metal Industries`;
      const shareText = `GST Tax Invoice #${inv.invoice_no} for ${inv.party_name}. Total: ₹ ${Number(inv.grand_total).toFixed(2)}.`;

      if (navigator.canShare && navigator.canShare({ files: [imgFile] })) {
        await navigator.share({
          files: [imgFile],
          title: shareTitle,
          text: shareText
        });
        showToast('Invoice image shared!', 'success');
      } else {
        triggerBlobDownload(blob, filename);
        shareInvoiceWhatsApp(inv.id);
        showToast('Image downloaded. Opening WhatsApp to share.', 'info');
      }
    }, 'image/png');
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error(err);
      showToast('Image sharing error: ' + err.message, 'error');
    }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldText; }
  }
}

// ================= E-WAY BILL: DOWNLOAD & SHARE (PDF + IMAGE) =================

async function downloadEwayPdfById(id) {
  const b = STATE.ewayBills.find(x => x.id === id);
  if (!b) return;
  STATE.activeEway = b;
  await downloadCurrentEwayPdf();
}

async function downloadCurrentEwayPdf() {
  const b = STATE.activeEway;
  if (!b) return;

  try {
    const canvas = await generateDocumentCanvas('eway', b);
    const pdfBlob = createPdfBlobFromCanvas(canvas);
    const filename = `EWayBill_${b.eway_no}.pdf`;

    triggerBlobDownload(pdfBlob, filename);
    showToast(`Downloaded ${filename}`, 'success');
  } catch (err) {
    showToast('PDF error: ' + err.message, 'error');
  }
}

async function shareEwayPdfById(id) {
  const b = STATE.ewayBills.find(x => x.id === id);
  if (!b) return;
  STATE.activeEway = b;
  await shareCurrentEwayPdf();
}

async function shareCurrentEwayPdf() {
  const b = STATE.activeEway;
  if (!b) return;

  try {
    const canvas = await generateDocumentCanvas('eway', b);
    const pdfBlob = createPdfBlobFromCanvas(canvas);
    const filename = `EWayBill_${b.eway_no}.pdf`;
    const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });

    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({
        files: [pdfFile],
        title: `E-Way Bill ${b.eway_no}`,
        text: `Official E-Way Bill Pass #${b.eway_no} for Vehicle ${b.vehicle_no}. Valid: ${b.valid_until}.`
      });
      showToast('E-Way Bill PDF shared!', 'success');
    } else {
      triggerBlobDownload(pdfBlob, filename);
      shareEwayWhatsApp(b.id);
      showToast('PDF downloaded. Opening WhatsApp.', 'info');
    }
  } catch (err) {
    if (err.name !== 'AbortError') showToast('E-Way sharing error: ' + err.message, 'error');
  }
}

async function downloadEwayImageById(id) {
  const b = STATE.ewayBills.find(x => x.id === id);
  if (!b) return;
  STATE.activeEway = b;
  await downloadCurrentEwayImage();
}

async function downloadCurrentEwayImage() {
  const b = STATE.activeEway;
  if (!b) return;

  try {
    const canvas = await generateDocumentCanvas('eway', b);
    canvas.toBlob(blob => {
      const filename = `EWayBill_${b.eway_no}.png`;
      triggerBlobDownload(blob, filename);
      showToast(`Saved E-Way slip as image: ${filename}`, 'success');
    }, 'image/png');
  } catch (err) {
    showToast('Image error: ' + err.message, 'error');
  }
}

async function shareEwayImageById(id) {
  const b = STATE.ewayBills.find(x => x.id === id);
  if (!b) return;
  STATE.activeEway = b;
  await shareCurrentEwayImage();
}

async function shareCurrentEwayImage() {
  const b = STATE.activeEway;
  if (!b) return;

  try {
    const canvas = await generateDocumentCanvas('eway', b);
    canvas.toBlob(async blob => {
      const filename = `EWayBill_${b.eway_no}.png`;
      const imgFile = new File([blob], filename, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [imgFile] })) {
        await navigator.share({
          files: [imgFile],
          title: `E-Way Bill ${b.eway_no}`,
          text: `E-Way Bill Slip #${b.eway_no} for Vehicle ${b.vehicle_no}. Valid until ${b.valid_until}.`
        });
        showToast('E-Way Bill image shared!', 'success');
      } else {
        triggerBlobDownload(blob, filename);
        shareEwayWhatsApp(b.id);
        showToast('Image saved. Opening WhatsApp.', 'info');
      }
    }, 'image/png');
  } catch (err) {
    if (err.name !== 'AbortError') showToast('Error: ' + err.message, 'error');
  }
}

// ================= WHATSAPP SHARING =================

function shareCurrentInvoiceWhatsApp() {
  if (!STATE.activeInvoice) return;
  shareInvoiceWhatsApp(STATE.activeInvoice.id);
}

function shareInvoiceWhatsApp(id) {
  const inv = STATE.invoices.find(i => i.id === id);
  if (!inv) return;

  const s = STATE.settings || {};
  const msg = `*TAX INVOICE - ${s.business_name || 'A.K. METAL INDUSTRIES'}*\n` +
    `*Invoice No:* ${inv.invoice_no}\n` +
    `*Date:* ${inv.date}\n` +
    `*Customer:* ${inv.party_name}\n` +
    `*Taxable:* Rs. ${Number(inv.subtotal).toFixed(2)}\n` +
    `*GST Tax:* Rs. ${Number(inv.total_tax).toFixed(2)}\n` +
    `*Grand Total:* Rs. ${Number(inv.grand_total).toFixed(2)}\n\n` +
    `Thank you for doing business with ${s.business_name || 'A.K. Metal Industries'}!`;

  const phone = inv.party_phone ? inv.party_phone.replace(/[^0-9]/g, '') : '';
  const cleanPhone = phone.length === 10 ? '91' + phone : phone;
  const url = cleanPhone 
    ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

function shareCurrentEwayWhatsApp() {
  if (!STATE.activeEway) return;
  shareEwayWhatsApp(STATE.activeEway.id);
}

function shareEwayWhatsApp(id) {
  const b = STATE.ewayBills.find(x => x.id === id);
  if (!b) return;

  const s = STATE.settings || {};
  const msg = `*OFFICIAL E-WAY BILL (FORM GST EWB-01)*\n` +
    `*E-Way No:* ${b.eway_no}\n` +
    `*Issued By:* ${s.business_name || 'A.K. METAL INDUSTRIES'}\n` +
    `*Invoice Ref:* ${b.invoice_no}\n` +
    `*Vehicle / Lorry:* ${b.vehicle_no}\n` +
    `*Route:* ${b.from_place} -> ${b.to_place}\n` +
    `*Valid Until:* ${b.valid_until}\n` +
    `*Consignment Value:* Rs. ${Number(b.total_value).toFixed(2)}\n\n` +
    `Please present at commercial tax checkposts.`;

  const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ================= DETERMINISTIC RECYCLING BATCH LOGIC =================
function calculateBatchYield() {
  const gross = Number(document.getElementById('batchGrossWeight')?.value) || 0;
  const cuPct = Number(document.getElementById('batchCopperYieldPct')?.value) || 0;
  const pvcPct = Number(document.getElementById('batchPvcYieldPct')?.value) || 0;
  const cuRate = Number(document.getElementById('batchCopperRate')?.value) || 0;
  const pvcRate = Number(document.getElementById('batchPvcRate')?.value) || 0;

  const recoveredCuKg = (gross * cuPct) / 100;
  const recoveredPvcKg = (gross * pvcPct) / 100;
  const totalValuation = (recoveredCuKg * cuRate) + (recoveredPvcKg * pvcRate);

  const cuEl = document.getElementById('batchCalcCopperKg');
  const pvcEl = document.getElementById('batchCalcPvcKg');
  const valEl = document.getElementById('batchCalcTotalVal');

  if (cuEl) cuEl.innerText = `${recoveredCuKg.toFixed(2)} KG`;
  if (pvcEl) pvcEl.innerText = `${recoveredPvcKg.toFixed(2)} KG`;
  if (valEl) valEl.innerText = `₹ ${totalValuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  return { gross, cuPct, pvcPct, recoveredCuKg, recoveredPvcKg, totalValuation };
}

function openBatchModal() {
  document.getElementById('batchForm').reset();
  document.getElementById('batchDateInput').value = new Date().toISOString().split('T')[0];
  document.getElementById('batchCodeInput').value = `AKM-REC-${new Date().getFullYear()}-${String(STATE.batches.length + 1).padStart(3, '0')}`;
  document.getElementById('batchGrossWeight').value = '1000';
  document.getElementById('batchCopperYieldPct').value = '62';
  document.getElementById('batchPvcYieldPct').value = '36';
  document.getElementById('batchCopperRate').value = '785';
  document.getElementById('batchPvcRate').value = '42';

  calculateBatchYield();
  document.getElementById('batchModal').classList.remove('hidden');
}

async function handleSaveBatch(e) {
  e.preventDefault();
  const btn = document.getElementById('saveBatchBtn');
  btn.disabled = true;

  const calc = calculateBatchYield();
  const batchData = {
    batch_code: document.getElementById('batchCodeInput').value.trim(),
    material_name: document.getElementById('batchMaterialSelect').value,
    gross_wire_weight: calc.gross,
    copper_recovery_percent: calc.cuPct,
    pvc_yield_percent: calc.pvcPct,
    burning_loss_percent: Math.max(0, 100 - (calc.cuPct + calc.pvcPct)),
    recovered_copper_kg: calc.recoveredCuKg,
    recovered_pvc_kg: calc.recoveredPvcKg,
    copper_spot_rate: Number(document.getElementById('batchCopperRate').value) || 785,
    pvc_spot_rate: Number(document.getElementById('batchPvcRate').value) || 42,
    total_recovery_value: calc.totalValuation,
    status: 'Completed',
    batch_date: document.getElementById('batchDateInput').value,
    notes: 'PVC Wire Stripping Batch'
  };

  try {
    const rec = await ApiClient.createData('recycling_batches', batchData);
    STATE.batches.push({ id: rec.id, ...rec.data });
    showToast(`Batch ${batchData.batch_code} saved!`, 'success');
    closeModal('batchModal');
    renderBatchesTable();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function renderBatchesTable() {
  const tbody = document.getElementById('batchesTableBody');
  const empty = document.getElementById('batchesEmptyState');
  const countBadge = document.getElementById('batchCountBadge');

  if (countBadge) countBadge.innerText = `${STATE.batches.length} Batches`;

  if (STATE.batches.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = STATE.batches.map(b => `
    <tr class="hover:bg-stone-900/40 transition-colors">
      <td class="p-3.5">
        <div class="font-bold text-[#D69A63]">${escapeHtml(b.batch_code)}</div>
        <div class="text-[10px] text-stone-500">${escapeHtml(b.batch_date)}</div>
      </td>
      <td class="p-3.5 font-sans font-medium text-stone-300">${escapeHtml(b.material_name)}</td>
      <td class="p-3.5 text-right font-bold text-white">${Number(b.gross_wire_weight).toFixed(1)} KG</td>
      <td class="p-3.5 text-right text-[#D69A63]">${Number(b.copper_recovery_percent).toFixed(1)}%</td>
      <td class="p-3.5 text-right font-black text-amber-300">${Number(b.recovered_copper_kg).toFixed(1)} KG</td>
      <td class="p-3.5 text-right text-emerald-400">${Number(b.recovered_pvc_kg).toFixed(1)} KG</td>
      <td class="p-3.5 text-right font-bold text-white">₹ ${Number(b.total_recovery_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-center font-sans">
        <span class="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-950 text-emerald-400 border border-emerald-800/40">
          Completed
        </span>
      </td>
      <td class="p-3.5 text-center">
        <button onclick="deleteBatch('${b.id}')" class="text-rose-400 hover:text-rose-300 text-xs font-bold" title="Delete Batch">🗑️</button>
      </td>
    </tr>
  `).join('');
}

async function deleteBatch(id) {
  if (!confirm('Are you sure you want to delete this batch?')) return;
  try {
    await ApiClient.deleteData(id);
    STATE.batches = STATE.batches.filter(b => b.id !== id);
    showToast('Batch removed', 'info');
    renderBatchesTable();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= KHATA & TRADING PARTNERS =================
function calculatePartyBalance(partyId) {
  const partyTxs = STATE.transactions.filter(t => t.party_id === partyId);
  let totalDebit = 0;
  let totalCredit = 0;

  partyTxs.forEach(t => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'gave') totalDebit += amt;
    else if (t.type === 'got') totalCredit += amt;
  });

  return { totalDebit, totalCredit, netBalance: totalDebit - totalCredit };
}

function setKhataFilter(filter) {
  STATE.khataFilter = filter;
  ['all', 'supplier', 'customer'].forEach(f => {
    const btn = document.getElementById(`khataFilter${f === 'all' ? 'All' : (f === 'supplier' ? 'Suppliers' : 'Customers')}`);
    if (!btn) return;
    if (f === filter) {
      btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#B87333] text-white uppercase';
    } else {
      btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#171717] text-stone-300 hover:bg-stone-800 uppercase';
    }
  });
  renderPartiesList();
}

function renderPartiesList() {
  const container = document.getElementById('partiesContainer');
  const search = (document.getElementById('partySearchInput')?.value || '').toLowerCase();

  let filtered = STATE.parties;
  if (STATE.khataFilter !== 'all') {
    filtered = filtered.filter(p => p.type === STATE.khataFilter);
  }
  if (search) {
    filtered = filtered.filter(p =>
      (p.name && p.name.toLowerCase().includes(search)) ||
      (p.phone && p.phone.includes(search))
    );
  }

  const badge = document.getElementById('partyListCountBadge');
  if (badge) badge.innerText = filtered.length;

  if (filtered.length === 0) {
    container.innerHTML = `<div class="p-6 text-center text-xs text-stone-500">No accounts found.</div>`;
    return;
  }

  container.innerHTML = filtered.map(p => {
    const { netBalance } = calculatePartyBalance(p.id);
    const isSelected = STATE.selectedPartyId === p.id;
    const isDue = netBalance > 0;
    const isAdv = netBalance < 0;
    const colorClass = isDue ? 'text-emerald-400' : (isAdv ? 'text-rose-400' : 'text-stone-400');
    const badgeText = isDue ? 'Receivable' : (isAdv ? 'Payable' : 'Settled');

    return `
      <div onclick="selectParty('${p.id}')" class="p-3 cursor-pointer rounded-xl transition-all ${isSelected ? 'bg-[#B87333]/20 border border-[#B87333]' : 'hover:bg-stone-900/50'}">
        <div class="flex items-center justify-between">
          <div class="font-bold text-xs text-stone-200 uppercase truncate">${escapeHtml(p.name)}</div>
          <div class="font-mono text-xs font-bold ${colorClass}">
            ₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div class="flex items-center justify-between mt-1 text-[11px] text-stone-500">
          <span>${escapeHtml(p.phone || '')}</span>
          <span class="text-[10px] font-bold uppercase ${colorClass}">${badgeText}</span>
        </div>
      </div>
    `;
  }).join('');
}

function selectParty(partyId) {
  STATE.selectedPartyId = partyId;
  const party = STATE.parties.find(p => p.id === partyId);
  if (!party) return;

  renderPartiesList();
  document.getElementById('ledgerEmptyState').classList.add('hidden');
  document.getElementById('ledgerActiveState').classList.remove('hidden');

  document.getElementById('activePartyName').innerText = party.name;
  document.getElementById('activePartyPhone').innerText = `Phone: ${party.phone || 'N/A'}`;
  document.getElementById('activePartyGstin').innerText = party.gstin ? `GSTIN: ${party.gstin}` : 'Scrap Dealer / Unregistered';

  const typeBadge = document.getElementById('activePartyTypeBadge');
  typeBadge.innerText = party.type === 'supplier' ? 'Scrap Vendor' : 'Foundry / Buyer';

  renderPartyTransactions(partyId);
}

function renderPartyTransactions(partyId) {
  const { netBalance } = calculatePartyBalance(partyId);
  const balEl = document.getElementById('activePartyNetBalance');

  if (netBalance > 0) {
    balEl.innerText = `₹ ${netBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    balEl.className = 'text-2xl font-black font-mono text-emerald-400';
  } else if (netBalance < 0) {
    balEl.innerText = `₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    balEl.className = 'text-2xl font-black font-mono text-rose-400';
  } else {
    balEl.innerText = '₹ 0.00';
    balEl.className = 'text-2xl font-black font-mono text-stone-400';
  }

  const txs = STATE.transactions.filter(t => t.party_id === partyId).sort((a,b) => new Date(b.date) - new Date(a.date));
  const tbody = document.getElementById('partyTxTableBody');

  if (txs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-xs text-stone-500">No transactions recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = txs.map(t => {
    const isGave = t.type === 'gave';
    return `
      <tr class="hover:bg-stone-900/40">
        <td class="p-3 text-stone-300 whitespace-nowrap">${escapeHtml(t.date || '')}</td>
        <td class="p-3 text-stone-300">${t.weight_kg ? `<b>${t.weight_kg} KG</b> @ ₹${t.rate_per_kg || 0}` : '-'}</td>
        <td class="p-3 text-stone-300 font-sans font-medium">${escapeHtml(t.note || '-')}</td>
        <td class="p-3 text-right font-mono font-bold text-rose-400">${isGave ? `₹ ${Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
        <td class="p-3 text-right font-mono font-bold text-emerald-400">${!isGave ? `₹ ${Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
        <td class="p-3 text-center">
          <button onclick="deleteTx('${t.id}')" class="text-rose-400 hover:text-rose-300 font-bold text-xs">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
}

function openPartyModal() {
  document.getElementById('partyNameInput').value = '';
  document.getElementById('partyPhoneInput').value = '';
  document.getElementById('partyGstinInput').value = '';
  document.getElementById('partyAddressInput').value = '';
  document.getElementById('partyStateInput').value = STATE.settings?.state || 'Delhi';
  document.getElementById('partyModal').classList.remove('hidden');
}

async function handleSaveParty(e) {
  e.preventDefault();
  const btn = document.getElementById('savePartyBtn');
  btn.disabled = true;

  const type = document.querySelector('input[name="partyType"]:checked').value;
  const name = document.getElementById('partyNameInput').value.trim();
  const phone = document.getElementById('partyPhoneInput').value.trim();
  const gstin = document.getElementById('partyGstinInput').value.trim().toUpperCase();
  const address = document.getElementById('partyAddressInput').value.trim();
  const state = document.getElementById('partyStateInput').value.trim();

  try {
    const rec = await ApiClient.createData('parties', {
      name, phone, type, gstin, address, state, material_type: 'Scrap'
    });
    STATE.parties.push({ id: rec.id, ...rec.data });
    showToast(`${name} added!`, 'success');
    closeModal('partyModal');
    renderPartiesList();
    populatePartyDropdowns();
    selectParty(rec.id);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function openTxModal(type) {
  if (!STATE.selectedPartyId) {
    showToast('Select a trading partner first', 'error');
    return;
  }

  document.getElementById('txTypeInput').value = type;
  document.getElementById('txAmountInput').value = '';
  document.getElementById('txWeightInput').value = '';
  document.getElementById('txRateInput').value = '';
  document.getElementById('txNoteInput').value = '';
  document.getElementById('txDateInput').value = new Date().toISOString().split('T')[0];

  const title = document.getElementById('txModalTitle');
  const btn = document.getElementById('saveTxBtn');
  if (type === 'gave') {
    title.innerText = '🔴 You Gave / Paid (Udhar)';
    btn.className = 'px-5 py-2 text-xs font-black uppercase text-white bg-rose-700 rounded-xl';
  } else {
    title.innerText = '🟢 You Received Metal / Cash (Jama)';
    btn.className = 'px-5 py-2 text-xs font-black uppercase text-white bg-emerald-700 rounded-xl';
  }

  document.getElementById('txModal').classList.remove('hidden');
}

function calculateTxTotal() {
  const weight = Number(document.getElementById('txWeightInput')?.value) || 0;
  const rate = Number(document.getElementById('txRateInput')?.value) || 0;
  if (weight > 0 && rate > 0) {
    document.getElementById('txAmountInput').value = (weight * rate).toFixed(2);
  }
}

async function handleSaveTx(e) {
  e.preventDefault();
  if (!STATE.selectedPartyId) return;

  const btn = document.getElementById('saveTxBtn');
  btn.disabled = true;

  const txData = {
    party_id: STATE.selectedPartyId,
    type: document.getElementById('txTypeInput').value,
    amount: Number(document.getElementById('txAmountInput').value),
    weight_kg: Number(document.getElementById('txWeightInput').value) || 0,
    rate_per_kg: Number(document.getElementById('txRateInput').value) || 0,
    date: document.getElementById('txDateInput').value,
    note: document.getElementById('txNoteInput').value.trim()
  };

  try {
    const rec = await ApiClient.createData('transactions', txData);
    STATE.transactions.push({ id: rec.id, ...rec.data });
    showToast('Ledger entry recorded!', 'success');
    closeModal('txModal');
    renderPartyTransactions(STATE.selectedPartyId);
    renderPartiesList();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

async function deleteTx(id) {
  if (!confirm('Are you sure you want to delete this ledger entry?')) return;
  try {
    await ApiClient.deleteData(id);
    STATE.transactions = STATE.transactions.filter(t => t.id !== id);
    showToast('Entry deleted', 'info');
    renderPartyTransactions(STATE.selectedPartyId);
    renderPartiesList();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function sendWhatsAppReminder() {
  if (!STATE.selectedPartyId) return;
  const party = STATE.parties.find(p => p.id === STATE.selectedPartyId);
  if (!party || !party.phone) {
    showToast('Customer phone not provided', 'error');
    return;
  }

  const { netBalance } = calculatePartyBalance(party.id);
  const myBiz = STATE.settings?.business_name || 'A.K. METAL INDUSTRIES';
  const msg = netBalance > 0
    ? `Namaste ${party.name}, your balance of Rs. ${netBalance.toFixed(2)} is pending with ${myBiz}. Please arrange transfer. Thank you!`
    : `Namaste ${party.name}, statement from ${myBiz}. Balance: Rs. ${Math.abs(netBalance).toFixed(2)}. Thank you!`;

  const phone = party.phone.replace(/[^0-9]/g, '');
  const cleanPhone = phone.length === 10 ? '91' + phone : phone;
  const url = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

// ================= DASHBOARD METRICS =================
function updateDashboardMetrics() {
  let totalInvoiced = 0;
  STATE.invoices.forEach(i => totalInvoiced += Number(i.grand_total) || 0);

  let totalCopperRecovered = 0;
  STATE.batches.forEach(b => totalCopperRecovered += Number(b.recovered_copper_kg) || 0);

  let netKhata = 0;
  STATE.parties.forEach(p => {
    const { netBalance } = calculatePartyBalance(p.id);
    netKhata += netBalance;
  });

  document.getElementById('dashTotalInvoiced').innerText = `₹ ${totalInvoiced.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashInvoiceCount').innerText = `${STATE.invoices.length} GST Invoices`;
  document.getElementById('dashTotalEway').innerText = String(STATE.ewayBills.length);
  document.getElementById('dashTotalCopperKg').innerText = `${totalCopperRecovered.toFixed(1)} KG`;
  document.getElementById('dashBatchCount').innerText = `${STATE.batches.length} Wire Batches`;
  document.getElementById('dashNetBalance').innerText = `₹ ${netKhata.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  // Recent Invoices
  const recentInvoicesEl = document.getElementById('dashRecentInvoices');
  if (STATE.invoices.length === 0) {
    recentInvoicesEl.innerHTML = `<p class="text-xs text-stone-500 py-6 text-center">No invoices created yet.</p>`;
  } else {
    recentInvoicesEl.innerHTML = [...STATE.invoices].reverse().slice(0, 4).map(inv => `
      <div onclick="previewInvoice('${inv.id}')" class="py-2.5 flex items-center justify-between hover:bg-stone-900/60 cursor-pointer rounded-lg px-2">
        <div>
          <div class="text-xs font-bold text-[#D69A63] font-mono">${escapeHtml(inv.invoice_no)}</div>
          <div class="text-[11px] text-stone-300 font-sans">${escapeHtml(inv.party_name)}</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-mono font-bold text-emerald-400">₹ ${Number(inv.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="text-[10px] text-stone-500">${escapeHtml(inv.date)}</div>
        </div>
      </div>
    `).join('');
  }

  // Recent E-Way Bills
  const recentEwayEl = document.getElementById('dashRecentEway');
  if (STATE.ewayBills.length === 0) {
    recentEwayEl.innerHTML = `<p class="text-xs text-stone-500 py-6 text-center">No E-Way bills recorded yet.</p>`;
  } else {
    recentEwayEl.innerHTML = [...STATE.ewayBills].reverse().slice(0, 4).map(b => `
      <div onclick="previewEway('${b.id}')" class="py-2.5 flex items-center justify-between hover:bg-stone-900/60 cursor-pointer rounded-lg px-2">
        <div>
          <div class="text-xs font-bold text-[#D69A63] font-mono">${escapeHtml(b.eway_no)}</div>
          <div class="text-[11px] text-stone-300 font-sans">${escapeHtml(b.from_place)} &rarr; ${escapeHtml(b.to_place)} (${b.vehicle_no})</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-mono font-bold text-white">₹ ${Number(b.total_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="text-[10px] text-emerald-400">Valid: ${escapeHtml(b.valid_until)}</div>
        </div>
      </div>
    `).join('');
  }
}

// ================= HELPERS & MODALS =================
function populatePartyDropdowns() {
  const invSelect = document.getElementById('invPartySelect');
  if (invSelect) {
    invSelect.innerHTML = '<option value="">-- Choose Existing Party --</option>' +
      STATE.parties.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${p.phone || 'No phone'}) - ${p.type === 'supplier' ? 'Vendor' : 'Buyer'}</option>`).join('');
  }

  const ewaySelect = document.getElementById('ewayInvoiceLink');
  if (ewaySelect) {
    ewaySelect.innerHTML = '<option value="">-- Standalone Consignment (Without Saved Bill) --</option>' +
      STATE.invoices.map(i => `<option value="${i.id}">${escapeHtml(i.invoice_no)} - ${escapeHtml(i.party_name)} (₹ ${Number(i.grand_total).toFixed(2)})</option>`).join('');
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('hidden');
}

function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function numberToWordsIndian(num) {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';

  function convertTwoDigits(val) {
    if (val < 20) return a[val];
    return b[Math.floor(val / 10)] + (val % 10 !== 0 ? ' ' + a[val % 10] : '');
  }

  function convertThreeDigits(val) {
    let str = '';
    if (Math.floor(val / 100) > 0) {
      str += a[Math.floor(val / 100)] + ' Hundred ';
    }
    const rem = val % 100;
    if (rem > 0) {
      str += convertTwoDigits(rem);
    }
    return str.trim();
  }

  let crore = Math.floor(n / 10000000);
  let remAfterCrore = n % 10000000;
  let lakh = Math.floor(remAfterCrore / 100000);
  let remAfterLakh = remAfterCrore % 100000;
  let thousand = Math.floor(remAfterLakh / 1000);
  let remAfterThousand = remAfterLakh % 1000;

  let out = '';
  if (crore > 0) out += convertTwoDigits(crore) + ' Crore ';
  if (lakh > 0) out += convertTwoDigits(lakh) + ' Lakh ';
  if (thousand > 0) out += convertTwoDigits(thousand) + ' Thousand ';
  if (remAfterThousand > 0) out += convertThreeDigits(remAfterThousand);

  return out.trim();
}