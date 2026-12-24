/**
 * A.K. Metal Industries - Metal Trading & PVC Wire Recycling
 * Deterministic business math, scrap recovery calculations,
 * and integrated GST + E-Way Bill auto-generation, download, and sharing.
 */

// ================= GLOBAL CONFIG & STATE =================
const CONFIG = {
  apiBaseUrl: 'https://trumpledroid-api.cloudbeta28624.workers.dev',
  imageWorkerUrl: 'https://trumpledroid-image.cloudbeta28624.workers.dev',
  appName: 'akmetalindustries',
  appId: 'akmetalindustries',
  logoUrl: 'https://trumpledroidweb.github.io/userimages/logo.png'
};

const STATE = {
  token: localStorage.getItem('akmetal_token') || null,
  user: null,
  businessProfile: null,
  parties: [],
  transactions: [],
  batches: [],
  invoices: [],
  ewayBills: [],
  selectedPartyId: null,
  khataFilter: 'all',
  activeViewingInvoice: null,
  activeViewingEway: null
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
  checkAuthSession();
});

// ================= API & IMAGE WORKER CLIENT =================
const ApiClient = {
  getHeaders(withAuth = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (withAuth && STATE.token) {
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
        headers: this.getHeaders(true)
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

  // Generic /data endpoints
  async createData(collection, data) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        collection,
        data
      })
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
      headers: this.getHeaders(true)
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
      headers: this.getHeaders(true),
      body: JSON.stringify({
        id,
        data
      })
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
      headers: this.getHeaders(true)
    });
    const json = await res.json();
    if (!json.success) {
      throw new Error(json.error || json.message || 'Delete failed');
    }
    return json;
  },

  // Private Image Worker (Weighbridge Slips)
  async uploadImage(fileBlob) {
    const formData = new FormData();
    formData.append('image', fileBlob);
    const res = await fetch(`${CONFIG.imageWorkerUrl}/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${STATE.token}`
      },
      body: formData
    });
    const json = await res.json();
    if (!json.success || !json.image || !json.image.id) {
      throw new Error(json.error || json.message || 'Weighbridge slip upload failed');
    }
    return json.image.id;
  },

  async getImageBlobUrl(imageId) {
    const res = await fetch(`${CONFIG.imageWorkerUrl}/image?id=${encodeURIComponent(imageId)}`, {
      headers: {
        'Authorization': `Bearer ${STATE.token}`
      }
    });
    if (!res.ok) throw new Error('Could not load slip image');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }
};

// ================= UI NOTIFICATIONS =================
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  const bg = type === 'success' ? 'bg-[#b87333] text-black font-black' : (type === 'error' ? 'bg-rose-600 text-white font-bold' : 'bg-stone-800 text-stone-200');
  toast.className = `${bg} text-xs sm:text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 transform transition-all duration-300 pointer-events-auto border border-stone-800`;
  toast.innerHTML = `<span>${type === 'success' ? '✓' : (type === 'error' ? '✕' : 'ℹ')}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ================= EVENT LISTENERS SETUP =================
function setupEventListeners() {
  // Auth Form Toggling
  document.getElementById('tabLoginBtn')?.addEventListener('click', () => toggleAuthForm('login'));
  document.getElementById('tabRegisterBtn')?.addEventListener('click', () => toggleAuthForm('register'));

  // Auth Forms
  document.getElementById('loginForm')?.addEventListener('submit', handleLogin);
  document.getElementById('registerForm')?.addEventListener('submit', handleRegister);

  // Forgot Password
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

  // Top Nav tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      const target = e.currentTarget.getAttribute('data-target');
      switchTab(target);
    });
  });

  // Logout
  document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);

  // Business Profile Form
  document.getElementById('businessProfileForm')?.addEventListener('submit', handleSaveProfile);

  // Party Form
  document.getElementById('partyForm')?.addEventListener('submit', handleSaveParty);

  // Transaction Form & Weighbridge File upload
  document.getElementById('txForm')?.addEventListener('submit', handleSaveTx);
  document.getElementById('txRateInput')?.addEventListener('input', calculateTxTotal);
  document.getElementById('txWeightInput')?.addEventListener('input', calculateTxTotal);
  document.getElementById('txSlipFileInput')?.addEventListener('change', handleSlipFileUpload);

  // Wire Recycling Batch Form & Live Calculations
  document.getElementById('batchForm')?.addEventListener('submit', handleSaveBatch);
  ['batchGrossWeight', 'batchCopperYieldPct', 'batchPvcYieldPct', 'batchCopperRate', 'batchPvcRate'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', calculateBatchYield);
  });

  // GST Invoice Form & Dynamic Calculations
  document.getElementById('invoiceForm')?.addEventListener('submit', handleSaveInvoice);
  document.getElementById('invTaxTypeInput')?.addEventListener('change', calculateInvoiceTotals);
  document.getElementById('invPartySelect')?.addEventListener('change', handleInvoicePartySelect);

  // Auto-Generate E-Way toggle inside Invoice Form
  document.getElementById('autoGenEwayCheck')?.addEventListener('change', (e) => {
    const fields = document.getElementById('autoEwayFields');
    if (fields) {
      if (e.target.checked) fields.classList.remove('hidden');
      else fields.classList.add('hidden');
    }
  });

  // Standalone E-Way Form & Validation
  document.getElementById('ewayForm')?.addEventListener('submit', handleSaveEway);
  document.getElementById('ewayInvoiceLink')?.addEventListener('change', handleEwayInvoiceSelect);
  document.getElementById('ewayDistance')?.addEventListener('input', calculateEwayValidity);

  // Search Listeners
  document.getElementById('partySearchInput')?.addEventListener('input', renderPartiesList);
  document.getElementById('invoiceSearchInput')?.addEventListener('input', renderInvoicesTable);

  // WhatsApp Reminder in Khata
  document.getElementById('sendWhatsappBtn')?.addEventListener('click', sendWhatsAppReminder);

  // Download & Share Event Listeners in Preview Modals
  document.getElementById('downloadInvoicePdfBtn')?.addEventListener('click', () => {
    if (STATE.activeViewingInvoice) downloadInvoiceTextReceipt(STATE.activeViewingInvoice);
  });
  document.getElementById('shareInvoiceWhatsappBtn')?.addEventListener('click', () => {
    if (STATE.activeViewingInvoice) shareInvoice(STATE.activeViewingInvoice.id);
  });
  document.getElementById('downloadEwaySlipBtn')?.addEventListener('click', () => {
    if (STATE.activeViewingEway) downloadEwaySlipFile(STATE.activeViewingEway);
  });
  document.getElementById('shareEwayWhatsappBtn')?.addEventListener('click', () => {
    if (STATE.activeViewingEway) shareEway(STATE.activeViewingEway.id);
  });
}

// ================= AUTH WORKFLOWS =================
function toggleAuthForm(mode) {
  const loginForm = document.getElementById('loginForm');
  const regForm = document.getElementById('registerForm');
  const loginBtn = document.getElementById('tabLoginBtn');
  const regBtn = document.getElementById('tabRegisterBtn');

  if (mode === 'login') {
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    loginBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg bg-gradient-to-r from-[#c86432] to-[#b87333] text-black shadow-sm transition-all font-extrabold';
    regBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg text-stone-400 hover:text-stone-200 transition-all';
  } else {
    loginForm.classList.add('hidden');
    regForm.classList.remove('hidden');
    regBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg bg-gradient-to-r from-[#c86432] to-[#b87333] text-black shadow-sm transition-all font-extrabold';
    loginBtn.className = 'flex-1 py-2 text-xs font-bold uppercase rounded-lg text-stone-400 hover:text-stone-200 transition-all';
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
    submitBtn.innerText = 'Authorize & Access Plant Portal';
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
  showToast('Logged out from plant terminal', 'info');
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
  await loadAllPlantData();
}

// ================= TAB NAVIGATION =================
function switchTab(tabId) {
  document.querySelectorAll('.tab-pane').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById(tabId);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-tab').forEach(tab => {
    if (tab.getAttribute('data-target') === tabId) {
      tab.classList.add('active-tab');
    } else {
      tab.classList.remove('active-tab');
    }
  });

  if (tabId === 'tab-dashboard') updateDashboardMetrics();
  else if (tabId === 'tab-recycling') renderBatchesTable();
  else if (tabId === 'tab-khata') renderPartiesList();
  else if (tabId === 'tab-invoices') renderInvoicesTable();
  else if (tabId === 'tab-eway') renderEwayTable();
}

// ================= LOAD ALL CLOUD DATA =================
async function loadAllPlantData() {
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
      STATE.businessProfile = { id: profileRecs[0].id, ...profileRecs[0].data };
      populateProfileForm();
    } else {
      document.getElementById('profileWarningBanner').classList.remove('hidden');
    }

    STATE.parties = partyRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.transactions = txRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.batches = batchRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.invoices = invoiceRecs.map(r => ({ id: r.id, ...r.data }));
    STATE.ewayBills = ewayRecs.map(r => ({ id: r.id, ...r.data }));

    updateDashboardMetrics();
    renderBatchesTable();
    renderPartiesList();
    renderInvoicesTable();
    renderEwayTable();
    populatePartyDropdowns();
  } catch (err) {
    console.error('Data load error:', err);
    showToast('Failed to load cloud records', 'error');
  }
}

// ================= BUSINESS PROFILE =================
function populateProfileForm() {
  if (!STATE.businessProfile) return;
  const p = STATE.businessProfile;
  document.getElementById('profBusinessName').value = p.business_name || 'A.K. METAL INDUSTRIES';
  document.getElementById('profGstin').value = p.gstin || '';
  document.getElementById('profPhone').value = p.phone || '';
  document.getElementById('profEmail').value = p.email || '';
  document.getElementById('profAddress').value = p.address || '';
  document.getElementById('profState').value = p.state || '';
  document.getElementById('profStateCode').value = p.state_code || '';
  document.getElementById('profPlantLocation').value = p.plant_location || 'Scale Yard 1';
  document.getElementById('profBankName').value = p.bank_name || '';
  document.getElementById('profAccountNo').value = p.account_no || '';
  document.getElementById('profIfsc').value = p.ifsc || '';
  document.getElementById('profUpi').value = p.upi_id || '';

  if (p.business_name) {
    document.getElementById('navBusinessName').innerText = p.business_name;
  }
  if (p.plant_location) {
    document.getElementById('tickerPlantLocation').innerText = p.plant_location;
  }
  if (p.gstin) {
    const badge = document.getElementById('navGstinBadge');
    badge.classList.remove('hidden');
    badge.innerText = `GSTIN: ${p.gstin}`;
    document.getElementById('profileWarningBanner').classList.add('hidden');
  }
}

async function handleSaveProfile(e) {
  e.preventDefault();
  const btn = document.getElementById('saveProfileBtn');
  btn.disabled = true;
  btn.innerText = 'Updating Profile...';

  const data = {
    business_name: document.getElementById('profBusinessName').value.trim() || 'A.K. METAL INDUSTRIES',
    gstin: document.getElementById('profGstin').value.trim().toUpperCase(),
    phone: document.getElementById('profPhone').value.trim(),
    email: document.getElementById('profEmail').value.trim(),
    address: document.getElementById('profAddress').value.trim(),
    state: document.getElementById('profState').value.trim(),
    state_code: document.getElementById('profStateCode').value.trim(),
    plant_location: document.getElementById('profPlantLocation').value.trim(),
    bank_name: document.getElementById('profBankName').value.trim(),
    account_no: document.getElementById('profAccountNo').value.trim(),
    ifsc: document.getElementById('profIfsc').value.trim().toUpperCase(),
    upi_id: document.getElementById('profUpi').value.trim()
  };

  try {
    if (STATE.businessProfile && STATE.businessProfile.id) {
      await ApiClient.updateData(STATE.businessProfile.id, data);
      STATE.businessProfile = { id: STATE.businessProfile.id, ...data };
    } else {
      const rec = await ApiClient.createData('business_profile', data);
      STATE.businessProfile = { id: rec.id, ...rec.data };
    }
    populateProfileForm();
    showToast('A.K. Metal Industries profile updated!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Save Plant Profile';
  }
}

// ================= DETERMINISTIC RECYCLING CALCULATIONS =================
function calculateBatchYield() {
  const gross = Number(document.getElementById('batchGrossWeight')?.value) || 0;
  const cuPct = Number(document.getElementById('batchCopperYieldPct')?.value) || 0;
  const pvcPct = Number(document.getElementById('batchPvcYieldPct')?.value) || 0;
  const cuRate = Number(document.getElementById('batchCopperRate')?.value) || 0;
  const pvcRate = Number(document.getElementById('batchPvcRate')?.value) || 0;

  // Formula 1: Copper Recovery = (gross * cuPct) / 100
  const recoveredCuKg = (gross * cuPct) / 100;
  // Formula 2: PVC Recovery = (gross * pvcPct) / 100
  const recoveredPvcKg = (gross * pvcPct) / 100;

  const totalYieldPct = cuPct + pvcPct;
  const lossPct = Math.max(0, 100 - totalYieldPct);
  const lossKg = (gross * lossPct) / 100;

  // Formula 3: Valuation = (Cu * CuRate) + (PVC * PvcRate)
  const totalValuation = (recoveredCuKg * cuRate) + (recoveredPvcKg * pvcRate);

  const cuEl = document.getElementById('batchCalcCopperKg');
  const pvcEl = document.getElementById('batchCalcPvcKg');
  const lossEl = document.getElementById('batchCalcLossKg');
  const valEl = document.getElementById('batchCalcTotalVal');

  if (cuEl) cuEl.innerText = `${recoveredCuKg.toFixed(2)} KG`;
  if (pvcEl) pvcEl.innerText = `${recoveredPvcKg.toFixed(2)} KG`;
  if (lossEl) lossEl.innerText = `${lossKg.toFixed(2)} KG (${lossPct.toFixed(1)}%)`;
  if (valEl) valEl.innerText = `₹ ${totalValuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  return {
    gross,
    cuPct,
    pvcPct,
    lossPct,
    recoveredCuKg,
    recoveredPvcKg,
    totalValuation
  };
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
    burning_loss_percent: calc.lossPct,
    recovered_copper_kg: calc.recoveredCuKg,
    recovered_pvc_kg: calc.recoveredPvcKg,
    copper_spot_rate: Number(document.getElementById('batchCopperRate').value) || 785,
    pvc_spot_rate: Number(document.getElementById('batchPvcRate').value) || 42,
    total_recovery_value: calc.totalValuation,
    status: 'Completed',
    batch_date: document.getElementById('batchDateInput').value,
    notes: document.getElementById('batchNotesInput').value.trim()
  };

  try {
    const rec = await ApiClient.createData('recycling_batches', batchData);
    STATE.batches.push({ id: rec.id, ...rec.data });
    showToast(`Batch ${batchData.batch_code} recorded (${calc.recoveredCuKg.toFixed(1)} KG Copper)`, 'success');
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
    <tr class="hover:bg-stone-900/60 transition-colors">
      <td class="p-3.5">
        <div class="font-bold text-[#e28b49]">${escapeHtml(b.batch_code)}</div>
        <div class="text-[10px] text-stone-500">${escapeHtml(b.batch_date)}</div>
      </td>
      <td class="p-3.5 font-sans font-medium text-stone-300">${escapeHtml(b.material_name)}</td>
      <td class="p-3.5 text-right font-bold text-white">${Number(b.gross_wire_weight).toFixed(1)} KG</td>
      <td class="p-3.5 text-right text-[#e28b49]">${Number(b.copper_recovery_percent).toFixed(1)}%</td>
      <td class="p-3.5 text-right font-black text-amber-300">${Number(b.recovered_copper_kg).toFixed(1)} KG</td>
      <td class="p-3.5 text-right text-sky-400">${Number(b.recovered_pvc_kg).toFixed(1)} KG</td>
      <td class="p-3.5 text-right font-bold text-emerald-400">₹ ${Number(b.total_recovery_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-center font-sans">
        <span class="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-950 text-emerald-400 border border-emerald-800/40">
          ${escapeHtml(b.status || 'Processed')}
        </span>
      </td>
      <td class="p-3.5 text-center">
        <button onclick="deleteBatch('${b.id}')" class="text-rose-400 hover:text-rose-300 text-xs font-bold" title="Delete Batch">🗑️</button>
      </td>
    </tr>
  `).join('');
}

async function deleteBatch(id) {
  if (!confirm('Are you sure you want to delete this wire batch?')) return;
  try {
    await ApiClient.deleteData(id);
    STATE.batches = STATE.batches.filter(b => b.id !== id);
    showToast('Recycling batch removed', 'info');
    renderBatchesTable();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= DETERMINISTIC KHATA (LEDGER) CALCULATIONS =================
function calculatePartyBalance(partyId) {
  const partyTxs = STATE.transactions.filter(t => t.party_id === partyId);
  let totalDebit = 0;  // You Gave (Udhar / scrap payment)
  let totalCredit = 0; // You Received (Jama / scrap delivered)

  partyTxs.forEach(t => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'gave') totalDebit += amt;
    else if (t.type === 'got') totalCredit += amt;
  });

  const netBalance = totalDebit - totalCredit;
  return {
    totalDebit,
    totalCredit,
    netBalance,
    txCount: partyTxs.length
  };
}

function calculateOverallBalances() {
  let overallGet = 0;  // Lene hain
  let overallGive = 0; // Dene hain
  let totalCopperRecovered = 0;

  STATE.parties.forEach(p => {
    const { netBalance } = calculatePartyBalance(p.id);
    if (netBalance > 0) overallGet += netBalance;
    else if (netBalance < 0) overallGive += Math.abs(netBalance);
  });

  STATE.batches.forEach(b => {
    totalCopperRecovered += Number(b.recovered_copper_kg) || 0;
  });

  let totalInvoiced = 0;
  STATE.invoices.forEach(inv => {
    totalInvoiced += Number(inv.grand_total) || 0;
  });

  return {
    totalGet: overallGet,
    totalGive: overallGive,
    totalCopperRecovered,
    totalInvoiced,
    batchCount: STATE.batches.length,
    invoiceCount: STATE.invoices.length,
    ewayCount: STATE.ewayBills.length
  };
}

function calculateEwayValidityDays(distanceKm) {
  const km = Number(distanceKm) || 0;
  if (km <= 0) return 1;
  return Math.max(1, Math.ceil(km / 200));
}

// ================= DASHBOARD RENDER =================
function updateDashboardMetrics() {
  const metrics = calculateOverallBalances();
  document.getElementById('dashTotalGet').innerText = `₹ ${metrics.totalGet.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashTotalGive').innerText = `₹ ${metrics.totalGive.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashTotalCopperKg').innerText = `${metrics.totalCopperRecovered.toLocaleString('en-IN', { minimumFractionDigits: 1 })} KG`;
  document.getElementById('dashTotalInvoiced').innerText = `₹ ${metrics.totalInvoiced.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashBatchCount').innerText = `${metrics.batchCount} Wire Stripping Batches`;
  document.getElementById('dashInvoiceCount').innerText = `${metrics.invoiceCount} GST Scrap Invoices`;

  // Render recent batches
  const batchesList = document.getElementById('dashBatchesList');
  if (STATE.batches.length === 0) {
    batchesList.innerHTML = `<p class="text-xs text-stone-500 py-6 text-center">No wire batches processed yet.</p>`;
  } else {
    const recent = [...STATE.batches].reverse().slice(0, 4);
    batchesList.innerHTML = recent.map(b => `
      <div onclick="switchTab('tab-recycling')" class="py-2.5 flex items-center justify-between hover:bg-stone-900/60 cursor-pointer rounded-lg px-2">
        <div>
          <div class="text-xs font-bold text-[#e28b49] font-mono">${escapeHtml(b.batch_code)}</div>
          <div class="text-[11px] text-stone-400 font-sans">${escapeHtml(b.material_name)} (${b.gross_wire_weight} KG)</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-mono font-bold text-emerald-400">Cu: ${Number(b.recovered_copper_kg).toFixed(1)} KG</div>
          <div class="text-[10px] text-stone-500">${b.copper_recovery_percent}% yield</div>
        </div>
      </div>
    `).join('');
  }

  // Render recent parties
  const partiesList = document.getElementById('dashPartiesList');
  if (STATE.parties.length === 0) {
    partiesList.innerHTML = `<p class="text-xs text-stone-500 py-6 text-center">No scrap vendors or foundries registered.</p>`;
  } else {
    const topParties = [...STATE.parties].slice(0, 5);
    partiesList.innerHTML = topParties.map(p => {
      const { netBalance } = calculatePartyBalance(p.id);
      const isDue = netBalance > 0;
      const isAdv = netBalance < 0;
      const balColor = isDue ? 'text-emerald-400' : (isAdv ? 'text-rose-400' : 'text-stone-400');
      const balLabel = isDue ? 'Receivable' : (isAdv ? 'Payable' : 'Settled');

      return `
        <div onclick="selectParty('${p.id}'); switchTab('tab-khata');" class="py-2.5 flex items-center justify-between hover:bg-stone-900/60 cursor-pointer rounded-lg px-2">
          <div>
            <div class="text-xs font-bold text-stone-200 uppercase">${escapeHtml(p.name)}</div>
            <div class="text-[11px] text-stone-500">${escapeHtml(p.phone || '')} • ${p.type === 'supplier' ? 'Scrap Vendor' : 'Foundry'}</div>
          </div>
          <div class="text-right">
            <div class="text-xs font-mono font-bold ${balColor}">₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            <div class="text-[10px] text-stone-500 uppercase">${balLabel}</div>
          </div>
        </div>
      `;
    }).join('');
  }
}

// ================= KHATA (LEDGER) OPERATIONS =================
function setKhataFilter(filter) {
  STATE.khataFilter = filter;
  ['all', 'supplier', 'customer'].forEach(f => {
    const btn = document.getElementById(`khataFilter${f === 'all' ? 'All' : (f === 'supplier' ? 'Suppliers' : 'Customers')}`);
    if (!btn) return;
    if (f === filter) {
      btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#b87333] text-black uppercase';
    } else {
      btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-stone-800 text-stone-300 hover:bg-stone-700 uppercase';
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
    container.innerHTML = `
      <div class="p-6 text-center text-xs text-stone-500">
        No accounts found matching filter.
      </div>
    `;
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
      <div onclick="selectParty('${p.id}')" class="p-3 cursor-pointer rounded-xl transition-all ${isSelected ? 'bg-[#b87333]/15 border border-[#b87333]/50' : 'hover:bg-stone-900/60'}">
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
  typeBadge.className = party.type === 'supplier' 
    ? 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#c86432]/15 text-[#e28b49] border border-[#c86432]/40'
    : 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/30';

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
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="p-6 text-center text-xs text-stone-500 font-sans">
          No ledger transactions yet. Use buttons above to record Udhar or Jama.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = txs.map(t => {
    const isGave = t.type === 'gave';
    const hasSlip = !!t.slip_image_id;

    return `
      <tr class="hover:bg-stone-900/60">
        <td class="p-3 text-stone-300 whitespace-nowrap">${escapeHtml(t.date || '')}</td>
        <td class="p-3 text-stone-300">
          ${t.weight_kg ? `<b>${t.weight_kg} KG</b> @ ₹${t.rate_per_kg || 0}` : '-'}
        </td>
        <td class="p-3 text-stone-300 font-sans font-medium">${escapeHtml(t.note || '-')}</td>
        <td class="p-3 text-right font-mono font-bold text-rose-400">${isGave ? `₹ ${Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
        <td class="p-3 text-right font-mono font-bold text-emerald-400">${!isGave ? `₹ ${Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
        <td class="p-3 text-center whitespace-nowrap font-sans">
          ${hasSlip ? `<button onclick="viewSlip('${t.slip_image_id}')" class="px-2 py-0.5 rounded bg-[#b87333]/20 text-[#e28b49] border border-[#b87333]/40 text-[10px] font-bold mr-1">Weigh Slip</button>` : ''}
          <button onclick="deleteTx('${t.id}')" class="text-rose-400 hover:text-rose-300 font-bold text-xs" title="Delete entry">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
}

function openPartyModal(defaultType = 'supplier') {
  document.getElementById('partyNameInput').value = '';
  document.getElementById('partyPhoneInput').value = '';
  document.getElementById('partyGstinInput').value = '';
  document.getElementById('partyStateInput').value = '';

  const radio = document.querySelector(`input[name="partyType"][value="${defaultType}"]`);
  if (radio) radio.checked = true;

  document.getElementById('partyModal').classList.remove('hidden');
}

async function handleSaveParty(e) {
  e.preventDefault();
  const btn = document.getElementById('savePartyBtn');
  btn.disabled = true;

  const type = document.querySelector('input[name="partyType"]:checked').value;
  const name = document.getElementById('partyNameInput').value.trim();
  const phone = document.getElementById('partyPhoneInput').value.trim();
  const material_type = document.getElementById('partyMaterialInput').value;
  const gstin = document.getElementById('partyGstinInput').value.trim().toUpperCase();
  const state = document.getElementById('partyStateInput').value.trim();

  try {
    const rec = await ApiClient.createData('parties', {
      name,
      phone,
      type,
      material_type,
      gstin,
      address: '',
      state
    });
    STATE.parties.push({ id: rec.id, ...rec.data });
    showToast(`${name} registered in trading directory!`, 'success');
    closeModal('partyModal');
    renderPartiesList();
    populatePartyDropdowns();
    selectParty(rec.id);
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function calculateTxTotal() {
  const weight = Number(document.getElementById('txWeightInput')?.value) || 0;
  const rate = Number(document.getElementById('txRateInput')?.value) || 0;
  if (weight > 0 && rate > 0) {
    document.getElementById('txAmountInput').value = (weight * rate).toFixed(2);
  }
}

function openTxModal(type) {
  if (!STATE.selectedPartyId) {
    showToast('Please select a trading account first', 'error');
    return;
  }
  document.getElementById('txTypeInput').value = type;
  document.getElementById('txAmountInput').value = '';
  document.getElementById('txWeightInput').value = '';
  document.getElementById('txRateInput').value = '';
  document.getElementById('txNoteInput').value = '';
  document.getElementById('txSlipImageId').value = '';
  document.getElementById('txSlipFileInput').value = '';
  document.getElementById('txUploadStatus').innerText = 'Attach photo under 200 KB for plant archives.';
  document.getElementById('txDateInput').value = new Date().toISOString().split('T')[0];

  const title = document.getElementById('txModalTitle');
  const btn = document.getElementById('saveTxBtn');
  if (type === 'gave') {
    title.innerText = '🔴 You Gave / Paid (Udhar / Scrap Payment)';
    btn.className = 'px-5 py-2 text-xs font-black uppercase text-white bg-rose-600 rounded-xl shadow-xs';
  } else {
    title.innerText = '🟢 You Received Metal / Payment (Jama)';
    btn.className = 'px-5 py-2 text-xs font-black uppercase text-black bg-[#b87333] rounded-xl shadow-xs';
  }

  document.getElementById('txModal').classList.remove('hidden');
}

async function handleSlipFileUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const status = document.getElementById('txUploadStatus');
  status.innerText = 'Compressing & uploading slip...';

  try {
    const compressedBlob = await compressImageLocally(file, 1200, 1200, 0.7);
    if (compressedBlob.size > 204800) {
      throw new Error('Image exceeds 200 KB limit after compression. Please choose a smaller photo.');
    }

    const imageId = await ApiClient.uploadImage(compressedBlob);
    document.getElementById('txSlipImageId').value = imageId;
    status.innerText = `✓ Weighbridge Slip Attached (ID: ${imageId.slice(0, 8)}...)`;
    status.className = 'text-[11px] text-[#e28b49] font-bold';
  } catch (err) {
    status.innerText = `Error: ${err.message}`;
    status.className = 'text-[11px] text-rose-400 font-bold';
  }
}

async function handleSaveTx(e) {
  e.preventDefault();
  if (!STATE.selectedPartyId) return;

  const btn = document.getElementById('saveTxBtn');
  btn.disabled = true;

  const type = document.getElementById('txTypeInput').value;
  const amount = Number(document.getElementById('txAmountInput').value);
  const weight_kg = Number(document.getElementById('txWeightInput').value) || 0;
  const rate_per_kg = Number(document.getElementById('txRateInput').value) || 0;
  const date = document.getElementById('txDateInput').value;
  const note = document.getElementById('txNoteInput').value.trim();
  const slip_image_id = document.getElementById('txSlipImageId').value.trim();

  try {
    const rec = await ApiClient.createData('transactions', {
      party_id: STATE.selectedPartyId,
      type,
      amount,
      weight_kg,
      rate_per_kg,
      note,
      slip_image_id,
      date
    });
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

async function viewSlip(imageId) {
  if (!imageId) return;
  try {
    const blobUrl = await ApiClient.getImageBlobUrl(imageId);
    const img = document.getElementById('previewSlipImg');
    img.src = blobUrl;
    document.getElementById('imagePreviewModal').classList.remove('hidden');
  } catch (err) {
    showToast('Failed to load weighbridge slip: ' + err.message, 'error');
  }
}

async function deleteTx(txId) {
  if (!confirm('Are you sure you want to delete this ledger entry?')) return;
  try {
    await ApiClient.deleteData(txId);
    STATE.transactions = STATE.transactions.filter(t => t.id !== txId);
    showToast('Ledger entry deleted', 'info');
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
    showToast('Customer phone not registered', 'error');
    return;
  }

  const { netBalance } = calculatePartyBalance(party.id);
  const myBiz = STATE.businessProfile ? STATE.businessProfile.business_name : 'A.K. METAL INDUSTRIES';
  
  let msg = '';
  if (netBalance > 0) {
    msg = `Namaste ${party.name}, your metal scrap balance of Rs. ${netBalance.toFixed(2)} is pending with ${myBiz}. Please arrange payment transfer at your earliest. Thank you!`;
  } else {
    msg = `Namaste ${party.name}, account statement from ${myBiz}. Outstanding balance: Rs. ${Math.abs(netBalance).toFixed(2)}. Thank you for trading with us!`;
  }

  const cleanPhone = party.phone.replace(/[^0-9]/g, '');
  const url = `https://api.whatsapp.com/send?phone=${cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone}&text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

// ================= GST TAX INVOICES + AUTOMATIC E-WAY GENERATION =================
let invoiceItemCount = 0;

function openInvoiceModal() {
  const form = document.getElementById('invoiceForm');
  form.reset();
  document.getElementById('invDateInput').value = new Date().toISOString().split('T')[0];
  document.getElementById('invNumberInput').value = `AKM-${new Date().getFullYear()}-${String(STATE.invoices.length + 1).padStart(3, '0')}`;
  
  if (STATE.businessProfile && STATE.businessProfile.state) {
    document.getElementById('invPartyState').value = STATE.businessProfile.state;
  }

  document.getElementById('autoGenEwayCheck').checked = true;
  document.getElementById('autoEwayFields').classList.remove('hidden');
  document.getElementById('invVehicleNo').value = 'DL01EA4580';
  document.getElementById('invDistanceKm').value = '180';
  document.getElementById('invTransporterName').value = 'Shree Ram Freight Carriers';
  document.getElementById('invDispatchPin').value = '110042';

  const tbody = document.getElementById('invoiceItemsTbody');
  tbody.innerHTML = '';
  invoiceItemCount = 0;

  // Add 2 default metal scrap items
  addInvoiceItemRow('Copper Scrap (Berry / Wire Scrap)', '7404', 500, 785, 0, 18);
  addInvoiceItemRow('PVC Wire Scrap Plastic Regrind', '3915', 300, 42, 0, 18);

  calculateInvoiceTotals();
  document.getElementById('invoiceModal').classList.remove('hidden');
}

function addInvoiceItemRow(desc = '', hsn = '7404', qty = 100, rate = 780, disc = 0, gst = 18) {
  invoiceItemCount++;
  const tbody = document.getElementById('invoiceItemsTbody');
  const rowId = `itemRow_${invoiceItemCount}`;

  const tr = document.createElement('tr');
  tr.id = rowId;
  tr.className = 'hover:bg-stone-900/60 transition-colors';
  tr.innerHTML = `
    <td class="p-2">
      <input type="text" class="item-desc w-full px-2 py-1 bg-black border border-stone-800 rounded text-xs text-white" placeholder="Scrap Grade" value="${escapeHtml(desc)}">
    </td>
    <td class="p-2">
      <input type="text" class="item-hsn w-full px-2 py-1 bg-black border border-stone-800 rounded text-xs font-mono text-[#e28b49]" placeholder="7404" value="${escapeHtml(hsn)}">
    </td>
    <td class="p-2">
      <input type="number" min="0.1" step="0.5" class="item-qty w-full px-2 py-1 bg-black border border-stone-800 rounded text-xs text-right font-mono text-white" value="${qty}">
    </td>
    <td class="p-2">
      <input type="number" min="0" step="0.5" class="item-rate w-full px-2 py-1 bg-black border border-stone-800 rounded text-xs text-right font-mono text-white" value="${rate}">
    </td>
    <td class="p-2">
      <input type="number" min="0" max="100" step="0.1" class="item-disc w-full px-2 py-1 bg-black border border-stone-800 rounded text-xs text-right font-mono text-white" value="${disc}">
    </td>
    <td class="p-2">
      <select class="item-gst w-full px-1.5 py-1 bg-black border border-stone-800 rounded text-xs font-semibold text-[#e28b49]">
        <option value="18" ${gst === 18 ? 'selected' : ''}>18% (Standard Scrap)</option>
        <option value="5" ${gst === 5 ? 'selected' : ''}>5%</option>
        <option value="12" ${gst === 12 ? 'selected' : ''}>12%</option>
        <option value="0" ${gst === 0 ? 'selected' : ''}>0% (Exempt)</option>
      </select>
    </td>
    <td class="p-2 text-right font-mono font-bold text-[#e28b49] item-taxable-val">
      ₹ 0.00
    </td>
    <td class="p-2 text-center">
      <button type="button" onclick="removeInvoiceItemRow('${rowId}')" class="text-rose-400 hover:text-rose-300 font-bold">&times;</button>
    </td>
  `;

  tbody.appendChild(tr);

  tr.querySelectorAll('input, select').forEach(input => {
    input.addEventListener('input', calculateInvoiceTotals);
    input.addEventListener('change', calculateInvoiceTotals);
  });

  calculateInvoiceTotals();
}

function removeInvoiceItemRow(rowId) {
  const row = document.getElementById(rowId);
  if (row) {
    row.remove();
    calculateInvoiceTotals();
  }
}

function calculateInvoiceTotals() {
  const taxScheme = document.getElementById('invTaxTypeInput').value;
  const rows = document.querySelectorAll('#invoiceItemsTbody tr');

  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  rows.forEach(row => {
    const qty = Number(row.querySelector('.item-qty').value) || 0;
    const rate = Number(row.querySelector('.item-rate').value) || 0;
    const disc = Number(row.querySelector('.item-disc').value) || 0;
    const gstRate = Number(row.querySelector('.item-gst').value) || 0;

    const rawVal = qty * rate;
    const discAmt = (rawVal * disc) / 100;
    const taxableVal = Math.max(0, rawVal - discAmt);

    row.querySelector('.item-taxable-val').innerText = `₹ ${taxableVal.toFixed(2)}`;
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

  document.getElementById('invCalcTaxable').innerText = `₹ ${totalTaxable.toFixed(2)}`;
  document.getElementById('invCalcCgst').innerText = `₹ ${totalCgst.toFixed(2)}`;
  document.getElementById('invCalcSgst').innerText = `₹ ${totalSgst.toFixed(2)}`;
  document.getElementById('invCalcIgst').innerText = `₹ ${totalIgst.toFixed(2)}`;
  document.getElementById('invCalcTotalTax').innerText = `₹ ${totalTax.toFixed(2)}`;
  document.getElementById('invCalcGrandTotal').innerText = `₹ ${grandTotal.toFixed(2)}`;

  if (taxScheme === 'intra') {
    document.getElementById('invCalcCgstRow').classList.remove('hidden');
    document.getElementById('invCalcSgstRow').classList.remove('hidden');
    document.getElementById('invCalcIgstRow').classList.add('hidden');
  } else {
    document.getElementById('invCalcCgstRow').classList.add('hidden');
    document.getElementById('invCalcSgstRow').classList.add('hidden');
    document.getElementById('invCalcIgstRow').classList.remove('hidden');
  }

  return {
    subtotal: totalTaxable,
    cgst: totalCgst,
    sgst: totalSgst,
    igst: totalIgst,
    totalTax,
    grandTotal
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

    if (STATE.businessProfile && STATE.businessProfile.state && p.state) {
      if (STATE.businessProfile.state.toLowerCase() !== p.state.toLowerCase()) {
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
  btn.innerText = 'Creating Bill & E-Way...';

  const totals = calculateInvoiceTotals();
  const rows = document.querySelectorAll('#invoiceItemsTbody tr');
  const items = [];

  rows.forEach(r => {
    const desc = r.querySelector('.item-desc').value.trim();
    if (desc) {
      items.push({
        description: desc,
        hsn: r.querySelector('.item-hsn').value.trim(),
        qty: Number(r.querySelector('.item-qty').value) || 1,
        rate: Number(r.querySelector('.item-rate').value) || 0,
        discount: Number(r.querySelector('.item-disc').value) || 0,
        gst_rate: Number(r.querySelector('.item-gst').value) || 0
      });
    }
  });

  if (items.length === 0) {
    showToast('Add at least one scrap item row', 'error');
    btn.disabled = false;
    btn.innerText = 'Save GST Bill & Generate E-Way';
    return;
  }

  const invoiceNo = document.getElementById('invNumberInput').value.trim();
  const dateVal = document.getElementById('invDateInput').value;
  const partyName = document.getElementById('invPartyName').value.trim();
  const partyPhone = document.getElementById('invPartyPhone').value.trim();
  const partyGstin = document.getElementById('invPartyGstin').value.trim().toUpperCase();
  const partyAddress = document.getElementById('invPartyAddress').value.trim();
  const partyState = document.getElementById('invPartyState').value.trim();
  const taxType = document.getElementById('invTaxTypeInput').value;
  const weighbridgeSlipNo = document.getElementById('invWeighbridgeSlip').value.trim();
  const notes = document.getElementById('invNotesInput').value.trim();
  
  // E-Way generation variables
  const isAutoGenEway = document.getElementById('autoGenEwayCheck').checked;
  const vehicleNo = document.getElementById('invVehicleNo').value.trim().toUpperCase() || 'DL01EA4580';
  const distanceKm = Number(document.getElementById('invDistanceKm').value) || 180;
  const transporterName = document.getElementById('invTransporterName').value.trim() || 'Private Truck';
  const dispatchPin = document.getElementById('invDispatchPin').value.trim() || '110042';

  // Generate 12-digit E-Way Number
  let ewayNo = '';
  if (isAutoGenEway) {
    ewayNo = `${Math.floor(1000 + Math.random() * 9000)}${Math.floor(1000 + Math.random() * 9000)}${Math.floor(1000 + Math.random() * 9000)}`;
  }

  const invoiceData = {
    invoice_no: invoiceNo,
    date: dateVal,
    party_name: partyName,
    party_phone: partyPhone,
    party_gstin: partyGstin,
    party_address: partyAddress,
    party_state: partyState,
    tax_type: taxType,
    items_json: JSON.stringify(items),
    subtotal: totals.subtotal,
    cgst: totals.cgst,
    sgst: totals.sgst,
    igst: totals.igst,
    tcs_amount: 0,
    total_tax: totals.totalTax,
    grand_total: totals.grandTotal,
    vehicle_no: vehicleNo,
    weighbridge_slip_no: weighbridgeSlipNo,
    eway_no: ewayNo,
    notes: notes,
    status: 'Issued'
  };

  try {
    // 1. Create Invoice in backend
    const invRec = await ApiClient.createData('invoices', invoiceData);
    STATE.invoices.push({ id: invRec.id, ...invRec.data });

    // 2. If E-Way enabled, create linked E-Way Bill in backend
    if (isAutoGenEway && ewayNo) {
      const validityDays = calculateEwayValidityDays(distanceKm);
      const expDate = new Date();
      expDate.setDate(expDate.getDate() + validityDays);

      const ewayData = {
        eway_no: ewayNo,
        invoice_no: invoiceNo,
        gen_date: dateVal,
        supply_type: 'Outward - Supply',
        item_commodity: items[0]?.description || 'Copper Scrap (HSN 7404)',
        total_weight_mt: Number((items.reduce((acc, it) => acc + (it.qty || 0), 0) / 1000).toFixed(2)),
        from_place: STATE.businessProfile?.state || 'Delhi',
        from_pincode: dispatchPin,
        to_place: partyState || 'Foundry Destination',
        to_pincode: '302001',
        distance_km: distanceKm,
        transporter_name: transporterName,
        transporter_id: '',
        transport_mode: 'Road',
        vehicle_no: vehicleNo,
        valid_until: expDate.toISOString().split('T')[0],
        total_value: totals.grandTotal
      };

      const ewayRec = await ApiClient.createData('eway_bills', ewayData);
      STATE.ewayBills.push({ id: ewayRec.id, ...ewayRec.data });
      showToast(`GST Bill & E-Way #${ewayNo} generated together!`, 'success');
    } else {
      showToast(`GST Invoice ${invoiceNo} generated!`, 'success');
    }

    closeModal('invoiceModal');
    renderInvoicesTable();
    renderEwayTable();
    updateDashboardMetrics();
    populatePartyDropdowns();

    // Open print preview directly for immediate download / sharing
    previewInvoice(invRec.id);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Save GST Bill & Generate E-Way';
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
      (i.party_name && i.party_name.toLowerCase().includes(search)) ||
      (i.eway_no && i.eway_no.includes(search))
    );
  }

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = filtered.map(inv => `
    <tr class="hover:bg-stone-900/60 transition-colors">
      <td class="p-3.5 font-bold text-[#e28b49]">${escapeHtml(inv.invoice_no)}</td>
      <td class="p-3.5 text-stone-400">${escapeHtml(inv.date)}</td>
      <td class="p-3.5 font-sans">
        <div class="font-bold text-white uppercase">${escapeHtml(inv.party_name)}</div>
        <div class="text-[10px] text-stone-500 font-mono">${escapeHtml(inv.party_gstin || 'Unregistered')}</div>
      </td>
      <td class="p-3.5 font-mono">
        ${inv.eway_no ? `<span class="px-2 py-0.5 rounded text-[11px] font-bold bg-[#b87333]/20 text-[#e28b49] border border-[#b87333]/40 cursor-pointer" onclick="previewEwayByNumber('${inv.eway_no}')">${escapeHtml(inv.eway_no)}</span>` : '<span class="text-stone-600">None</span>'}
      </td>
      <td class="p-3.5 text-right font-mono text-stone-300">₹ ${Number(inv.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-right font-mono font-bold text-white">₹ ${Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      
      <!-- Print & Download -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="previewInvoice('${inv.id}')" class="px-2.5 py-1 bg-[#b87333]/15 text-[#e28b49] hover:bg-[#b87333]/30 border border-[#b87333]/40 rounded text-xs font-bold mr-1" title="View & Print Invoice">
          🖨️ View / Print
        </button>
        <button onclick="downloadInvoiceReceiptDirect('${inv.id}')" class="px-2 py-1 bg-stone-800 text-stone-200 hover:bg-stone-700 rounded text-xs font-bold" title="Download Text Receipt">
          ⬇️
        </button>
      </td>

      <!-- Share WhatsApp / Native -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="shareInvoice('${inv.id}')" class="px-2.5 py-1 bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-800/60 rounded text-xs font-bold flex items-center gap-1 mx-auto" title="Share via WhatsApp or Web Share">
          <span>💬 Share</span>
        </button>
      </td>

      <td class="p-3.5 text-center font-sans">
        <button onclick="deleteInvoice('${inv.id}')" class="text-rose-400 hover:text-rose-300 text-xs font-bold" title="Delete Bill">
          🗑️
        </button>
      </td>
    </tr>
  `).join('');
}

async function deleteInvoice(invId) {
  if (!confirm('Are you sure you want to delete this GST bill?')) return;
  try {
    await ApiClient.deleteData(invId);
    STATE.invoices = STATE.invoices.filter(i => i.id !== invId);
    showToast('Invoice deleted', 'info');
    renderInvoicesTable();
    updateDashboardMetrics();
    populatePartyDropdowns();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= STANDALONE E-WAY BILL SYSTEM =================
function calculateEwayValidity() {
  const km = Number(document.getElementById('ewayDistance').value) || 0;
  const days = calculateEwayValidityDays(km);
  document.getElementById('ewayCalcValidity').value = `${days} Day(s)`;
}

function openEwayModal() {
  document.getElementById('ewayForm').reset();
  document.getElementById('ewayDocDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('ewayDistance').value = '180';
  calculateEwayValidity();

  if (STATE.businessProfile) {
    document.getElementById('ewayFromPlace').value = STATE.businessProfile.state || 'Delhi';
    document.getElementById('ewayFromPin').value = '110042';
  }

  document.getElementById('ewayModal').classList.remove('hidden');
}

function openEwayModalForInvoice(invoiceId) {
  openEwayModal();
  const select = document.getElementById('ewayInvoiceLink');
  select.value = invoiceId;
  handleEwayInvoiceSelect({ target: { value: invoiceId } });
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
}

async function handleSaveEway(e) {
  e.preventDefault();
  const btn = document.getElementById('saveEwayBtn');
  btn.disabled = true;

  const distanceKm = Number(document.getElementById('ewayDistance').value) || 0;
  const validityDays = calculateEwayValidityDays(distanceKm);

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
    total_value: Number(document.getElementById('ewayTotalValue').value) || 0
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
    <tr class="hover:bg-stone-900/60 transition-colors">
      <td class="p-3.5">
        <div class="font-mono font-bold text-[#e28b49]">${escapeHtml(b.eway_no)}</div>
        <div class="text-[10px] text-stone-500 font-sans">Date: ${escapeHtml(b.gen_date)}</div>
      </td>
      <td class="p-3.5 font-mono text-stone-300 font-semibold">${escapeHtml(b.invoice_no)}</td>
      <td class="p-3.5 font-sans">
        <div class="text-xs font-bold text-white">${escapeHtml(b.from_place)} &rarr; ${escapeHtml(b.to_place)}</div>
        <div class="text-[10px] text-stone-500 font-mono">PIN: ${escapeHtml(b.from_pincode)} to ${escapeHtml(b.to_pincode)}</div>
      </td>
      <td class="p-3.5">
        <div class="font-mono font-bold text-[#e28b49]">${escapeHtml(b.vehicle_no)}</div>
        <div class="text-[10px] text-stone-500 font-sans">${escapeHtml(b.transporter_name)}</div>
      </td>
      <td class="p-3.5 text-right font-mono">${b.distance_km} KM</td>
      <td class="p-3.5 font-semibold text-emerald-400">${escapeHtml(b.valid_until)}</td>
      <td class="p-3.5 text-right font-mono font-bold text-white">₹ ${Number(b.total_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      
      <!-- Print & Download -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="previewEway('${b.id}')" class="px-2.5 py-1 bg-[#b87333]/15 text-[#e28b49] hover:bg-[#b87333]/30 border border-[#b87333]/40 rounded text-xs font-bold mr-1" title="Print E-Way Slip">
          🖨️ Slip
        </button>
        <button onclick="downloadEwaySlipDirect('${b.id}')" class="px-2 py-1 bg-stone-800 text-stone-200 hover:bg-stone-700 rounded text-xs font-bold" title="Download Text Pass">
          ⬇️
        </button>
      </td>

      <!-- Share -->
      <td class="p-3.5 text-center font-sans whitespace-nowrap">
        <button onclick="shareEway('${b.id}')" class="px-2.5 py-1 bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-800/60 rounded text-xs font-bold flex items-center gap-1 mx-auto" title="Share with Lorry Driver / Transporter">
          <span>💬 Share</span>
        </button>
      </td>

      <td class="p-3.5 text-center font-sans">
        <button onclick="deleteEway('${b.id}')" class="text-rose-400 hover:text-rose-300 text-xs font-bold" title="Delete E-Way">
          🗑️
        </button>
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

function previewEwayByNumber(ewayNo) {
  const eway = STATE.ewayBills.find(b => b.eway_no === ewayNo);
  if (eway) {
    previewEway(eway.id);
  } else {
    showToast(`E-Way details for ${ewayNo} not found`, 'info');
  }
}

// ================= DOWNLOAD & SHARE FEATURES =================

// 1. Share Invoice via WhatsApp or Web Share
function shareInvoice(invoiceId) {
  const inv = STATE.invoices.find(i => i.id === invoiceId);
  if (!inv) return;

  const bizName = STATE.businessProfile?.business_name || 'A.K. METAL INDUSTRIES';
  const phone = inv.party_phone ? inv.party_phone.replace(/[^0-9]/g, '') : '';
  const ewayText = inv.eway_no ? `\n*E-Way Bill No:* ${inv.eway_no}` : '';

  const msg = `*TAX INVOICE - ${bizName}*\n` +
    `*Invoice No:* ${inv.invoice_no}\n` +
    `*Date:* ${inv.date}\n` +
    `*Billed To:* ${inv.party_name}\n` +
    `*GSTIN:* ${inv.party_gstin || 'URP'}\n` +
    ewayText + '\n' +
    `*Taxable Amount:* Rs. ${Number(inv.subtotal).toFixed(2)}\n` +
    `*GST Amount:* Rs. ${Number(inv.total_tax).toFixed(2)}\n` +
    `*Grand Total:* Rs. ${Number(inv.grand_total).toFixed(2)}\n\n` +
    `Verified at Weighbridge Scale Yard. Thank you for doing business with ${bizName}!`;

  if (navigator.share && (!phone || window.innerWidth < 640)) {
    navigator.share({
      title: `${bizName} - Invoice ${inv.invoice_no}`,
      text: msg
    }).catch(() => {
      openWhatsAppUrl(phone, msg);
    });
  } else {
    openWhatsAppUrl(phone, msg);
  }
}

// 2. Share E-Way Bill via WhatsApp or Web Share
function shareEway(ewayId) {
  const b = STATE.ewayBills.find(x => x.id === ewayId);
  if (!b) return;

  const bizName = STATE.businessProfile?.business_name || 'A.K. METAL INDUSTRIES';

  const msg = `*OFFICIAL E-WAY BILL (FORM GST EWB-01)*\n` +
    `*E-Way No:* ${b.eway_no}\n` +
    `*Issued By:* ${bizName}\n` +
    `*Invoice Ref:* ${b.invoice_no}\n` +
    `*Lorry / Vehicle No:* ${b.vehicle_no}\n` +
    `*Route:* ${b.from_place} (PIN ${b.from_pincode}) -> ${b.to_place} (PIN ${b.to_pincode})\n` +
    `*Distance:* ${b.distance_km} KM\n` +
    `*Valid Until:* ${b.valid_until}\n` +
    `*Cargo:* ${b.item_commodity}\n` +
    `*Consignment Value:* Rs. ${Number(b.total_value).toFixed(2)}\n\n` +
    `Please present this official slip at interstate / intra-state commercial tax checkposts.`;

  if (navigator.share && window.innerWidth < 640) {
    navigator.share({
      title: `E-Way Bill ${b.eway_no}`,
      text: msg
    }).catch(() => {
      openWhatsAppUrl('', msg);
    });
  } else {
    openWhatsAppUrl('', msg);
  }
}

function openWhatsAppUrl(phone, msg) {
  const cleanPhone = phone ? (phone.length === 10 ? '91' + phone : phone) : '';
  const url = cleanPhone 
    ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

// 3. Download Formatted Text Slip / Receipt
function downloadInvoiceReceiptDirect(invId) {
  const inv = STATE.invoices.find(i => i.id === invId);
  if (inv) downloadInvoiceTextReceipt(inv);
}

function downloadInvoiceTextReceipt(inv) {
  const biz = STATE.businessProfile || { business_name: 'A.K. METAL INDUSTRIES', gstin: '07AAAAA0000A1Z5' };
  
  let content = `========================================================\n`;
  content += `               ${biz.business_name}                    \n`;
  content += `       METAL TRADING • COPPER SCRAP • RECYCLING         \n`;
  content += `========================================================\n`;
  content += `TAX INVOICE: ${inv.invoice_no}       Date: ${inv.date}\n`;
  content += `GSTIN: ${biz.gstin}                  State: ${biz.state || 'Delhi'}\n`;
  if (inv.eway_no) content += `E-WAY BILL NO: ${inv.eway_no}\n`;
  content += `--------------------------------------------------------\n`;
  content += `BILLED TO: ${inv.party_name}\n`;
  content += `BUYER GSTIN: ${inv.party_gstin || 'Unregistered'}\n`;
  content += `PHONE: ${inv.party_phone || '-'}\n`;
  content += `DESTINATION: ${inv.party_state || '-'}\n`;
  content += `--------------------------------------------------------\n`;
  content += `Taxable Metal Value : Rs. ${Number(inv.subtotal).toFixed(2)}\n`;
  content += `Total GST (18%)     : Rs. ${Number(inv.total_tax).toFixed(2)}\n`;
  content += `GRAND TOTAL         : Rs. ${Number(inv.grand_total).toFixed(2)}\n`;
  content += `========================================================\n`;
  content += `Terms: Weighbridge weight final at scale yard.\n`;
  content += `Generated via A.K. Metal Industries Portal.\n`;

  downloadBlob(content, `Invoice-${inv.invoice_no}.txt`, 'text/plain');
}

function downloadEwaySlipDirect(ewayId) {
  const b = STATE.ewayBills.find(x => x.id === ewayId);
  if (b) downloadEwaySlipFile(b);
}

function downloadEwaySlipFile(b) {
  const biz = STATE.businessProfile || { business_name: 'A.K. METAL INDUSTRIES', gstin: '07AAAAA0000A1Z5' };
  
  let content = `========================================================\n`;
  content += `            FORM GST EWB-01 (E-WAY BILL PASS)           \n`;
  content += `========================================================\n`;
  content += `E-WAY BILL NO : ${b.eway_no}\n`;
  content += `GENERATED DATE: ${b.gen_date}        VALID UNTIL: ${b.valid_until}\n`;
  content += `SUPPLIER GSTIN: ${biz.gstin} (${biz.business_name})\n`;
  content += `--------------------------------------------------------\n`;
  content += `PART A (CONSIGNMENT DETAILS):\n`;
  content += `Invoice Ref    : ${b.invoice_no}\n`;
  content += `Commodity      : ${b.item_commodity}\n`;
  content += `From Place     : ${b.from_place} (PIN: ${b.from_pincode})\n`;
  content += `To Place       : ${b.to_place} (PIN: ${b.to_pincode})\n`;
  content += `Consignment Val: Rs. ${Number(b.total_value).toFixed(2)}\n`;
  content += `--------------------------------------------------------\n`;
  content += `PART B (TRANSPORT VEHICLE DETAILS):\n`;
  content += `Transport Mode : ${b.transport_mode}\n`;
  content += `Vehicle Lorry  : ${b.vehicle_no}\n`;
  content += `Distance       : ${b.distance_km} KM\n`;
  content += `Transporter    : ${b.transporter_name}\n`;
  content += `========================================================\n`;
  content += `Electronic Transit Document. Valid at all checkposts.\n`;

  downloadBlob(content, `EWayBill-${b.eway_no}.txt`, 'text/plain');
}

function downloadBlob(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Downloaded: ${fileName}`, 'success');
}

// ================= PRINTABLE OFFICIAL TAX INVOICE & E-WAY BILL =================
function previewInvoice(invoiceId) {
  const inv = STATE.invoices.find(i => i.id === invoiceId);
  if (!inv) return;

  STATE.activeViewingInvoice = inv;

  const biz = STATE.businessProfile || {
    business_name: 'A.K. METAL INDUSTRIES',
    gstin: '07AAAAA0000A1Z5',
    phone: '9812345678',
    address: 'Plot 42, Industrial Area, Metal Recycling Complex',
    state: 'Delhi',
    state_code: '07'
  };

  let items = [];
  try {
    items = JSON.parse(inv.items_json);
  } catch (e) {
    items = [];
  }

  const isIntra = inv.tax_type === 'intra';
  const paper = document.getElementById('printInvoicePaper');

  paper.innerHTML = `
    <div class="border-2 border-slate-900 p-6 max-w-3xl mx-auto font-sans text-slate-900 bg-white">
      
      <!-- Top Title with Logo -->
      <div class="flex items-center justify-between pb-3 border-b-2 border-slate-900">
        <div class="flex items-center gap-3">
          <img src="${CONFIG.logoUrl}" alt="A.K. Metal Industries Logo" class="w-14 h-14 object-contain">
          <div>
            <h2 class="text-xl font-black uppercase tracking-wider text-slate-900">${escapeHtml(biz.business_name)}</h2>
            <p class="text-[11px] font-bold tracking-widest text-[#8c4618] uppercase">METAL TRADING • COPPER SCRAP • PVC WIRE RECYCLING</p>
          </div>
        </div>
        <div class="text-right">
          <div class="inline-block border border-slate-900 px-3 py-0.5 text-[11px] font-black uppercase bg-slate-100">TAX INVOICE (RULE 46)</div>
          ${inv.eway_no ? `<div class="text-[11px] font-bold text-emerald-800 font-mono mt-1">E-Way: ${inv.eway_no}</div>` : ''}
        </div>
      </div>

      <!-- Business & Invoice Meta Grid -->
      <div class="grid grid-cols-2 gap-4 py-4 border-b-2 border-slate-900 text-xs">
        <div>
          <span class="text-[10px] font-bold uppercase text-slate-500">Consignor / Seller</span>
          <h3 class="text-base font-black text-slate-900 uppercase">${escapeHtml(biz.business_name)}</h3>
          <p class="text-slate-700">${escapeHtml(biz.address || '')}</p>
          <p class="font-bold">GSTIN: <span class="font-mono">${escapeHtml(biz.gstin || '07AAAAA0000A1Z5')}</span></p>
          <p>State: ${escapeHtml(biz.state || 'Delhi')} (Code: ${escapeHtml(biz.state_code || '07')})</p>
          <p>Phone: ${escapeHtml(biz.phone || '')}</p>
          ${inv.weighbridge_slip_no ? `<p class="font-bold text-slate-800">Weighbridge Slip: <span class="font-mono">${escapeHtml(inv.weighbridge_slip_no)}</span></p>` : ''}
        </div>
        <div class="text-right space-y-1">
          <div><span class="font-bold text-slate-600">Invoice No:</span> <span class="font-mono font-black text-sm text-slate-900">${escapeHtml(inv.invoice_no)}</span></div>
          <div><span class="font-bold text-slate-600">Invoice Date:</span> <span class="font-mono font-bold">${escapeHtml(inv.date)}</span></div>
          <div><span class="font-bold text-slate-600">Place of Supply:</span> <span class="font-bold">${escapeHtml(inv.party_state || biz.state || '')}</span></div>
          <div><span class="font-bold text-slate-600">Tax Type:</span> <span class="uppercase font-bold">${isIntra ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</span></div>
          ${inv.eway_no ? `<div><span class="font-bold text-slate-600">Official E-Way Pass:</span> <span class="font-mono font-bold text-emerald-700">${escapeHtml(inv.eway_no)}</span></div>` : ''}
        </div>
      </div>

      <!-- Buyer Details -->
      <div class="py-3 border-b-2 border-slate-900 text-xs">
        <span class="text-[10px] font-bold uppercase text-slate-500">Billed To (Customer / Smelter)</span>
        <div class="flex justify-between items-start mt-1">
          <div>
            <h4 class="font-black text-sm text-slate-900 uppercase">${escapeHtml(inv.party_name)}</h4>
            <p class="text-slate-700">${escapeHtml(inv.party_address || 'Plant / Foundry Destination')}</p>
            <p>State: ${escapeHtml(inv.party_state || '')}</p>
          </div>
          <div class="text-right">
            <p class="font-bold">Buyer GSTIN: <span class="font-mono">${escapeHtml(inv.party_gstin || 'URP / Consumer')}</span></p>
            <p>Phone: ${escapeHtml(inv.party_phone || '-')}</p>
          </div>
        </div>
      </div>

      <!-- Items Table -->
      <table class="w-full text-left text-xs border-collapse my-3">
        <thead>
          <tr class="border-b-2 border-slate-900 bg-slate-100 font-bold uppercase text-[11px]">
            <th class="p-2 border-r border-slate-300 w-8 text-center">#</th>
            <th class="p-2 border-r border-slate-300">Scrap Description & Grade</th>
            <th class="p-2 border-r border-slate-300 text-center w-20">HSN</th>
            <th class="p-2 border-r border-slate-300 text-right w-20">Qty (KG)</th>
            <th class="p-2 border-r border-slate-300 text-right w-24">Rate (₹/KG)</th>
            <th class="p-2 border-r border-slate-300 text-right w-14">Disc %</th>
            <th class="p-2 border-r border-slate-300 text-center w-14">GST %</th>
            <th class="p-2 text-right w-28">Amount (₹)</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200">
          ${items.map((it, idx) => {
            const raw = (it.qty || 1) * (it.rate || 0);
            const discAmt = (raw * (it.discount || 0)) / 100;
            const lineAmt = raw - discAmt;
            return `
              <tr>
                <td class="p-2 border-r border-slate-200 text-center">${idx + 1}</td>
                <td class="p-2 border-r border-slate-200 font-bold">${escapeHtml(it.description)}</td>
                <td class="p-2 border-r border-slate-200 text-center font-mono font-bold">${escapeHtml(it.hsn || '7404')}</td>
                <td class="p-2 border-r border-slate-200 text-right font-mono">${it.qty}</td>
                <td class="p-2 border-r border-slate-200 text-right font-mono">${Number(it.rate).toFixed(2)}</td>
                <td class="p-2 border-r border-slate-200 text-right font-mono">${it.discount || 0}%</td>
                <td class="p-2 border-r border-slate-200 text-center font-mono font-bold">${it.gst_rate}%</td>
                <td class="p-2 text-right font-mono font-bold">${lineAmt.toFixed(2)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>

      <!-- Calculations Grid -->
      <div class="grid grid-cols-2 gap-4 border-t-2 border-slate-900 pt-3 text-xs">
        <div class="space-y-2">
          <div class="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px]">
            <span class="font-bold block uppercase text-slate-700">Bank Details for RTGS / NEFT:</span>
            <span>Bank: ${escapeHtml(biz.bank_name || 'State Bank of India')}</span><br>
            <span>A/c: ${escapeHtml(biz.account_no || '38900000000')}</span><br>
            <span>IFSC: ${escapeHtml(biz.ifsc || 'SBIN0001234')}</span><br>
            <span>UPI: ${escapeHtml(biz.upi_id || 'akmetals@sbi')}</span>
          </div>
          <div class="text-[11px] text-slate-600 italic">
            Terms: ${escapeHtml(inv.notes || '1. Weight verified at weighbridge scale. 2. Copper Scrap sold under HSN 7404.')}
          </div>
        </div>

        <div class="space-y-1 text-right">
          <div class="flex justify-between py-1 border-b border-slate-200">
            <span class="font-semibold text-slate-600">Taxable Metal Total:</span>
            <span class="font-mono font-bold">₹ ${Number(inv.subtotal || 0).toFixed(2)}</span>
          </div>
          ${isIntra ? `
            <div class="flex justify-between py-1 border-b border-slate-200">
              <span class="text-slate-600">CGST (9%):</span>
              <span class="font-mono font-bold">₹ ${Number(inv.cgst || 0).toFixed(2)}</span>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-200">
              <span class="text-slate-600">SGST (9%):</span>
              <span class="font-mono font-bold">₹ ${Number(inv.sgst || 0).toFixed(2)}</span>
            </div>
          ` : `
            <div class="flex justify-between py-1 border-b border-slate-200">
              <span class="text-slate-600">IGST (18%):</span>
              <span class="font-mono font-bold">₹ ${Number(inv.igst || 0).toFixed(2)}</span>
            </div>
          `}
          <div class="flex justify-between py-2 border-b-2 border-slate-900 font-extrabold text-sm">
            <span>Grand Total (INR):</span>
            <span class="font-mono text-base">₹ ${Number(inv.grand_total || 0).toFixed(2)}</span>
          </div>
          <p class="text-[10px] text-slate-500 pt-1">Chargeable (in words): <b>Rupees ${numberToWordsIndian(inv.grand_total)} Only</b></p>
        </div>
      </div>

      <!-- Signatures Footer -->
      <div class="mt-8 pt-6 border-t border-slate-300 flex justify-between items-end text-xs">
        <div>
          <div class="w-16 h-16 qr-box rounded"></div>
          <p class="text-[10px] text-slate-500 mt-1">A.K. Metal Industries Verified</p>
        </div>
        <div class="text-right">
          <p class="font-bold text-slate-900 uppercase">For ${escapeHtml(biz.business_name)}</p>
          <div class="h-12"></div>
          <p class="text-slate-600 font-bold border-t border-slate-400 pt-1">Authorized Partner / Manager</p>
        </div>
      </div>

    </div>
  `;

  document.getElementById('printInvoiceModal').classList.remove('hidden');
}

function previewEway(ewayId) {
  const b = STATE.ewayBills.find(x => x.id === ewayId);
  if (!b) return;

  STATE.activeViewingEway = b;

  const biz = STATE.businessProfile || {
    business_name: 'A.K. METAL INDUSTRIES',
    gstin: '07AAAAA0000A1Z5'
  };

  const paper = document.getElementById('printEwayPaper');
  paper.innerHTML = `
    <div class="border-2 border-slate-900 p-6 max-w-3xl mx-auto font-sans text-slate-900 bg-white">
      
      <!-- E-Way Bill Header with Logo -->
      <div class="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <img src="${CONFIG.logoUrl}" alt="Logo" class="w-12 h-12 object-contain">
          <div>
            <h2 class="text-xl font-black uppercase tracking-wider text-slate-900">E-WAY BILL</h2>
            <p class="text-xs font-bold text-slate-700">Form GST EWB-01 (Rule 138 of the CGST Rules, 2017)</p>
            <p class="text-[11px] font-bold text-[#8c4618]">Consignment: Copper Scrap & Recycled Materials</p>
          </div>
        </div>
        <div class="text-right">
          <div class="barcode-box w-36 h-8"></div>
          <span class="font-mono text-xs font-black">${b.eway_no}</span>
        </div>
      </div>

      <!-- Main E-Way Key Numbers -->
      <div class="grid grid-cols-2 gap-4 py-3 border-b-2 border-slate-900 text-xs bg-slate-50 p-3 rounded mt-3">
        <div>
          <p class="font-bold">E-Way Bill No: <span class="font-mono text-sm font-black text-slate-900">${b.eway_no}</span></p>
          <p class="text-slate-600">Generated Date: <span class="font-bold text-slate-900">${b.gen_date}</span></p>
          <p class="text-slate-600">Generated By: <span class="font-mono font-bold">${escapeHtml(biz.gstin || '07AAAAA0000A1Z5')} - ${escapeHtml(biz.business_name)}</span></p>
        </div>
        <div class="text-right">
          <p class="font-bold text-emerald-800">Valid From: <span class="font-mono">${b.gen_date}</span></p>
          <p class="font-bold text-rose-800">Valid Until: <span class="font-mono text-sm">${b.valid_until} (11:59 PM)</span></p>
          <p class="text-slate-600">Route Distance: <span class="font-bold text-slate-900">${b.distance_km} KM</span></p>
        </div>
      </div>

      <!-- PART A -->
      <div class="mt-4">
        <div class="bg-slate-900 text-white font-black text-xs px-3 py-1.5 uppercase flex justify-between">
          <span>PART - A (Consignment Information)</span>
          <span>Doc Ref: ${escapeHtml(b.invoice_no)}</span>
        </div>
        <table class="w-full text-left text-xs border border-slate-900 border-t-0">
          <tbody class="divide-y divide-slate-200">
            <tr>
              <td class="p-2 font-bold w-1/3 bg-slate-50">1. GSTIN of Supplier:</td>
              <td class="p-2 font-mono font-bold">${escapeHtml(biz.gstin || '07AAAAA0000A1Z5')}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">2. Place of Dispatch:</td>
              <td class="p-2">${escapeHtml(b.from_place)} (PIN: ${escapeHtml(b.from_pincode)})</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">3. Place of Delivery:</td>
              <td class="p-2">${escapeHtml(b.to_place)} (PIN: ${escapeHtml(b.to_pincode)})</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">4. Document No. & Date:</td>
              <td class="p-2 font-mono font-bold">${escapeHtml(b.invoice_no)} Dt. ${escapeHtml(b.gen_date)}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">5. Value of Scrap (₹):</td>
              <td class="p-2 font-mono font-black text-sm">₹ ${Number(b.total_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">6. Scrap Description:</td>
              <td class="p-2 font-bold">${escapeHtml(b.item_commodity)}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">7. Reason for Transportation:</td>
              <td class="p-2 font-bold">${escapeHtml(b.supply_type || 'Outward - Supply')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- PART B -->
      <div class="mt-4">
        <div class="bg-[#8c4618] text-white font-black text-xs px-3 py-1.5 uppercase flex justify-between">
          <span>PART - B (Vehicle & Lorry Details)</span>
          <span>Mode: ${escapeHtml(b.transport_mode)}</span>
        </div>
        <table class="w-full text-left text-xs border border-slate-900 border-t-0">
          <thead class="bg-slate-100 font-bold border-b border-slate-300">
            <tr>
              <th class="p-2">Mode</th>
              <th class="p-2">Vehicle / Lorry No</th>
              <th class="p-2">From Yard</th>
              <th class="p-2">Entered Date</th>
              <th class="p-2">Transporter Name</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="p-2 font-semibold">${escapeHtml(b.transport_mode)}</td>
              <td class="p-2 font-mono font-black text-sm text-slate-900">${escapeHtml(b.vehicle_no)}</td>
              <td class="p-2">${escapeHtml(b.from_place)}</td>
              <td class="p-2 font-mono">${escapeHtml(b.gen_date)}</td>
              <td class="p-2 font-bold">${escapeHtml(b.transporter_name)} <br><span class="font-mono text-[10px] text-slate-500">${escapeHtml(b.transporter_id || 'Self')}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Verification Notice -->
      <div class="mt-6 pt-4 border-t-2 border-slate-900 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-16 h-16 qr-box rounded"></div>
          <div class="text-[11px] text-slate-600">
            <p class="font-bold text-slate-900">Scan at Interstate / Intra-state Checkpost</p>
            <p>A.K. Metal Industries - Transit Verification</p>
          </div>
        </div>
        <div class="text-right text-[11px] text-slate-500">
          <p>Electronic Way Bill - No physical signature required</p>
          <p class="font-mono text-[10px]">${b.eway_no} / SYSTEM AUTH</p>
        </div>
      </div>

    </div>
  `;

  document.getElementById('printEwayModal').classList.remove('hidden');
}

// ================= IMAGE COMPRESSION HELPER =================
function compressImageLocally(file, maxWidth = 1200, maxHeight = 1200, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas compression failed'));
        }, 'image/jpeg', quality);
      };
      img.onerror = () => reject(new Error('Failed to load image for compression'));
      img.src = event.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

// ================= DROPDOWNS & HELPERS =================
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