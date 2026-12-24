/**
 * KhataGST Pro - Full Stack Business Ledger, GST Billing & E-Way Bill Application
 * Uses TrumpleDroid generic cloud backend with 100% deterministic local business math.
 */

// ================= GLOBAL CONFIG & STATE =================
const CONFIG = {
  apiBaseUrl: 'https://trumpledroid-api.cloudbeta28624.workers.dev',
  appName: 'khatagstpro',
  appId: 'khatagstpro'
};

const STATE = {
  token: localStorage.getItem('khatagst_token') || null,
  user: null,
  businessProfile: null,
  parties: [],
  transactions: [],
  invoices: [],
  ewayBills: [],
  selectedPartyId: null,
  khataFilter: 'all'
};

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', async () => {
  // Read app metadata
  try {
    const metaRes = await fetch('app-meta.json');
    if (metaRes.ok) {
      const meta = await metaRes.json();
      CONFIG.appId = meta.app_id || meta.app_name || CONFIG.appId;
      CONFIG.appName = meta.app_name || CONFIG.appName;
    }
  } catch (e) {
    console.warn('Using fallback app ID');
  }

  setupEventListeners();
  checkAuthSession();
});

// ================= API CLIENT =================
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
  }
};

// ================= UI NOTIFICATIONS =================
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  const bg = type === 'success' ? 'bg-emerald-600' : (type === 'error' ? 'bg-rose-600' : 'bg-slate-800');
  toast.className = `${bg} text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 transform transition-all duration-300 pointer-events-auto`;
  toast.innerHTML = `<span>${type === 'success' ? '✓' : (type === 'error' ? '✕' : 'ℹ')}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ================= EVENT LISTENERS SETUP =================
function setupEventListeners() {
  // Auth Tabs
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
  document.getElementById('quickCreateInvoiceBtn')?.addEventListener('click', () => openInvoiceModal());

  // Business Profile Form
  document.getElementById('businessProfileForm')?.addEventListener('submit', handleSaveProfile);

  // Party Form
  document.getElementById('partyForm')?.addEventListener('submit', handleSaveParty);

  // Transaction Form
  document.getElementById('txForm')?.addEventListener('submit', handleSaveTx);

  // Invoice Form & Live calculation
  document.getElementById('invoiceForm')?.addEventListener('submit', handleSaveInvoice);
  document.getElementById('invTaxTypeInput')?.addEventListener('change', calculateInvoiceTotals);
  document.getElementById('invPartySelect')?.addEventListener('change', handleInvoicePartySelect);

  // E-Way Form & Linked Invoice
  document.getElementById('ewayForm')?.addEventListener('submit', handleSaveEway);
  document.getElementById('ewayInvoiceLink')?.addEventListener('change', handleEwayInvoiceSelect);
  document.getElementById('ewayDistance')?.addEventListener('input', calculateEwayValidity);

  // Search & Filter Listeners
  document.getElementById('partySearchInput')?.addEventListener('input', renderPartiesList);
  document.getElementById('invoiceSearchInput')?.addEventListener('input', renderInvoicesTable);

  // WhatsApp Reminder Trigger
  document.getElementById('sendWhatsappBtn')?.addEventListener('click', sendWhatsAppReminder);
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
    loginBtn.className = 'flex-1 py-2 text-sm font-semibold rounded-lg bg-white text-indigo-600 shadow-sm transition-all';
    regBtn.className = 'flex-1 py-2 text-sm font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition-all';
  } else {
    loginForm.classList.add('hidden');
    regForm.classList.remove('hidden');
    regBtn.className = 'flex-1 py-2 text-sm font-semibold rounded-lg bg-white text-emerald-600 shadow-sm transition-all';
    loginBtn.className = 'flex-1 py-2 text-sm font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition-all';
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const submitBtn = document.getElementById('regSubmitBtn');

  submitBtn.disabled = true;
  submitBtn.innerText = 'Creating Account...';

  try {
    const regRes = await ApiClient.register(email, password);
    if (!regRes.success) {
      throw new Error(regRes.error || regRes.message || 'Registration failed');
    }

    // Step 2: Auto-login after successful registration to retrieve Bearer token
    showToast('Registration successful! Signing in...', 'success');
    const loginRes = await ApiClient.login(email, password);
    if (loginRes.success && loginRes.token) {
      STATE.token = loginRes.token;
      STATE.user = loginRes.user || { email };
      localStorage.setItem('khatagst_token', STATE.token);
      onAuthenticated();
    } else {
      toggleAuthForm('login');
      showToast('Account created. Please log in with your password.', 'info');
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
  submitBtn.innerText = 'Signing In...';

  try {
    const res = await ApiClient.login(email, password);
    if (res.success && res.token) {
      STATE.token = res.token;
      STATE.user = res.user || { email };
      localStorage.setItem('khatagst_token', STATE.token);
      showToast('Welcome to KhataGST Pro!', 'success');
      onAuthenticated();
    } else {
      throw new Error(res.error || res.message || 'Invalid credentials');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = 'Sign In to Dashboard';
  }
}

async function handleRequestOtp() {
  const email = document.getElementById('otpEmail').value.trim();
  if (!email) {
    showToast('Please enter your email', 'error');
    return;
  }
  const btn = document.getElementById('sendOtpBtn');
  btn.disabled = true;
  btn.innerText = 'Sending...';

  try {
    const res = await ApiClient.requestOtp(email);
    if (res.success) {
      showToast('OTP sent to email. Please check your inbox.', 'success');
      document.getElementById('otpStep2').classList.remove('hidden');
    } else {
      throw new Error(res.error || res.message || 'Could not send OTP');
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
    showToast('Please fill email, OTP and new password', 'error');
    return;
  }

  const btn = document.getElementById('resetPasswordBtn');
  btn.disabled = true;
  btn.innerText = 'Resetting...';

  try {
    const res = await ApiClient.resetPassword(email, otp, newPassword);
    if (res.success) {
      showToast('Password reset successfully! Please login.', 'success');
      document.getElementById('forgotPasswordView').classList.add('hidden');
      document.getElementById('loginForm').classList.remove('hidden');
      document.getElementById('loginEmail').value = email;
      document.getElementById('loginPassword').value = '';
    } else {
      throw new Error(res.error || res.message || 'Password reset failed');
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
  localStorage.removeItem('khatagst_token');
  document.getElementById('mainApp').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
  showToast('Logged out successfully', 'info');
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
  await loadAllBusinessData();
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

  if (tabId === 'tab-khata') {
    renderPartiesList();
  } else if (tabId === 'tab-invoices') {
    renderInvoicesTable();
  } else if (tabId === 'tab-eway') {
    renderEwayTable();
  } else if (tabId === 'tab-dashboard') {
    updateDashboardMetrics();
  }
}

// ================= LOAD CLOUD DATA =================
async function loadAllBusinessData() {
  try {
    const [profileRecs, partyRecs, txRecs, invoiceRecs, ewayRecs] = await Promise.all([
      ApiClient.readData('business_profile').catch(() => []),
      ApiClient.readData('parties').catch(() => []),
      ApiClient.readData('transactions').catch(() => []),
      ApiClient.readData('invoices').catch(() => []),
      ApiClient.readData('eway_bills').catch(() => [])
    ]);

    // Parse business profile
    if (profileRecs.length > 0) {
      STATE.businessProfile = { id: profileRecs[0].id, ...profileRecs[0].data };
      populateProfileForm();
    } else {
      document.getElementById('profileWarningBanner').classList.remove('hidden');
    }

    // Parse parties
    STATE.parties = partyRecs.map(r => ({ id: r.id, ...r.data }));
    // Parse transactions
    STATE.transactions = txRecs.map(r => ({ id: r.id, ...r.data }));
    // Parse invoices
    STATE.invoices = invoiceRecs.map(r => ({ id: r.id, ...r.data }));
    // Parse eway bills
    STATE.ewayBills = ewayRecs.map(r => ({ id: r.id, ...r.data }));

    updateDashboardMetrics();
    renderPartiesList();
    renderInvoicesTable();
    renderEwayTable();
    populatePartyDropdowns();
  } catch (err) {
    console.error('Error fetching data:', err);
    showToast('Failed to sync business records', 'error');
  }
}

// ================= BUSINESS PROFILE =================
function populateProfileForm() {
  if (!STATE.businessProfile) return;
  const p = STATE.businessProfile;
  document.getElementById('profBusinessName').value = p.business_name || '';
  document.getElementById('profGstin').value = p.gstin || '';
  document.getElementById('profPhone').value = p.phone || '';
  document.getElementById('profEmail').value = p.email || '';
  document.getElementById('profAddress').value = p.address || '';
  document.getElementById('profState').value = p.state || '';
  document.getElementById('profStateCode').value = p.state_code || '';
  document.getElementById('profBankName').value = p.bank_name || '';
  document.getElementById('profAccountNo').value = p.account_no || '';
  document.getElementById('profIfsc').value = p.ifsc || '';
  document.getElementById('profUpi').value = p.upi_id || '';

  // Header badges
  if (p.business_name) {
    document.getElementById('navBusinessName').innerText = p.business_name;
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
  btn.innerText = 'Saving Profile...';

  const data = {
    business_name: document.getElementById('profBusinessName').value.trim(),
    gstin: document.getElementById('profGstin').value.trim().toUpperCase(),
    phone: document.getElementById('profPhone').value.trim(),
    email: document.getElementById('profEmail').value.trim(),
    address: document.getElementById('profAddress').value.trim(),
    state: document.getElementById('profState').value.trim(),
    state_code: document.getElementById('profStateCode').value.trim(),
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
    showToast('Business details updated successfully!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = 'Save Business Profile';
  }
}

// ================= DETERMINISTIC LOCAL CALCULATIONS =================
// 1. Calculate party balances deterministically from transactions
function calculatePartyBalance(partyId) {
  const partyTxs = STATE.transactions.filter(t => t.party_id === partyId);
  let totalGave = 0; // You gave / Udhar
  let totalGot = 0;  // You got / Jama

  partyTxs.forEach(t => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'gave') totalGave += amt;
    else if (t.type === 'got') totalGot += amt;
  });

  const netBalance = totalGave - totalGot; // positive = You will receive (Lene hain); negative = You will pay (Dene hain)
  return {
    totalGave,
    totalGot,
    netBalance,
    txCount: partyTxs.length
  };
}

// 2. Calculate overall dashboard balances
function calculateOverallBalances() {
  let overallGet = 0;  // Lene hain
  let overallGive = 0; // Dene hain

  STATE.parties.forEach(p => {
    const { netBalance } = calculatePartyBalance(p.id);
    if (netBalance > 0) overallGet += netBalance;
    else if (netBalance < 0) overallGive += Math.abs(netBalance);
  });

  let totalInvoiced = 0;
  STATE.invoices.forEach(inv => {
    totalInvoiced += Number(inv.grand_total) || 0;
  });

  return {
    totalGet: overallGet,
    totalGive: overallGive,
    totalInvoiced,
    invoiceCount: STATE.invoices.length,
    ewayCount: STATE.ewayBills.length
  };
}

// 3. E-Way validity formula: Math.max(1, Math.ceil(distance_km / 200))
function calculateEwayValidityDays(distanceKm) {
  const km = Number(distanceKm) || 0;
  if (km <= 0) return 1;
  return Math.max(1, Math.ceil(km / 200));
}

// ================= DASHBOARD METRICS RENDER =================
function updateDashboardMetrics() {
  const metrics = calculateOverallBalances();
  document.getElementById('dashTotalGet').innerText = `₹ ${metrics.totalGet.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashTotalGive').innerText = `₹ ${metrics.totalGive.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashTotalInvoiced').innerText = `₹ ${metrics.totalInvoiced.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dashInvoiceCount').innerText = `${metrics.invoiceCount} GST Tax Invoices`;
  document.getElementById('dashEwayCount').innerText = metrics.ewayCount;

  // Render recent parties on dashboard
  const partiesList = document.getElementById('dashPartiesList');
  if (STATE.parties.length === 0) {
    partiesList.innerHTML = `<p class="text-xs text-slate-400 py-6 text-center">No parties registered yet. Add customer/supplier to track khata.</p>`;
  } else {
    const topParties = [...STATE.parties].slice(0, 5);
    partiesList.innerHTML = topParties.map(p => {
      const { netBalance } = calculatePartyBalance(p.id);
      const isDue = netBalance > 0;
      const isAdv = netBalance < 0;
      const balColor = isDue ? 'text-emerald-600' : (isAdv ? 'text-rose-600' : 'text-slate-500');
      const balLabel = isDue ? 'You will get' : (isAdv ? 'You will give' : 'Settled');

      return `
        <div onclick="selectParty('${p.id}'); switchTab('tab-khata');" class="py-2.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer rounded-lg px-2">
          <div>
            <div class="text-xs font-bold text-slate-800">${escapeHtml(p.name)}</div>
            <div class="text-[11px] text-slate-400">${escapeHtml(p.phone || '')} • ${p.type === 'customer' ? 'Customer' : 'Supplier'}</div>
          </div>
          <div class="text-right">
            <div class="text-xs font-mono font-bold ${balColor}">₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            <div class="text-[10px] text-slate-400">${balLabel}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render recent invoices on dashboard
  const invList = document.getElementById('dashInvoicesList');
  if (STATE.invoices.length === 0) {
    invList.innerHTML = `<p class="text-xs text-slate-400 py-6 text-center">No GST bills created yet.</p>`;
  } else {
    const recentInvs = [...STATE.invoices].reverse().slice(0, 5);
    invList.innerHTML = recentInvs.map(inv => `
      <div onclick="previewInvoice('${inv.id}')" class="py-2.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer rounded-lg px-2">
        <div>
          <div class="text-xs font-bold text-indigo-700">${escapeHtml(inv.invoice_no)}</div>
          <div class="text-[11px] text-slate-600">${escapeHtml(inv.party_name)} • ${escapeHtml(inv.date)}</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-mono font-bold text-slate-900">₹ ${Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="text-[10px] text-emerald-600 font-semibold">Ready to print</div>
        </div>
      </div>
    `).join('');
  }
}

// ================= KHATABOOK (LEDGER) OPERATIONS =================
function setKhataFilter(filter) {
  STATE.khataFilter = filter;
  ['all', 'customer', 'supplier'].forEach(f => {
    const btn = document.getElementById(`khataFilter${f.charAt(0).toUpperCase() + f.slice(1)}` + (f === 'all' ? 'All' : 's'));
    if (!btn) return;
    if (f === filter) {
      btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white';
    } else {
      btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200';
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

  document.getElementById('partyListCountBadge').innerText = filtered.length;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="p-6 text-center text-xs text-slate-400">
        No parties found matching filter.
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(p => {
    const { netBalance } = calculatePartyBalance(p.id);
    const isSelected = STATE.selectedPartyId === p.id;
    const isDue = netBalance > 0;
    const isAdv = netBalance < 0;
    const colorClass = isDue ? 'text-emerald-600' : (isAdv ? 'text-rose-600' : 'text-slate-500');
    const badgeText = isDue ? 'Lene hain' : (isAdv ? 'Dene hain' : 'Settled');

    return `
      <div onclick="selectParty('${p.id}')" class="p-3 cursor-pointer rounded-xl transition-all ${isSelected ? 'bg-indigo-50 border border-indigo-200' : 'hover:bg-slate-50'}">
        <div class="flex items-center justify-between">
          <div class="font-bold text-xs text-slate-800 truncate">${escapeHtml(p.name)}</div>
          <div class="font-mono text-xs font-bold ${colorClass}">
            ₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div class="flex items-center justify-between mt-1 text-[11px] text-slate-500">
          <span>${escapeHtml(p.phone || '')}</span>
          <span class="text-[10px] font-semibold uppercase ${colorClass}">${badgeText}</span>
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
  document.getElementById('activePartyPhone').innerText = `Mobile: ${party.phone || 'Not provided'}`;
  document.getElementById('activePartyGstin').innerText = party.gstin ? `GSTIN: ${party.gstin}` : 'Non-GST Registered';

  const typeBadge = document.getElementById('activePartyTypeBadge');
  typeBadge.innerText = party.type === 'customer' ? 'Customer (Grahak)' : 'Supplier (Vyapari)';
  typeBadge.className = party.type === 'customer' 
    ? 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800'
    : 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-800';

  renderPartyTransactions(partyId);
}

function renderPartyTransactions(partyId) {
  const { netBalance } = calculatePartyBalance(partyId);
  const balEl = document.getElementById('activePartyNetBalance');
  
  if (netBalance > 0) {
    balEl.innerText = `₹ ${netBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    balEl.className = 'text-2xl font-black font-mono text-emerald-600';
  } else if (netBalance < 0) {
    balEl.innerText = `₹ ${Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    balEl.className = 'text-2xl font-black font-mono text-rose-600';
  } else {
    balEl.innerText = '₹ 0.00';
    balEl.className = 'text-2xl font-black font-mono text-slate-600';
  }

  const txs = STATE.transactions.filter(t => t.party_id === partyId).sort((a,b) => new Date(b.date) - new Date(a.date));
  const tbody = document.getElementById('partyTxTableBody');

  if (txs.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="p-6 text-center text-xs text-slate-400">
          No transactions yet. Click "You Gave" or "You Got" above to add an entry.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = txs.map(t => {
    const isGave = t.type === 'gave';
    return `
      <tr class="hover:bg-slate-50">
        <td class="p-3 text-slate-700 whitespace-nowrap">${escapeHtml(t.date || '')}</td>
        <td class="p-3 text-slate-800 font-medium">${escapeHtml(t.note || '-')}</td>
        <td class="p-3 text-right font-mono font-bold text-rose-600">${isGave ? `₹ ${Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
        <td class="p-3 text-right font-mono font-bold text-emerald-600">${!isGave ? `₹ ${Number(t.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
        <td class="p-3 text-center">
          <button onclick="deleteTx('${t.id}')" class="text-rose-500 hover:text-rose-700 font-bold text-xs" title="Delete entry">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
}

function openPartyModal(defaultType = 'customer') {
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
  const gstin = document.getElementById('partyGstinInput').value.trim().toUpperCase();
  const state = document.getElementById('partyStateInput').value.trim();

  try {
    const rec = await ApiClient.createData('parties', {
      name,
      phone,
      type,
      gstin,
      address: '',
      state
    });
    STATE.parties.push({ id: rec.id, ...rec.data });
    showToast(`${name} added to ${type === 'customer' ? 'Customers' : 'Suppliers'}!`, 'success');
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

function openTxModal(type) {
  if (!STATE.selectedPartyId) {
    showToast('Please select a party first', 'error');
    return;
  }
  document.getElementById('txTypeInput').value = type;
  document.getElementById('txAmountInput').value = '';
  document.getElementById('txNoteInput').value = '';
  document.getElementById('txDateInput').value = new Date().toISOString().split('T')[0];

  const title = document.getElementById('txModalTitle');
  const btn = document.getElementById('saveTxBtn');
  if (type === 'gave') {
    title.innerText = '🔴 You Gave Money / Goods (Udhar)';
    btn.className = 'px-5 py-2 text-xs font-bold text-white bg-rose-600 rounded-xl shadow-xs';
  } else {
    title.innerText = '🟢 You Got Money / Payment (Jama)';
    btn.className = 'px-5 py-2 text-xs font-bold text-white bg-emerald-600 rounded-xl shadow-xs';
  }

  document.getElementById('txModal').classList.remove('hidden');
}

async function handleSaveTx(e) {
  e.preventDefault();
  if (!STATE.selectedPartyId) return;

  const btn = document.getElementById('saveTxBtn');
  btn.disabled = true;

  const type = document.getElementById('txTypeInput').value;
  const amount = Number(document.getElementById('txAmountInput').value);
  const date = document.getElementById('txDateInput').value;
  const note = document.getElementById('txNoteInput').value.trim();

  try {
    const rec = await ApiClient.createData('transactions', {
      party_id: STATE.selectedPartyId,
      type,
      amount,
      note,
      date
    });
    STATE.transactions.push({ id: rec.id, ...rec.data });
    showToast('Transaction recorded in Khata!', 'success');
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
    showToast('Customer phone number not available', 'error');
    return;
  }

  const { netBalance } = calculatePartyBalance(party.id);
  const myBizName = STATE.businessProfile ? STATE.businessProfile.business_name : 'Our Store';
  
  let msg = '';
  if (netBalance > 0) {
    msg = `Namaste ${party.name}, your payment balance of Rs. ${netBalance.toFixed(2)} is pending with ${myBizName}. Kindly clear the due amount at your earliest convenience. Thank you!`;
  } else {
    msg = `Namaste ${party.name}, this is your updated account statement from ${myBizName}. Account balance: Rs. ${Math.abs(netBalance).toFixed(2)}. Thank you for your business!`;
  }

  const cleanPhone = party.phone.replace(/[^0-9]/g, '');
  const url = `https://api.whatsapp.com/send?phone=${cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone}&text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

// ================= GST INVOICE CREATION & LIVE MATH =================
let invoiceItemCount = 0;

function openInvoiceModal() {
  const form = document.getElementById('invoiceForm');
  form.reset();
  document.getElementById('invDateInput').value = new Date().toISOString().split('T')[0];
  document.getElementById('invNumberInput').value = `INV-${new Date().getFullYear()}-${String(STATE.invoices.length + 1).padStart(3, '0')}`;
  
  // Set default state from business profile
  if (STATE.businessProfile && STATE.businessProfile.state) {
    document.getElementById('invPartyState').value = STATE.businessProfile.state;
  }

  const tbody = document.getElementById('invoiceItemsTbody');
  tbody.innerHTML = '';
  invoiceItemCount = 0;

  // Add 2 default empty rows
  addInvoiceItemRow('Item / Goods Description', '1001', 1, 1000, 0, 18);
  addInvoiceItemRow('', '', 1, 0, 0, 18);

  calculateInvoiceTotals();
  document.getElementById('invoiceModal').classList.remove('hidden');
}

function addInvoiceItemRow(desc = '', hsn = '', qty = 1, rate = 0, disc = 0, gst = 18) {
  invoiceItemCount++;
  const tbody = document.getElementById('invoiceItemsTbody');
  const rowId = `itemRow_${invoiceItemCount}`;

  const tr = document.createElement('tr');
  tr.id = rowId;
  tr.className = 'hover:bg-slate-50 transition-colors';
  tr.innerHTML = `
    <td class="p-2">
      <input type="text" class="item-desc w-full px-2 py-1 border border-slate-200 rounded text-xs" placeholder="Product name" value="${escapeHtml(desc)}">
    </td>
    <td class="p-2">
      <input type="text" class="item-hsn w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono" placeholder="HSN" value="${escapeHtml(hsn)}">
    </td>
    <td class="p-2">
      <input type="number" min="1" step="1" class="item-qty w-full px-2 py-1 border border-slate-200 rounded text-xs text-right font-mono" value="${qty}">
    </td>
    <td class="p-2">
      <input type="number" min="0" step="0.01" class="item-rate w-full px-2 py-1 border border-slate-200 rounded text-xs text-right font-mono" value="${rate}">
    </td>
    <td class="p-2">
      <input type="number" min="0" max="100" step="0.1" class="item-disc w-full px-2 py-1 border border-slate-200 rounded text-xs text-right font-mono" value="${disc}">
    </td>
    <td class="p-2">
      <select class="item-gst w-full px-1.5 py-1 border border-slate-200 rounded text-xs font-semibold">
        <option value="0" ${gst === 0 ? 'selected' : ''}>0%</option>
        <option value="5" ${gst === 5 ? 'selected' : ''}>5%</option>
        <option value="12" ${gst === 12 ? 'selected' : ''}>12%</option>
        <option value="18" ${gst === 18 ? 'selected' : ''}>18%</option>
        <option value="28" ${gst === 28 ? 'selected' : ''}>28%</option>
      </select>
    </td>
    <td class="p-2 text-right font-mono font-bold text-slate-800 item-taxable-val">
      ₹ 0.00
    </td>
    <td class="p-2 text-center">
      <button type="button" onclick="removeInvoiceItemRow('${rowId}')" class="text-rose-500 hover:text-rose-700 font-bold">&times;</button>
    </td>
  `;

  tbody.appendChild(tr);

  // Bind live listeners on inputs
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

// Deterministic Invoice Subtotal and GST Tax calculation
function calculateInvoiceTotals() {
  const taxScheme = document.getElementById('invTaxTypeInput').value; // 'intra' or 'inter'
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

    // Line formula: (qty * rate) - discount
    const rawVal = qty * rate;
    const discountAmt = (rawVal * disc) / 100;
    const taxableVal = Math.max(0, rawVal - discountAmt);

    row.querySelector('.item-taxable-val').innerText = `₹ ${taxableVal.toFixed(2)}`;
    totalTaxable += taxableVal;

    // Tax calculation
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

  // Update UI values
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

    // Auto-detect interstate vs intrastate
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
    showToast('Please add at least one line item', 'error');
    btn.disabled = false;
    return;
  }

  const invoiceData = {
    invoice_no: document.getElementById('invNumberInput').value.trim(),
    date: document.getElementById('invDateInput').value,
    due_date: document.getElementById('invDateInput').value,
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
    notes: document.getElementById('invNotesInput').value.trim(),
    status: 'Issued'
  };

  try {
    const rec = await ApiClient.createData('invoices', invoiceData);
    STATE.invoices.push({ id: rec.id, ...rec.data });
    showToast(`Invoice ${invoiceData.invoice_no} generated!`, 'success');
    closeModal('invoiceModal');
    renderInvoicesTable();
    updateDashboardMetrics();
    populatePartyDropdowns();

    // If grand total > 50,000 notify user about E-Way bill requirement
    if (totals.grandTotal >= 50000) {
      if (confirm(`Invoice total is ₹ ${totals.grandTotal.toFixed(2)} (Exceeds ₹50,000). Would you like to generate an official E-Way Bill for transport?`)) {
        openEwayModalForInvoice(rec.id);
      }
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function renderInvoicesTable() {
  const tbody = document.getElementById('invoicesTableBody');
  const emptyState = document.getElementById('invoicesEmptyState');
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
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  tbody.innerHTML = filtered.map(inv => `
    <tr class="hover:bg-slate-50 transition-colors">
      <td class="p-3.5 font-bold font-mono text-indigo-700">${escapeHtml(inv.invoice_no)}</td>
      <td class="p-3.5 text-slate-600">${escapeHtml(inv.date)}</td>
      <td class="p-3.5">
        <div class="font-bold text-slate-800">${escapeHtml(inv.party_name)}</div>
        <div class="text-[10px] text-slate-500 font-mono">${escapeHtml(inv.party_gstin || 'Non-GST')}</div>
      </td>
      <td class="p-3.5 text-right font-mono text-slate-600">₹ ${Number(inv.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-right font-mono text-slate-600">₹ ${Number(inv.total_tax || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-right font-mono font-bold text-slate-900">₹ ${Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-center">
        <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
          ${escapeHtml(inv.status || 'Issued')}
        </span>
      </td>
      <td class="p-3.5 text-center whitespace-nowrap">
        <button onclick="previewInvoice('${inv.id}')" class="px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded text-xs font-bold mr-1">
          🖨️ Print
        </button>
        <button onclick="openEwayModalForInvoice('${inv.id}')" class="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded text-xs font-bold mr-1" title="Generate E-Way Bill">
          🚚 E-Way
        </button>
        <button onclick="deleteInvoice('${inv.id}')" class="text-rose-500 hover:text-rose-700 text-xs font-bold">
          🗑️
        </button>
      </td>
    </tr>
  `).join('');
}

async function deleteInvoice(invId) {
  if (!confirm('Are you sure you want to delete this GST Invoice?')) return;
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

// ================= E-WAY BILL SYSTEM =================
function calculateEwayValidity() {
  const km = Number(document.getElementById('ewayDistance').value) || 0;
  const days = calculateEwayValidityDays(km);
  document.getElementById('ewayCalcValidity').value = `${days} Day(s)`;
}

function openEwayModal() {
  document.getElementById('ewayForm').reset();
  document.getElementById('ewayDocDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('ewayDistance').value = '150';
  calculateEwayValidity();

  if (STATE.businessProfile) {
    document.getElementById('ewayFromPlace').value = STATE.businessProfile.state || 'Headquarters';
    document.getElementById('ewayFromPin').value = '110001';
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
  document.getElementById('ewayItemDesc').value = 'Merchandise Goods';
}

async function handleSaveEway(e) {
  e.preventDefault();
  const btn = document.getElementById('saveEwayBtn');
  btn.disabled = true;

  const distanceKm = Number(document.getElementById('ewayDistance').value) || 0;
  const validityDays = calculateEwayValidityDays(distanceKm);
  
  // Calculate expiry date
  const expDate = new Date();
  expDate.setDate(expDate.getDate() + validityDays);

  // Generate 12-digit standard e-way bill mock format
  const ewayNo = `${Math.floor(1000 + Math.random() * 9000)}${Math.floor(1000 + Math.random() * 9000)}${Math.floor(1000 + Math.random() * 9000)}`;

  const ewayData = {
    eway_no: ewayNo,
    invoice_no: document.getElementById('ewayDocNo').value.trim(),
    invoice_id: document.getElementById('ewayInvoiceLink').value || '',
    gen_date: document.getElementById('ewayDocDate').value,
    supply_type: document.getElementById('ewaySupplyType').value,
    sub_type: 'Supply',
    from_place: document.getElementById('ewayFromPlace').value.trim(),
    from_pincode: document.getElementById('ewayFromPin').value.trim(),
    to_place: document.getElementById('ewayToPlace').value.trim(),
    to_pincode: document.getElementById('ewayToPin').value.trim(),
    distance_km: distanceKm,
    transporter_name: document.getElementById('ewayTransName').value.trim() || 'Self',
    transporter_id: document.getElementById('ewayTransId').value.trim().toUpperCase(),
    transport_mode: document.getElementById('ewayTransportMode').value,
    vehicle_no: document.getElementById('ewayVehicleNo').value.trim().toUpperCase(),
    vehicle_type: 'Regular',
    valid_until: expDate.toISOString().split('T')[0],
    item_description: document.getElementById('ewayItemDesc').value.trim() || 'General Goods',
    total_value: Number(document.getElementById('ewayTotalValue').value) || 0
  };

  try {
    const rec = await ApiClient.createData('eway_bills', ewayData);
    STATE.ewayBills.push({ id: rec.id, ...rec.data });
    showToast(`E-Way Bill #${ewayNo} generated successfully!`, 'success');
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
  const emptyState = document.getElementById('ewayEmptyState');

  if (STATE.ewayBills.length === 0) {
    tbody.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  tbody.innerHTML = STATE.ewayBills.map(b => `
    <tr class="hover:bg-slate-50 transition-colors">
      <td class="p-3.5">
        <div class="font-mono font-bold text-blue-700">${escapeHtml(b.eway_no)}</div>
        <div class="text-[10px] text-slate-400 font-semibold">Generated: ${escapeHtml(b.gen_date)}</div>
      </td>
      <td class="p-3.5 font-mono text-slate-700 font-semibold">${escapeHtml(b.invoice_no)}</td>
      <td class="p-3.5">
        <div class="text-xs font-bold text-slate-800">${escapeHtml(b.from_place)} &rarr; ${escapeHtml(b.to_place)}</div>
        <div class="text-[10px] text-slate-400 font-mono">Pin: ${escapeHtml(b.from_pincode)} to ${escapeHtml(b.to_pincode)}</div>
      </td>
      <td class="p-3.5">
        <div class="font-mono font-bold text-slate-900">${escapeHtml(b.vehicle_no)}</div>
        <div class="text-[10px] text-slate-500">${escapeHtml(b.transporter_name)} (${escapeHtml(b.transport_mode)})</div>
      </td>
      <td class="p-3.5 text-right font-mono">${b.distance_km} KM</td>
      <td class="p-3.5 font-semibold text-emerald-700">${escapeHtml(b.valid_until)}</td>
      <td class="p-3.5 text-right font-mono font-bold text-slate-900">₹ ${Number(b.total_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      <td class="p-3.5 text-center">
        <button onclick="previewEway('${b.id}')" class="px-3 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded text-xs font-bold mr-1">
          🖨️ Slip
        </button>
        <button onclick="deleteEway('${b.id}')" class="text-rose-500 hover:text-rose-700 text-xs font-bold">
          🗑️
        </button>
      </td>
    </tr>
  `).join('');
}

async function deleteEway(id) {
  if (!confirm('Are you sure you want to delete this E-Way Bill record?')) return;
  try {
    await ApiClient.deleteData(id);
    STATE.ewayBills = STATE.ewayBills.filter(b => b.id !== id);
    showToast('E-Way bill removed', 'info');
    renderEwayTable();
    updateDashboardMetrics();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= PRINTABLE TEMPLATES =================
// 1. Standard Tax Invoice Format
function previewInvoice(invoiceId) {
  const inv = STATE.invoices.find(i => i.id === invoiceId);
  if (!inv) return;

  const biz = STATE.businessProfile || {
    business_name: 'VYAPAR TRADING CO.',
    gstin: '07AAAAA0000A1Z5',
    phone: '9876543210',
    address: 'Main Commercial Market',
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
      
      <!-- Top Title -->
      <div class="text-center pb-3 border-b-2 border-slate-900">
        <h2 class="text-xl font-black uppercase tracking-wider">TAX INVOICE</h2>
        <p class="text-[11px] font-semibold text-slate-600">(Issued under Section 31 of CGST Act, 2017)</p>
      </div>

      <!-- Business & Invoice Meta Grid -->
      <div class="grid grid-cols-2 gap-4 py-4 border-b-2 border-slate-900 text-xs">
        <div>
          <span class="text-[10px] font-bold uppercase text-slate-500">Sold By / Consignor</span>
          <h3 class="text-base font-extrabold text-slate-900">${escapeHtml(biz.business_name)}</h3>
          <p class="text-slate-700">${escapeHtml(biz.address || '')}</p>
          <p class="font-bold">GSTIN: <span class="font-mono">${escapeHtml(biz.gstin || 'UNREGISTERED')}</span></p>
          <p>State: ${escapeHtml(biz.state || '')} (Code: ${escapeHtml(biz.state_code || '')})</p>
          <p>Phone: ${escapeHtml(biz.phone || '')}</p>
        </div>
        <div class="text-right space-y-1">
          <div><span class="font-bold text-slate-600">Invoice No:</span> <span class="font-mono font-black text-sm text-indigo-900">${escapeHtml(inv.invoice_no)}</span></div>
          <div><span class="font-bold text-slate-600">Invoice Date:</span> <span class="font-mono font-bold">${escapeHtml(inv.date)}</span></div>
          <div><span class="font-bold text-slate-600">Place of Supply:</span> <span class="font-bold">${escapeHtml(inv.party_state || biz.state || '')}</span></div>
          <div><span class="font-bold text-slate-600">Tax Type:</span> <span class="uppercase font-bold">${isIntra ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</span></div>
        </div>
      </div>

      <!-- Buyer Details -->
      <div class="py-3 border-b-2 border-slate-900 text-xs">
        <span class="text-[10px] font-bold uppercase text-slate-500">Billed To (Customer Details)</span>
        <div class="flex justify-between items-start mt-1">
          <div>
            <h4 class="font-bold text-sm text-slate-900">${escapeHtml(inv.party_name)}</h4>
            <p class="text-slate-700">${escapeHtml(inv.party_address || 'Address on record')}</p>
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
            <th class="p-2 border-r border-slate-300">Description of Goods</th>
            <th class="p-2 border-r border-slate-300 text-center w-20">HSN</th>
            <th class="p-2 border-r border-slate-300 text-right w-14">Qty</th>
            <th class="p-2 border-r border-slate-300 text-right w-20">Rate (₹)</th>
            <th class="p-2 border-r border-slate-300 text-right w-14">Disc %</th>
            <th class="p-2 border-r border-slate-300 text-center w-14">GST %</th>
            <th class="p-2 text-right w-24">Amount (₹)</th>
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
                <td class="p-2 border-r border-slate-200 font-medium">${escapeHtml(it.description)}</td>
                <td class="p-2 border-r border-slate-200 text-center font-mono">${escapeHtml(it.hsn || '-')}</td>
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

      <!-- Calculation Totals Box -->
      <div class="grid grid-cols-2 gap-4 border-t-2 border-slate-900 pt-3 text-xs">
        <div class="space-y-2">
          <div class="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px]">
            <span class="font-bold block uppercase text-slate-700">Bank Details for Payment:</span>
            <span>Bank: ${escapeHtml(biz.bank_name || 'HDFC Bank')}</span><br>
            <span>A/c: ${escapeHtml(biz.account_no || 'Contact seller')}</span><br>
            <span>IFSC: ${escapeHtml(biz.ifsc || 'HDFC0001234')}</span><br>
            <span>UPI: ${escapeHtml(biz.upi_id || 'business@upi')}</span>
          </div>
          <div class="text-[11px] text-slate-500 italic">
            Terms: ${escapeHtml(inv.notes || 'Goods sold are non-refundable. All disputes subject to local jurisdiction.')}
          </div>
        </div>

        <div class="space-y-1 text-right">
          <div class="flex justify-between py-1 border-b border-slate-200">
            <span class="font-semibold text-slate-600">Taxable Subtotal:</span>
            <span class="font-mono font-bold">₹ ${Number(inv.subtotal || 0).toFixed(2)}</span>
          </div>
          ${isIntra ? `
            <div class="flex justify-between py-1 border-b border-slate-200">
              <span class="text-slate-600">CGST Amount:</span>
              <span class="font-mono font-bold">₹ ${Number(inv.cgst || 0).toFixed(2)}</span>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-200">
              <span class="text-slate-600">SGST Amount:</span>
              <span class="font-mono font-bold">₹ ${Number(inv.sgst || 0).toFixed(2)}</span>
            </div>
          ` : `
            <div class="flex justify-between py-1 border-b border-slate-200">
              <span class="text-slate-600">Integrated GST (IGST):</span>
              <span class="font-mono font-bold">₹ ${Number(inv.igst || 0).toFixed(2)}</span>
            </div>
          `}
          <div class="flex justify-between py-2 border-b-2 border-slate-900 font-extrabold text-sm">
            <span>Grand Total (INR):</span>
            <span class="font-mono text-base">₹ ${Number(inv.grand_total || 0).toFixed(2)}</span>
          </div>
          <p class="text-[10px] text-slate-500 pt-1">Amount Chargeable (in words): <b>Rupees ${numberToWordsIndian(inv.grand_total)} Only</b></p>
        </div>
      </div>

      <!-- Signatures Footer -->
      <div class="mt-8 pt-6 border-t border-slate-300 flex justify-between items-end text-xs">
        <div>
          <div class="w-16 h-16 qr-box rounded"></div>
          <p class="text-[10px] text-slate-400 mt-1">Digital GST Invoice</p>
        </div>
        <div class="text-right">
          <p class="font-bold text-slate-800">For ${escapeHtml(biz.business_name)}</p>
          <div class="h-12"></div>
          <p class="text-slate-500 font-medium border-t border-slate-400 pt-1">Authorized Signatory</p>
        </div>
      </div>

    </div>
  `;

  document.getElementById('printInvoiceModal').classList.remove('hidden');
}

// 2. Standard Official E-Way Bill Format (Form GST EWB-01)
function previewEway(ewayId) {
  const b = STATE.ewayBills.find(x => x.id === ewayId);
  if (!b) return;

  const biz = STATE.businessProfile || {
    business_name: 'VYAPAR TRADING CO.',
    gstin: '07AAAAA0000A1Z5'
  };

  const paper = document.getElementById('printEwayPaper');
  paper.innerHTML = `
    <div class="border-2 border-slate-900 p-6 max-w-3xl mx-auto font-sans text-slate-900 bg-white">
      
      <!-- E-Way Bill Header -->
      <div class="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
        <div>
          <h2 class="text-xl font-black uppercase tracking-wider text-slate-900">E-WAY BILL</h2>
          <p class="text-xs font-bold text-slate-700">Form GST EWB-01 (Rule 138 of the CGST Rules, 2017)</p>
        </div>
        <div class="text-right">
          <div class="barcode-box w-36 h-8"></div>
          <span class="font-mono text-xs font-bold">${b.eway_no}</span>
        </div>
      </div>

      <!-- Main E-Way Key Numbers -->
      <div class="grid grid-cols-2 gap-4 py-3 border-b-2 border-slate-900 text-xs bg-slate-50 p-3 rounded mt-3">
        <div>
          <p class="font-bold">E-Way Bill No: <span class="font-mono text-sm font-black text-blue-900">${b.eway_no}</span></p>
          <p class="text-slate-600">Generated Date & Time: <span class="font-bold text-slate-900">${b.gen_date} 10:30 AM</span></p>
          <p class="text-slate-600">Generated By: <span class="font-mono font-bold">${escapeHtml(biz.gstin || '07AAAAA0000A1Z5')} - ${escapeHtml(biz.business_name)}</span></p>
        </div>
        <div class="text-right">
          <p class="font-bold text-emerald-700">Valid From: <span class="font-mono">${b.gen_date}</span></p>
          <p class="font-bold text-rose-700">Valid Until: <span class="font-mono text-sm">${b.valid_until} (11:59 PM)</span></p>
          <p class="text-slate-600">Approximated Distance: <span class="font-bold text-slate-900">${b.distance_km} KM</span></p>
        </div>
      </div>

      <!-- PART A: Consignment Details -->
      <div class="mt-4">
        <div class="bg-indigo-900 text-white font-extrabold text-xs px-3 py-1.5 uppercase flex justify-between">
          <span>PART - A (Consignment Information)</span>
          <span>Doc No: ${escapeHtml(b.invoice_no)}</span>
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
              <td class="p-2 font-bold bg-slate-50">5. Value of Goods (₹):</td>
              <td class="p-2 font-mono font-black text-sm">₹ ${Number(b.total_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">6. Goods Description:</td>
              <td class="p-2">${escapeHtml(b.item_description)}</td>
            </tr>
            <tr>
              <td class="p-2 font-bold bg-slate-50">7. Reason for Transportation:</td>
              <td class="p-2 font-bold">${escapeHtml(b.supply_type || 'Outward - Supply')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- PART B: Vehicle & Transporter Details -->
      <div class="mt-4">
        <div class="bg-emerald-800 text-white font-extrabold text-xs px-3 py-1.5 uppercase flex justify-between">
          <span>PART - B (Transportation & Vehicle Details)</span>
          <span>Mode: ${escapeHtml(b.transport_mode)}</span>
        </div>
        <table class="w-full text-left text-xs border border-slate-900 border-t-0">
          <thead class="bg-slate-100 font-bold border-b border-slate-300">
            <tr>
              <th class="p-2">Mode</th>
              <th class="p-2">Vehicle / Doc No</th>
              <th class="p-2">From Place</th>
              <th class="p-2">Entered Date</th>
              <th class="p-2">Transporter Name / ID</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="p-2 font-semibold">${escapeHtml(b.transport_mode)}</td>
              <td class="p-2 font-mono font-black text-sm text-indigo-900">${escapeHtml(b.vehicle_no)}</td>
              <td class="p-2">${escapeHtml(b.from_place)}</td>
              <td class="p-2 font-mono">${escapeHtml(b.gen_date)}</td>
              <td class="p-2">${escapeHtml(b.transporter_name)} <br><span class="font-mono text-[10px] text-slate-500">${escapeHtml(b.transporter_id || 'Self')}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- QR & Verification Notice -->
      <div class="mt-6 pt-4 border-t-2 border-slate-900 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-16 h-16 qr-box rounded"></div>
          <div class="text-[11px] text-slate-600">
            <p class="font-bold text-slate-800">Scan QR Code at Transit Checkpoint</p>
            <p>Validated by National E-Way System</p>
          </div>
        </div>
        <div class="text-right text-[11px] text-slate-500">
          <p>No physical signature required for electronic E-Way Bill</p>
          <p class="font-mono text-[10px]">${b.eway_no} / SYSTEM VERIFIED</p>
        </div>
      </div>

    </div>
  `;

  document.getElementById('printEwayModal').classList.remove('hidden');
}

// ================= DROPDOWNS & HELPERS =================
function populatePartyDropdowns() {
  const invSelect = document.getElementById('invPartySelect');
  if (invSelect) {
    invSelect.innerHTML = '<option value="">-- Choose Existing Party --</option>' +
      STATE.parties.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${p.phone || 'No phone'})</option>`).join('');
  }

  const ewaySelect = document.getElementById('ewayInvoiceLink');
  if (ewaySelect) {
    ewaySelect.innerHTML = '<option value="">-- Standalone Consignment (Without Saved Invoice) --</option>' +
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