/* =========================================================
   gstledgerpro - Core Application Engine
   Compliant with TrumpleDroid Backend API & Local Logic Rules
   ========================================================= */

// --- Application Configuration & State ---
const APP_CONFIG = {
  apiBaseUrl: "https://trumpledroid-api.cloudbeta28624.workers.dev",
  appName: "gstledgerpro",
  appId: "gstledgerpro", // Will be verified dynamically from app-meta.json
  storageKeyToken: "gstledgerpro_auth_token",
  storageKeyUser: "gstledgerpro_user_data"
};

const APP_STATE = {
  token: null,
  user: null, // role: 'owner' or 'staff'
  customers: [],
  items: [],
  invoices: [],
  ledgerEntries: [],
  ewayBills: [],
  staffList: [],
  activeTab: 'dashboard'
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', async () => {
  await loadAppMeta();
  initAuthUI();
  initNavigation();
  initModals();
  initForms();
  checkExistingSession();
});

// Dynamically read app_id from app-meta.json at runtime
async function loadAppMeta() {
  try {
    const res = await fetch('app-meta.json');
    if (res.ok) {
      const meta = await res.json();
      if (meta.app_name) {
        APP_CONFIG.appName = meta.app_name;
        APP_CONFIG.appId = meta.app_id || meta.app_name;
      }
    }
  } catch (err) {
    console.warn("Could not load app-meta.json dynamically, defaulting to gstledgerpro", err);
  }
}

// --- Notifications / Toast ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  const borderColors = {
    success: 'border-emerald-500 bg-slate-900/95 text-emerald-200',
    error: 'border-rose-500 bg-slate-900/95 text-rose-200',
    info: 'border-indigo-500 bg-slate-900/95 text-indigo-200'
  };

  toast.className = `pointer-events-auto p-3.5 rounded-xl border shadow-xl flex items-center justify-between gap-3 text-xs font-medium toast-slide-in ${borderColors[type] || borderColors.info}`;
  toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button class="text-slate-400 hover:text-white">&times;</button>
  `;

  toast.querySelector('button').onclick = () => toast.remove();
  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentNode) toast.remove();
  }, 4000);
}

// =========================================================
// API CLIENT - STRICT ADHERENCE TO TRUMPLEDROID BACKEND SPEC
// =========================================================
const ApiClient = {
  async register(email, password) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: APP_CONFIG.appId,
        email,
        password
      })
    });
    return res.json();
  },

  async login(email, password) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: APP_CONFIG.appId,
        email,
        password
      })
    });
    return res.json();
  },

  async logout() {
    if (!APP_STATE.token) return;
    try {
      await fetch(`${APP_CONFIG.apiBaseUrl}/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${APP_STATE.token}`
        }
      });
    } catch (e) {
      console.warn("Logout request failed:", e);
    }
  },

  async requestOtp(email) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: APP_CONFIG.appId,
        email
      })
    });
    return res.json();
  },

  async resetPassword(email, otp, newPassword) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: APP_CONFIG.appId,
        email,
        otp,
        new_password: newPassword
      })
    });
    return res.json();
  },

  // Staff endpoints
  async listStaff() {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/staff`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${APP_STATE.token}`
      }
    });
    return res.json();
  },

  async createStaff(name, email, password) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${APP_STATE.token}`
      },
      body: JSON.stringify({ name, email, password })
    });
    return res.json();
  },

  async deleteStaff(staffId) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/staff?id=${encodeURIComponent(staffId)}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${APP_STATE.token}`
      }
    });
    return res.json();
  },

  // Generic Data CRUD Endpoints
  async createData(collection, data) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/data`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${APP_STATE.token}`
      },
      body: JSON.stringify({
        collection,
        data
      })
    });
    return res.json();
  },

  async readData(collection) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/data?collection=${encodeURIComponent(collection)}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${APP_STATE.token}`
      }
    });
    return res.json();
  },

  async updateData(id, data) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/data`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${APP_STATE.token}`
      },
      body: JSON.stringify({ id, data })
    });
    return res.json();
  },

  async deleteData(id) {
    const res = await fetch(`${APP_CONFIG.apiBaseUrl}/data?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${APP_STATE.token}`
      }
    });
    return res.json();
  }
};

// =========================================================
// AUTHENTICATION & SESSION MANAGEMENT
// =========================================================
function checkExistingSession() {
  const token = localStorage.getItem(APP_CONFIG.storageKeyToken);
  const storedUser = localStorage.getItem(APP_CONFIG.storageKeyUser);
  if (token && storedUser) {
    try {
      APP_STATE.token = token;
      APP_STATE.user = JSON.parse(storedUser);
      onAuthenticated();
      return;
    } catch (e) {
      localStorage.removeItem(APP_CONFIG.storageKeyToken);
      localStorage.removeItem(APP_CONFIG.storageKeyUser);
    }
  }
  showAuthScreen();
}

function showAuthScreen() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app-container').classList.add('hidden');
}

function onAuthenticated() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-container').classList.remove('hidden');

  // Update User Email & Role Badge
  const userEmail = APP_STATE.user?.email || 'Logged In';
  document.getElementById('user-display-email').textContent = userEmail;
  const roleBadge = document.getElementById('role-badge');
  const isStaff = APP_STATE.user?.role === 'staff';
  
  if (isStaff) {
    roleBadge.textContent = 'Operator / Staff';
    roleBadge.className = 'ml-2 text-[10px] px-2 py-0.5 rounded-full font-mono uppercase bg-amber-900/60 text-amber-300 border border-amber-700';
    // Staff should not see staff creation tabs
    document.getElementById('nav-staff-btn').style.display = 'none';
    document.getElementById('mobile-nav-staff-btn').style.display = 'none';
  } else {
    roleBadge.textContent = 'Admin / Owner';
    roleBadge.className = 'ml-2 text-[10px] px-2 py-0.5 rounded-full font-mono uppercase bg-indigo-900/60 text-indigo-300 border border-indigo-700';
    document.getElementById('nav-staff-btn').style.display = '';
    document.getElementById('mobile-nav-staff-btn').style.display = '';
  }

  // Load all app collection datasets
  fetchAllData();
}

function initAuthUI() {
  const tabLogin = document.getElementById('tab-login-btn');
  const tabRegister = document.getElementById('tab-register-btn');
  const formLogin = document.getElementById('login-form');
  const formRegister = document.getElementById('register-form');

  tabLogin.onclick = () => {
    tabLogin.className = 'flex-1 pb-3 text-sm font-semibold text-indigo-400 border-b-2 border-indigo-500 transition-colors';
    tabRegister.className = 'flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200 transition-colors';
    formLogin.classList.remove('hidden');
    formRegister.classList.add('hidden');
  };

  tabRegister.onclick = () => {
    tabRegister.className = 'flex-1 pb-3 text-sm font-semibold text-emerald-400 border-b-2 border-emerald-500 transition-colors';
    tabLogin.className = 'flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200 transition-colors';
    formRegister.classList.remove('hidden');
    formLogin.classList.add('hidden');
  };

  // Login handler
  formLogin.onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const submitBtn = document.getElementById('login-btn-submit');

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Verifying...</span>';
      
      const res = await ApiClient.login(email, password);
      if (res.token) {
        APP_STATE.token = res.token;
        APP_STATE.user = res.user || { email, role: 'owner' };
        localStorage.setItem(APP_CONFIG.storageKeyToken, APP_STATE.token);
        localStorage.setItem(APP_CONFIG.storageKeyUser, JSON.stringify(APP_STATE.user));
        showToast('Login successful! Welcome back.', 'success');
        onAuthenticated();
      } else {
        showToast(res.error || res.message || 'Login failed. Please check credentials.', 'error');
      }
    } catch (err) {
      showToast('Network error during login. Try again.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>Log In to Dashboard</span>';
    }
  };

  // Register handler (Auto-login after register)
  formRegister.onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const submitBtn = document.getElementById('reg-btn-submit');

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Registering Account...</span>';

      const regRes = await ApiClient.register(email, password);
      if (regRes.success || regRes.user || regRes.message?.toLowerCase().includes('success') || !regRes.error) {
        showToast('Registration complete! Logging in...', 'info');
        // Register does NOT return token; perform login as per instructions
        const loginRes = await ApiClient.login(email, password);
        if (loginRes.token) {
          APP_STATE.token = loginRes.token;
          APP_STATE.user = loginRes.user || { email, role: 'owner' };
          localStorage.setItem(APP_CONFIG.storageKeyToken, APP_STATE.token);
          localStorage.setItem(APP_CONFIG.storageKeyUser, JSON.stringify(APP_STATE.user));
          showToast('Account setup finished successfully!', 'success');
          onAuthenticated();
        } else {
          showToast('Registered. Please sign in with your password.', 'info');
          tabLogin.click();
        }
      } else {
        showToast(regRes.error || 'Failed to register account.', 'error');
      }
    } catch (err) {
      showToast('Network error during registration.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>Create Organization Account</span>';
    }
  };

  // Forgot password OTP handling
  const forgotLink = document.getElementById('forgot-password-link');
  const forgotModal = document.getElementById('forgot-password-modal');
  const btnRequestOtp = document.getElementById('btn-request-otp');
  const btnResetPassword = document.getElementById('btn-reset-password');
  const btnCancelOtp = document.getElementById('btn-cancel-otp');
  const otpStep1 = document.getElementById('otp-step-1');
  const otpStep2 = document.getElementById('otp-step-2');

  forgotLink.onclick = () => {
    forgotModal.classList.toggle('hidden');
    document.getElementById('otp-email').value = document.getElementById('login-email').value;
  };

  btnCancelOtp.onclick = () => {
    forgotModal.classList.add('hidden');
    otpStep1.classList.remove('hidden');
    otpStep2.classList.add('hidden');
  };

  btnRequestOtp.onclick = async () => {
    const email = document.getElementById('otp-email').value.trim();
    if (!email) {
      showToast('Please enter your email to receive OTP.', 'error');
      return;
    }
    btnRequestOtp.disabled = true;
    btnRequestOtp.textContent = 'Sending...';
    try {
      const res = await ApiClient.requestOtp(email);
      if (res.success || !res.error) {
        showToast('OTP code sent to your registered Gmail address.', 'success');
        otpStep1.classList.add('hidden');
        otpStep2.classList.remove('hidden');
      } else {
        showToast(res.error || 'Failed to send OTP.', 'error');
      }
    } catch (e) {
      showToast('Network error sending OTP.', 'error');
    } finally {
      btnRequestOtp.disabled = false;
      btnRequestOtp.textContent = 'Send OTP';
    }
  };

  btnResetPassword.onclick = async () => {
    const email = document.getElementById('otp-email').value.trim();
    const otp = document.getElementById('otp-code').value.trim();
    const newPass = document.getElementById('otp-new-pass').value;

    if (!otp || !newPass) {
      showToast('Enter OTP code and new password.', 'error');
      return;
    }

    try {
      const res = await ApiClient.resetPassword(email, otp, newPass);
      if (res.success || !res.error) {
        showToast('Password reset successfully! Please login with new password.', 'success');
        forgotModal.classList.add('hidden');
        otpStep1.classList.remove('hidden');
        otpStep2.classList.add('hidden');
        document.getElementById('login-password').value = newPass;
      } else {
        showToast(res.error || 'Password reset failed.', 'error');
      }
    } catch (e) {
      showToast('Network error while resetting password.', 'error');
    }
  };

  // Logout
  document.getElementById('logout-btn').onclick = async () => {
    await ApiClient.logout();
    APP_STATE.token = null;
    APP_STATE.user = null;
    localStorage.removeItem(APP_CONFIG.storageKeyToken);
    localStorage.removeItem(APP_CONFIG.storageKeyUser);
    showToast('Signed out successfully.', 'info');
    showAuthScreen();
  };
}

// =========================================================
// NAVIGATION & TABS
// =========================================================
function initNavigation() {
  const navTabs = document.querySelectorAll('.nav-tab, .nav-tab-mobile');
  const sections = {
    dashboard: document.getElementById('section-dashboard'),
    invoices: document.getElementById('section-invoices'),
    eway: document.getElementById('section-eway'),
    ledger: document.getElementById('section-ledger'),
    customers: document.getElementById('section-customers'),
    items: document.getElementById('section-items'),
    staff: document.getElementById('section-staff')
  };

  window.switchTab = (targetTab) => {
    APP_STATE.activeTab = targetTab;
    Object.keys(sections).forEach(key => {
      if (sections[key]) {
        if (key === targetTab) {
          sections[key].classList.remove('hidden');
        } else {
          sections[key].classList.add('hidden');
        }
      }
    });

    // Update active visual states
    navTabs.forEach(btn => {
      const isMatch = btn.getAttribute('data-nav') === targetTab;
      if (btn.classList.contains('nav-tab')) {
        if (isMatch) {
          btn.className = 'nav-tab px-3 py-2 rounded-lg text-indigo-300 bg-slate-700/60 font-semibold';
        } else {
          btn.className = 'nav-tab px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/40 transition';
        }
      } else if (btn.classList.contains('nav-tab-mobile')) {
        if (isMatch) {
          btn.className = 'nav-tab-mobile w-full text-left px-3 py-2.5 rounded-lg text-sm text-indigo-300 bg-slate-700/60 font-semibold';
        } else {
          btn.className = 'nav-tab-mobile w-full text-left px-3 py-2.5 rounded-lg text-sm text-slate-300 font-medium';
        }
      }
    });

    // Close mobile dropdown if open
    document.getElementById('mobile-nav-panel').classList.add('hidden');
  };

  navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-nav');
      window.switchTab(target);
    });
  });

  const mobileToggle = document.getElementById('mobile-menu-toggle');
  mobileToggle.onclick = () => {
    document.getElementById('mobile-nav-panel').classList.toggle('hidden');
  };
}

// =========================================================
// DATA FETCHING & SYNCHRONIZATION
// =========================================================
async function fetchAllData() {
  try {
    const [cRes, iRes, invRes, lRes, eRes] = await Promise.all([
      ApiClient.readData('customers'),
      ApiClient.readData('items'),
      ApiClient.readData('invoices'),
      ApiClient.readData('ledger_entries'),
      ApiClient.readData('eway_bills')
    ]);

    APP_STATE.customers = cRes.records ? cRes.records.map(r => ({ id: r.id, ...r.data })) : [];
    APP_STATE.items = iRes.records ? iRes.records.map(r => ({ id: r.id, ...r.data })) : [];
    APP_STATE.invoices = invRes.records ? invRes.records.map(r => ({ id: r.id, ...r.data })) : [];
    APP_STATE.ledgerEntries = lRes.records ? lRes.records.map(r => ({ id: r.id, ...r.data })) : [];
    APP_STATE.ewayBills = eRes.records ? eRes.records.map(r => ({ id: r.id, ...r.data })) : [];

    // If owner, fetch staff accounts
    if (APP_STATE.user?.role !== 'staff') {
      try {
        const staffRes = await ApiClient.listStaff();
        APP_STATE.staffList = staffRes.staff || staffRes.users || [];
      } catch (e) {
        console.warn("Could not list staff:", e);
      }
    }

    renderAllViews();
  } catch (err) {
    showToast('Failed to load company records from server.', 'error');
  }
}

function renderAllViews() {
  renderDashboard();
  renderInvoices();
  renderEwayBills();
  renderLedger();
  renderParties();
  renderItems();
  renderStaff();
  populateDropdowns();
}

// =========================================================
// LOCAL DETERMINISTIC BUSINESS LOGIC & CALCULATIONS
// All formulas run offline in the browser per guidelines
// =========================================================
const Calculations = {
  // Compute item line total after discount
  computeLineTotal(qty, rate, discPercent = 0) {
    const q = Number(qty) || 0;
    const r = Number(rate) || 0;
    const d = Number(discPercent) || 0;
    const gross = q * r;
    const discount = (gross * d) / 100;
    return Math.max(0, gross - discount);
  },

  // Calculate invoice tax breakdown
  computeInvoiceTaxes(items, isInterstate = false) {
    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    items.forEach(item => {
      const lineTaxable = this.computeLineTotal(item.qty, item.rate, item.discount);
      const taxRate = Number(item.gst_rate) || 0;
      taxableTotal += lineTaxable;

      if (isInterstate) {
        igstTotal += (lineTaxable * taxRate) / 100;
      } else {
        const halfRate = taxRate / 2;
        cgstTotal += (lineTaxable * halfRate) / 100;
        sgstTotal += (lineTaxable * halfRate) / 100;
      }
    });

    const totalTax = isInterstate ? igstTotal : (cgstTotal + sgstTotal);
    const grandTotal = Math.round((taxableTotal + totalTax) * 100) / 100;

    return {
      taxableTotal: Math.round(taxableTotal * 100) / 100,
      cgstTotal: Math.round(cgstTotal * 100) / 100,
      sgstTotal: Math.round(sgstTotal * 100) / 100,
      igstTotal: Math.round(igstTotal * 100) / 100,
      grandTotal
    };
  },

  // Compute receivables and payables across invoices and ledger
  computeReceivablesAndPayables() {
    let totalSales = 0;
    let totalGST = 0;
    let totalReceived = 0;
    let totalPaid = 0;

    // From Invoices
    APP_STATE.invoices.forEach(inv => {
      const total = Number(inv.total_amount) || 0;
      const cgst = Number(inv.cgst_amount) || 0;
      const sgst = Number(inv.sgst_amount) || 0;
      const igst = Number(inv.igst_amount) || 0;

      totalSales += total;
      totalGST += (cgst + sgst + igst);
    });

    // From Ledger Entries
    APP_STATE.ledgerEntries.forEach(entry => {
      const amt = Number(entry.amount) || 0;
      if (entry.entry_type === 'Payment Received' || entry.entry_type === 'Cash Sale') {
        totalReceived += amt;
      } else if (entry.entry_type === 'Payment Made' || entry.entry_type === 'Expense') {
        totalPaid += amt;
      }
    });

    const netReceivables = Math.max(0, totalSales - totalReceived);
    return {
      totalSales: Math.round(totalSales * 100) / 100,
      totalGST: Math.round(totalGST * 100) / 100,
      netReceivables: Math.round(netReceivables * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100
    };
  }
};

// =========================================================
// SECTION: DASHBOARD
// =========================================================
function renderDashboard() {
  const financial = Calculations.computeReceivablesAndPayables();

  document.getElementById('dash-total-sales').textContent = `₹${financial.totalSales.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dash-total-gst').textContent = `₹${financial.totalGST.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dash-receivables').textContent = `₹${financial.netReceivables.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dash-payables').textContent = `₹${financial.totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  document.getElementById('dash-invoice-count').textContent = APP_STATE.invoices.length;

  // GSTR-1 Preview Calculations
  let intraTaxable = 0, intraTax = 0, intraTotal = 0;
  let interTaxable = 0, interTax = 0, interTotal = 0;

  APP_STATE.invoices.forEach(inv => {
    const isInter = Boolean(inv.is_interstate);
    const taxable = Number(inv.taxable_amount) || 0;
    const cgst = Number(inv.cgst_amount) || 0;
    const sgst = Number(inv.sgst_amount) || 0;
    const igst = Number(inv.igst_amount) || 0;
    const total = Number(inv.total_amount) || 0;

    if (isInter) {
      interTaxable += taxable;
      interTax += igst;
      interTotal += total;
    } else {
      intraTaxable += taxable;
      intraTax += (cgst + sgst);
      intraTotal += total;
    }
  });

  document.getElementById('dash-intra-taxable').textContent = `₹${intraTaxable.toFixed(2)}`;
  document.getElementById('dash-intra-tax').textContent = `₹${intraTax.toFixed(2)}`;
  document.getElementById('dash-intra-total').textContent = `₹${intraTotal.toFixed(2)}`;

  document.getElementById('dash-inter-taxable').textContent = `₹${interTaxable.toFixed(2)}`;
  document.getElementById('dash-inter-tax').textContent = `₹${interTax.toFixed(2)}`;
  document.getElementById('dash-inter-total').textContent = `₹${interTotal.toFixed(2)}`;

  document.getElementById('dash-total-taxable').textContent = `₹${(intraTaxable + interTaxable).toFixed(2)}`;
  document.getElementById('dash-grand-tax').textContent = `₹${(intraTax + interTax).toFixed(2)}`;
  document.getElementById('dash-grand-total').textContent = `₹${(intraTotal + interTotal).toFixed(2)}`;

  // Recent Invoices List
  const recentInvContainer = document.getElementById('dash-recent-invoices');
  const recentInvs = [...APP_STATE.invoices].slice(-4).reverse();
  if (recentInvs.length === 0) {
    recentInvContainer.innerHTML = '<div class="text-slate-400 py-3 text-center">No invoices yet.</div>';
  } else {
    recentInvContainer.innerHTML = recentInvs.map(inv => `
      <div class="flex items-center justify-between p-2 rounded-lg bg-slate-700/30 border border-slate-700/50">
        <div>
          <span class="font-bold text-white font-mono">${escapeHtml(inv.invoice_no)}</span>
          <span class="text-slate-400 text-[11px] ml-2">${escapeHtml(inv.party_name)}</span>
        </div>
        <div class="text-right">
          <span class="font-mono font-semibold text-emerald-400">₹${Number(inv.total_amount).toFixed(2)}</span>
          <div class="text-[10px] text-slate-400">${escapeHtml(inv.invoice_date || '')}</div>
        </div>
      </div>
    `).join('');
  }

  // Recent Ledger List
  const recentLedgerContainer = document.getElementById('dash-recent-ledger');
  const recentLedgers = [...APP_STATE.ledgerEntries].slice(-4).reverse();
  if (recentLedgers.length === 0) {
    recentLedgerContainer.innerHTML = '<div class="text-slate-400 py-3 text-center">No ledger entries yet.</div>';
  } else {
    recentLedgerContainer.innerHTML = recentLedgers.map(l => {
      const isCredit = l.entry_type === 'Payment Received' || l.entry_type === 'Cash Sale';
      return `
        <div class="flex items-center justify-between p-2 rounded-lg bg-slate-700/30 border border-slate-700/50">
          <div>
            <span class="font-medium text-slate-200">${escapeHtml(l.party_name)}</span>
            <div class="text-[10px] text-slate-400">${escapeHtml(l.entry_type)} • ${escapeHtml(l.payment_mode || 'Bank')}</div>
          </div>
          <div class="text-right">
            <span class="font-mono font-bold ${isCredit ? 'text-emerald-400' : 'text-rose-400'}">
              ${isCredit ? '+' : '-'}₹${Number(l.amount).toFixed(2)}
            </span>
            <div class="text-[10px] text-slate-400">${escapeHtml(l.entry_date || '')}</div>
          </div>
        </div>
      `;
    }).join('');
  }
}

// Export GSTR-1 as CSV
document.getElementById('export-gstr1-csv').onclick = () => {
  let csv = "Invoice No,Date,Party Name,Party GSTIN,Supply Type,Taxable Amount,CGST,SGST,IGST,Total Amount\n";
  APP_STATE.invoices.forEach(i => {
    const supplyType = i.is_interstate ? "Inter-State (IGST)" : "Intra-State (CGST+SGST)";
    csv += `"${i.invoice_no}","${i.invoice_date}","${i.party_name}","${i.party_gstin || ''}","${supplyType}",${i.taxable_amount},${i.cgst_amount},${i.sgst_amount},${i.igst_amount},${i.total_amount}\n`;
  });
  downloadBlob(csv, "GSTR-1_Summary.csv", "text/csv;charset=utf-8;");
};

// =========================================================
// SECTION: INVOICES & BILLING
// =========================================================
function renderInvoices() {
  const tbody = document.getElementById('invoices-table-body');
  const search = document.getElementById('invoice-search-input').value.toLowerCase();
  const statusFilter = document.getElementById('invoice-status-filter').value;

  const filtered = APP_STATE.invoices.filter(inv => {
    const matchSearch = (inv.invoice_no || '').toLowerCase().includes(search) ||
                        (inv.party_name || '').toLowerCase().includes(search) ||
                        (inv.party_gstin || '').toLowerCase().includes(search);
    const matchStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchSearch && matchStatus;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="p-6 text-center text-slate-400">No invoices found matching criteria.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(inv => {
    const taxDisplay = inv.is_interstate ?
      `IGST: ₹${Number(inv.igst_amount).toFixed(2)}` :
      `C+S: ₹${(Number(inv.cgst_amount) + Number(inv.sgst_amount)).toFixed(2)}`;

    const statusBadge = inv.status === 'Paid' ?
      '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-900/60 text-emerald-300 border border-emerald-700">PAID</span>' :
      '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-900/60 text-amber-300 border border-amber-700">DUE</span>';

    return `
      <tr class="hover:bg-slate-700/20 transition">
        <td class="p-3 font-mono font-medium text-white">${escapeHtml(inv.invoice_no)}<div class="text-[10px] text-slate-400">${escapeHtml(inv.invoice_date)}</div></td>
        <td class="p-3">
          <div class="font-medium text-slate-200">${escapeHtml(inv.party_name)}</div>
          <div class="text-[10px] font-mono text-slate-400">${escapeHtml(inv.party_gstin || 'B2C / Unregistered')}</div>
        </td>
        <td class="p-3 text-slate-400">${inv.is_interstate ? '<span class="text-indigo-400 font-medium">Inter-State (IGST)</span>' : 'Intra-State'}</td>
        <td class="p-3 text-right font-mono">₹${Number(inv.taxable_amount).toFixed(2)}</td>
        <td class="p-3 text-right font-mono text-slate-300">${taxDisplay}</td>
        <td class="p-3 text-right font-mono font-bold text-emerald-400">₹${Number(inv.total_amount).toFixed(2)}</td>
        <td class="p-3 text-center">${statusBadge}</td>
        <td class="p-3 text-right space-x-1">
          <button onclick="window.viewInvoice('${inv.id}')" title="Print/View" class="p-1 hover:text-indigo-400 text-slate-300 rounded">
            <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
          </button>
          <button onclick="window.editInvoice('${inv.id}')" title="Edit" class="p-1 hover:text-amber-400 text-slate-300 rounded">
            <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
          </button>
          <button onclick="window.deleteInvoice('${inv.id}')" title="Delete" class="p-1 hover:text-rose-400 text-slate-400 rounded">
            <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

document.getElementById('invoice-search-input').oninput = renderInvoices;
document.getElementById('invoice-status-filter').onchange = renderInvoices;

// Export Invoices CSV
document.getElementById('btn-export-invoices-csv').onclick = () => {
  let csv = "Invoice Number,Date,Party,GSTIN,Supply Type,Taxable Value,Total Amount,Status\n";
  APP_STATE.invoices.forEach(inv => {
    csv += `"${inv.invoice_no}","${inv.invoice_date}","${inv.party_name}","${inv.party_gstin || ''}","${inv.is_interstate ? 'Inter-State' : 'Intra-State'}",${inv.taxable_amount},${inv.total_amount},"${inv.status}"\n`;
  });
  downloadBlob(csv, "Tax_Invoices_Export.csv", "text/csv;charset=utf-8;");
};

// =========================================================
// INVOICE BUILDER LOGIC (LINE ITEMS & DYNAMIC CALCULATION)
// =========================================================
let currentInvoiceLineItems = [];

window.openCreateInvoiceModal = () => {
  document.getElementById('modal-invoice-title').textContent = 'New GST Tax Invoice';
  document.getElementById('inv-edit-id').value = '';
  document.getElementById('form-invoice').reset();
  
  // Set default invoice number & current date
  const nextNumber = `INV-${new Date().getFullYear()}-${String(APP_STATE.invoices.length + 1).padStart(4, '0')}`;
  document.getElementById('inv-number').value = nextNumber;
  document.getElementById('inv-date').value = new Date().toISOString().split('T')[0];

  currentInvoiceLineItems = [
    { name: '', hsn: '', qty: 1, rate: 0, discount: 0, gst_rate: 18 }
  ];
  renderInvoiceLineItemsTable();
  recalculateInvoice();

  document.getElementById('modal-invoice').classList.remove('hidden');
};

document.getElementById('btn-open-new-invoice').onclick = window.openCreateInvoiceModal;

window.editInvoice = (id) => {
  const inv = APP_STATE.invoices.find(i => i.id === id);
  if (!inv) return;

  document.getElementById('modal-invoice-title').textContent = `Edit Invoice ${inv.invoice_no}`;
  document.getElementById('inv-edit-id').value = inv.id;
  document.getElementById('inv-number').value = inv.invoice_no;
  document.getElementById('inv-date').value = inv.invoice_date;
  document.getElementById('inv-party-gstin').value = inv.party_gstin || '';
  document.getElementById('inv-party-address').value = inv.party_address || '';
  document.getElementById('inv-is-interstate').checked = Boolean(inv.is_interstate);
  document.getElementById('inv-payment-status').value = inv.status || 'Unpaid';
  document.getElementById('inv-notes').value = inv.notes || '';

  // Party select
  document.getElementById('inv-party-select').value = inv.party_name;

  try {
    currentInvoiceLineItems = JSON.parse(inv.items_data || '[]');
  } catch (e) {
    currentInvoiceLineItems = [];
  }
  if (!currentInvoiceLineItems.length) {
    currentInvoiceLineItems = [{ name: 'Standard Goods', hsn: '9983', qty: 1, rate: Number(inv.taxable_amount) || 0, discount: 0, gst_rate: 18 }];
  }

  renderInvoiceLineItemsTable();
  recalculateInvoice();
  document.getElementById('modal-invoice').classList.remove('hidden');
};

function renderInvoiceLineItemsTable() {
  const tbody = document.getElementById('invoice-items-tbody');
  tbody.innerHTML = currentInvoiceLineItems.map((item, index) => {
    const lineTotal = Calculations.computeLineTotal(item.qty, item.rate, item.discount);
    return `
      <tr>
        <td class="p-2">
          <input type="text" value="${escapeHtml(item.name)}" placeholder="Item / Service Name" onchange="window.updateLineItem(${index}, 'name', this.value)" class="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 text-xs">
        </td>
        <td class="p-2">
          <input type="text" value="${escapeHtml(item.hsn || '')}" placeholder="HSN/SAC" onchange="window.updateLineItem(${index}, 'hsn', this.value)" class="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 font-mono text-xs">
        </td>
        <td class="p-2">
          <input type="number" min="1" value="${item.qty}" onchange="window.updateLineItem(${index}, 'qty', this.value)" class="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 text-xs">
        </td>
        <td class="p-2">
          <input type="number" step="0.01" min="0" value="${item.rate}" onchange="window.updateLineItem(${index}, 'rate', this.value)" class="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 text-xs font-mono">
        </td>
        <td class="p-2">
          <input type="number" step="0.5" min="0" max="100" value="${item.discount || 0}" onchange="window.updateLineItem(${index}, 'discount', this.value)" class="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 text-xs">
        </td>
        <td class="p-2">
          <select onchange="window.updateLineItem(${index}, 'gst_rate', this.value)" class="w-full px-1.5 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 text-xs">
            <option value="0" ${item.gst_rate == 0 ? 'selected' : ''}>0%</option>
            <option value="5" ${item.gst_rate == 5 ? 'selected' : ''}>5%</option>
            <option value="12" ${item.gst_rate == 12 ? 'selected' : ''}>12%</option>
            <option value="18" ${item.gst_rate == 18 ? 'selected' : ''}>18%</option>
            <option value="28" ${item.gst_rate == 28 ? 'selected' : ''}>28%</option>
          </select>
        </td>
        <td class="p-2 text-right font-mono font-semibold text-slate-200">
          ₹${lineTotal.toFixed(2)}
        </td>
        <td class="p-2 text-center">
          ${currentInvoiceLineItems.length > 1 ? `
            <button type="button" onclick="window.removeLineItem(${index})" class="text-rose-400 hover:text-rose-300 font-bold">&times;</button>
          ` : ''}
        </td>
      </tr>
    `;
  }).join('');
}

window.updateLineItem = (index, key, val) => {
  if (!currentInvoiceLineItems[index]) return;
  if (key === 'qty' || key === 'rate' || key === 'discount' || key === 'gst_rate') {
    currentInvoiceLineItems[index][key] = Number(val) || 0;
  } else {
    currentInvoiceLineItems[index][key] = val;
  }
  recalculateInvoice();
};

window.removeLineItem = (index) => {
  currentInvoiceLineItems.splice(index, 1);
  renderInvoiceLineItemsTable();
  recalculateInvoice();
};

document.getElementById('btn-add-line-item').onclick = () => {
  currentInvoiceLineItems.push({ name: '', hsn: '', qty: 1, rate: 0, discount: 0, gst_rate: 18 });
  renderInvoiceLineItemsTable();
  recalculateInvoice();
};

document.getElementById('inv-is-interstate').onchange = () => {
  recalculateInvoice();
};

function recalculateInvoice() {
  const isInterstate = document.getElementById('inv-is-interstate').checked;
  const result = Calculations.computeInvoiceTaxes(currentInvoiceLineItems, isInterstate);

  document.getElementById('calc-taxable').textContent = `₹${result.taxableTotal.toFixed(2)}`;
  document.getElementById('calc-grand-total').textContent = `₹${result.grandTotal.toFixed(2)}`;

  const rowCgst = document.getElementById('row-cgst');
  const rowSgst = document.getElementById('row-sgst');
  const rowIgst = document.getElementById('row-igst');

  if (isInterstate) {
    rowCgst.classList.add('hidden');
    rowSgst.classList.add('hidden');
    rowIgst.classList.remove('hidden');
    document.getElementById('calc-igst').textContent = `₹${result.igstTotal.toFixed(2)}`;
  } else {
    rowCgst.classList.remove('hidden');
    rowSgst.classList.remove('hidden');
    rowIgst.classList.add('hidden');
    document.getElementById('calc-cgst').textContent = `₹${result.cgstTotal.toFixed(2)}`;
    document.getElementById('calc-sgst').textContent = `₹${result.sgstTotal.toFixed(2)}`;
  }

  return result;
}

// Invoice save handler
document.getElementById('form-invoice').onsubmit = async (e) => {
  e.preventDefault();
  const editId = document.getElementById('inv-edit-id').value;
  const isInterstate = document.getElementById('inv-is-interstate').checked;
  const calc = recalculateInvoice();

  const partySelect = document.getElementById('inv-party-select');
  const partyName = partySelect.value || document.getElementById('inv-party-gstin').value;

  if (!partyName) {
    showToast('Please select or specify a party name.', 'error');
    return;
  }

  const invoiceRecord = {
    invoice_no: document.getElementById('inv-number').value.trim(),
    invoice_date: document.getElementById('inv-date').value,
    party_name: partyName,
    party_gstin: document.getElementById('inv-party-gstin').value.trim().toUpperCase(),
    party_address: document.getElementById('inv-party-address').value.trim(),
    is_interstate: isInterstate,
    taxable_amount: calc.taxableTotal,
    cgst_amount: calc.cgstTotal,
    sgst_amount: calc.sgstTotal,
    igst_amount: calc.igstTotal,
    total_amount: calc.grandTotal,
    status: document.getElementById('inv-payment-status').value,
    items_data: JSON.stringify(currentInvoiceLineItems)
  };

  const saveBtn = document.getElementById('btn-save-invoice');
  try {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    if (editId) {
      const res = await ApiClient.updateData(editId, invoiceRecord);
      if (res.success || res.id) {
        showToast('Invoice updated successfully.', 'success');
        const idx = APP_STATE.invoices.findIndex(i => i.id === editId);
        if (idx !== -1) APP_STATE.invoices[idx] = { id: editId, ...invoiceRecord };
      }
    } else {
      const res = await ApiClient.createData('invoices', invoiceRecord);
      if (res.success && res.record) {
        showToast('Tax invoice generated successfully!', 'success');
        APP_STATE.invoices.push({ id: res.record.id, ...res.record.data });
      }
    }

    document.getElementById('modal-invoice').classList.add('hidden');
    renderInvoices();
    renderDashboard();
  } catch (err) {
    showToast('Failed to save invoice to server.', 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Invoice';
  }
};

window.deleteInvoice = async (id) => {
  if (!confirm('Are you sure you want to delete this invoice?')) return;
  try {
    const res = await ApiClient.deleteData(id);
    if (res.success || res.id) {
      APP_STATE.invoices = APP_STATE.invoices.filter(i => i.id !== id);
      showToast('Invoice removed.', 'info');
      renderInvoices();
      renderDashboard();
    }
  } catch (e) {
    showToast('Failed to delete invoice.', 'error');
  }
};

// =========================================================
// PRINTABLE TAX INVOICE GENERATOR
// =========================================================
window.viewInvoice = (id) => {
  const inv = APP_STATE.invoices.find(i => i.id === id);
  if (!inv) return;

  let items = [];
  try {
    items = JSON.parse(inv.items_data || '[]');
  } catch (e) {
    items = [{ name: 'Standard Supply', qty: 1, rate: inv.taxable_amount, gst_rate: 18 }];
  }

  const container = document.getElementById('printable-invoice-content');
  const isInter = Boolean(inv.is_interstate);

  container.innerHTML = `
    <div class="border border-slate-300 p-6 rounded-lg text-slate-800">
      <!-- Invoice Header -->
      <div class="flex justify-between items-start border-b border-slate-300 pb-4 mb-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-slate-900">${escapeHtml(APP_CONFIG.appName.toUpperCase())}</h1>
          <p class="text-xs text-slate-600">Company Accounting & GST Invoicing Portal</p>
          <p class="text-xs text-slate-600 mt-1">Authorized Tax Invoice</p>
        </div>
        <div class="text-right">
          <div class="text-lg font-bold text-indigo-700">TAX INVOICE</div>
          <div class="font-mono text-xs font-semibold">No: ${escapeHtml(inv.invoice_no)}</div>
          <div class="text-xs text-slate-600">Date: ${escapeHtml(inv.invoice_date)}</div>
        </div>
      </div>

      <!-- Parties details -->
      <div class="grid grid-cols-2 gap-4 pb-4 border-b border-slate-300 text-xs">
        <div>
          <div class="font-bold text-slate-700 uppercase">Billed To (Customer):</div>
          <div class="text-sm font-bold text-slate-900 mt-0.5">${escapeHtml(inv.party_name)}</div>
          <div class="text-slate-600 mt-0.5">${escapeHtml(inv.party_address || 'Address on record')}</div>
          <div class="font-mono text-slate-800 mt-1">GSTIN: <span class="font-semibold">${escapeHtml(inv.party_gstin || 'Unregistered / Consumer')}</span></div>
        </div>
        <div class="text-right">
          <div class="font-bold text-slate-700 uppercase">Supply Details:</div>
          <div class="text-slate-600 mt-0.5">Place of Supply: <span class="font-semibold text-slate-800">${isInter ? 'Inter-State (IGST)' : 'Intra-State'}</span></div>
          <div class="text-slate-600 mt-0.5">Payment Terms: <span class="font-semibold">${escapeHtml(inv.status)}</span></div>
        </div>
      </div>

      <!-- Table of items -->
      <table class="w-full text-left text-xs my-4 border-collapse">
        <thead>
          <tr class="border-b-2 border-slate-800 font-bold text-slate-700 uppercase">
            <th class="py-2">#</th>
            <th class="py-2">Description of Goods / Services</th>
            <th class="py-2">HSN/SAC</th>
            <th class="py-2 text-right">Qty</th>
            <th class="py-2 text-right">Rate</th>
            <th class="py-2 text-right">GST %</th>
            <th class="py-2 text-right">Amount (₹)</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200">
          ${items.map((it, idx) => `
            <tr>
              <td class="py-2 text-slate-500">${idx + 1}</td>
              <td class="py-2 font-medium">${escapeHtml(it.name)}</td>
              <td class="py-2 font-mono text-slate-600">${escapeHtml(it.hsn || '-')}</td>
              <td class="py-2 text-right">${it.qty}</td>
              <td class="py-2 text-right font-mono">₹${Number(it.rate).toFixed(2)}</td>
              <td class="py-2 text-right font-mono">${it.gst_rate}%</td>
              <td class="py-2 text-right font-mono font-semibold">₹${Calculations.computeLineTotal(it.qty, it.rate, it.discount).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <!-- Calculation Breakdown -->
      <div class="flex justify-end border-t border-slate-300 pt-3">
        <div class="w-64 space-y-1.5 text-xs text-right font-mono">
          <div class="flex justify-between text-slate-600">
            <span>Taxable Amount:</span>
            <span>₹${Number(inv.taxable_amount).toFixed(2)}</span>
          </div>
          ${isInter ? `
            <div class="flex justify-between text-slate-600">
              <span>Integrated GST (IGST):</span>
              <span>₹${Number(inv.igst_amount).toFixed(2)}</span>
            </div>
          ` : `
            <div class="flex justify-between text-slate-600">
              <span>Central GST (CGST):</span>
              <span>₹${Number(inv.cgst_amount).toFixed(2)}</span>
            </div>
            <div class="flex justify-between text-slate-600">
              <span>State GST (SGST):</span>
              <span>₹${Number(inv.sgst_amount).toFixed(2)}</span>
            </div>
          `}
          <div class="border-t border-slate-400 pt-1.5 flex justify-between font-bold text-sm text-slate-900">
            <span>Invoice Total:</span>
            <span class="text-indigo-800">₹${Number(inv.total_amount).toFixed(2)}</span>
          </div>
        </div>
      </div>

      <!-- Footer Note & Sign off -->
      <div class="mt-8 pt-4 border-t border-slate-300 grid grid-cols-2 items-end text-[11px] text-slate-500">
        <div>
          <p class="font-semibold text-slate-700">Declaration:</p>
          <p>We declare that this invoice shows the actual price of the goods or services described and that all particulars are true and correct.</p>
        </div>
        <div class="text-right">
          <div class="font-bold text-slate-800">For ${escapeHtml(APP_CONFIG.appName.toUpperCase())}</div>
          <div class="h-12"></div>
          <div class="text-[10px] text-slate-600">Authorized Signatory</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('modal-invoice-view').classList.remove('hidden');
};

// =========================================================
// SECTION: E-WAY BILLS
// =========================================================
function renderEwayBills() {
  const tbody = document.getElementById('eway-table-body');
  if (APP_STATE.ewayBills.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="p-6 text-center text-slate-400">No E-Way bills drafted.</td></tr>';
    return;
  }

  tbody.innerHTML = APP_STATE.ewayBills.map(ewb => `
    <tr class="hover:bg-slate-700/20 transition">
      <td class="p-3 font-mono font-semibold text-sky-400">${escapeHtml(ewb.ewb_number || 'AUTO-DRAFT')}</td>
      <td class="p-3 font-mono text-white">${escapeHtml(ewb.invoice_no)}<div class="text-[10px] text-slate-400">${escapeHtml(ewb.doc_date || '')}</div></td>
      <td class="p-3 font-medium text-slate-200">${escapeHtml(ewb.party_name)}</td>
      <td class="p-3 font-mono text-slate-200 uppercase">${escapeHtml(ewb.vehicle_no)}</td>
      <td class="p-3 font-mono text-slate-400 uppercase">${escapeHtml(ewb.transporter_id || 'Self-Transport')}</td>
      <td class="p-3 text-right font-mono">${ewb.distance_km} KM</td>
      <td class="p-3 text-center">
        <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-900/60 text-sky-300 border border-sky-700">ACTIVE</span>
      </td>
      <td class="p-3 text-right space-x-1">
        <button onclick="window.downloadSingleEwayJson('${ewb.id}')" title="Download NIC JSON" class="p-1 hover:text-sky-400 text-slate-300 rounded">
          <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
        </button>
        <button onclick="window.deleteEway('${ewb.id}')" title="Delete" class="p-1 hover:text-rose-400 text-slate-400 rounded">
          <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      </td>
    </tr>
  `).join('');
}

window.openNewEwayModal = () => {
  document.getElementById('modal-eway-title').textContent = 'Generate E-Way Consignment';
  document.getElementById('eway-edit-id').value = '';
  document.getElementById('form-eway').reset();

  // Generate draft ewb number
  document.getElementById('ewb-number').value = `24${Math.floor(1000000000 + Math.random() * 9000000000)}`;
  document.getElementById('ewb-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('modal-eway').classList.remove('hidden');
};

document.getElementById('btn-open-new-eway').onclick = window.openNewEwayModal;

document.getElementById('form-eway').onsubmit = async (e) => {
  e.preventDefault();
  const ewayData = {
    ewb_number: document.getElementById('ewb-number').value.trim(),
    invoice_no: document.getElementById('ewb-invoice-no').value.trim(),
    doc_date: document.getElementById('ewb-date').value,
    party_name: document.getElementById('ewb-party-name').value.trim(),
    vehicle_no: document.getElementById('ewb-vehicle-no').value.trim().toUpperCase(),
    transporter_id: document.getElementById('ewb-transporter-id').value.trim().toUpperCase(),
    distance_km: Number(document.getElementById('ewb-distance').value) || 50,
    supply_type: document.getElementById('ewb-supply-type').value,
    status: 'ACTIVE'
  };

  try {
    const res = await ApiClient.createData('eway_bills', ewayData);
    if (res.success && res.record) {
      APP_STATE.ewayBills.push({ id: res.record.id, ...res.record.data });
      showToast('E-Way bill consignment created!', 'success');
      document.getElementById('modal-eway').classList.add('hidden');
      renderEwayBills();
    }
  } catch (err) {
    showToast('Failed to create E-Way bill.', 'error');
  }
};

window.deleteEway = async (id) => {
  if (!confirm('Remove this E-Way bill record?')) return;
  try {
    await ApiClient.deleteData(id);
    APP_STATE.ewayBills = APP_STATE.ewayBills.filter(e => e.id !== id);
    showToast('E-Way bill removed.', 'info');
    renderEwayBills();
  } catch (e) {
    showToast('Failed to delete E-Way bill.', 'error');
  }
};

// Portal-ready E-Way Bill JSON Export
document.getElementById('btn-export-eway-json').onclick = () => {
  const exportPayload = {
    version: "1.0.0",
    billLists: APP_STATE.ewayBills.map(e => ({
      userGstin: "27AADCS1234F1Z5",
      supplyType: "O",
      subSupplyType: "1",
      docType: "INV",
      docNo: e.invoice_no,
      docDate: e.doc_date,
      toGstin: "URP",
      toTrdName: e.party_name,
      transDistance: String(e.distance_km),
      transporterId: e.transporter_id || "",
      transDocNo: "",
      vehNo: e.vehicle_no,
      vehType: "R"
    }))
  };
  downloadBlob(JSON.stringify(exportPayload, null, 2), "EWayBills_PortalUpload.json", "application/json");
};

window.downloadSingleEwayJson = (id) => {
  const e = APP_STATE.ewayBills.find(b => b.id === id);
  if (!e) return;
  const payload = {
    ewbNo: e.ewb_number,
    docNo: e.invoice_no,
    docDate: e.doc_date,
    recipient: e.party_name,
    vehNo: e.vehicle_no,
    dist: e.distance_km
  };
  downloadBlob(JSON.stringify(payload, null, 2), `EWB_${e.ewb_number}.json`, "application/json");
};

// =========================================================
// SECTION: COMPANY LEDGER & HISAB BOOK
// =========================================================
function renderLedger() {
  const tbody = document.getElementById('ledger-table-body');
  const partyFilter = document.getElementById('ledger-party-filter').value;
  const typeFilter = document.getElementById('ledger-type-filter').value;
  const modeFilter = document.getElementById('ledger-mode-filter').value;

  const filtered = APP_STATE.ledgerEntries.filter(entry => {
    const matchParty = partyFilter === 'all' || entry.party_name === partyFilter;
    const matchType = typeFilter === 'all' || entry.entry_type === typeFilter;
    const matchMode = modeFilter === 'all' || entry.payment_mode === modeFilter;
    return matchParty && matchType && matchMode;
  });

  // If specific party selected, calculate running party statement
  const banner = document.getElementById('party-statement-banner');
  if (partyFilter !== 'all') {
    banner.classList.remove('hidden');
    document.getElementById('statement-party-name').textContent = partyFilter;

    let crTotal = 0;
    let drTotal = 0;
    filtered.forEach(entry => {
      const amt = Number(entry.amount) || 0;
      if (entry.entry_type === 'Payment Received' || entry.entry_type === 'Cash Sale') {
        crTotal += amt;
      } else {
        drTotal += amt;
      }
    });

    document.getElementById('statement-total-credits').textContent = `₹${crTotal.toFixed(2)}`;
    document.getElementById('statement-total-debits').textContent = `₹${drTotal.toFixed(2)}`;
    document.getElementById('statement-net-balance').textContent = `₹${(drTotal - crTotal).toFixed(2)}`;
  } else {
    banner.classList.add('hidden');
  }

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="p-6 text-center text-slate-400">No ledger entries match the selected filters.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(l => {
    const isCredit = l.entry_type === 'Payment Received' || l.entry_type === 'Cash Sale';
    const amountVal = Number(l.amount) || 0;

    return `
      <tr class="hover:bg-slate-700/20 transition">
        <td class="p-3 font-mono text-slate-300">${escapeHtml(l.entry_date)}</td>
        <td class="p-3 font-medium text-white">${escapeHtml(l.party_name)}</td>
        <td class="p-3">
          <span class="px-2 py-0.5 rounded text-[10px] font-semibold ${isCredit ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700' : 'bg-rose-900/60 text-rose-300 border border-rose-700'}">
            ${escapeHtml(l.entry_type)}
          </span>
        </td>
        <td class="p-3 text-slate-300">${escapeHtml(l.payment_mode || 'Bank')}<div class="text-[10px] font-mono text-slate-400">${escapeHtml(l.reference_no || '-')}</div></td>
        <td class="p-3 text-right font-mono font-semibold text-emerald-400">${isCredit ? `₹${amountVal.toFixed(2)}` : '-'}</td>
        <td class="p-3 text-right font-mono font-semibold text-rose-400">${!isCredit ? `₹${amountVal.toFixed(2)}` : '-'}</td>
        <td class="p-3 text-slate-400 max-w-xs truncate">${escapeHtml(l.description || '-')}</td>
        <td class="p-3 text-right">
          <button onclick="window.deleteLedgerEntry('${l.id}')" title="Delete Voucher" class="p-1 hover:text-rose-400 text-slate-400 rounded">
            <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

document.getElementById('ledger-party-filter').onchange = renderLedger;
document.getElementById('ledger-type-filter').onchange = renderLedger;
document.getElementById('ledger-mode-filter').onchange = renderLedger;

window.openNewLedgerModal = () => {
  document.getElementById('modal-ledger-title').textContent = 'Record Payment / Ledger Voucher';
  document.getElementById('ledger-edit-id').value = '';
  document.getElementById('form-ledger').reset();
  document.getElementById('ledger-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('modal-ledger').classList.remove('hidden');
};

document.getElementById('btn-open-new-ledger').onclick = window.openNewLedgerModal;

document.getElementById('form-ledger').onsubmit = async (e) => {
  e.preventDefault();
  const ledgerData = {
    entry_date: document.getElementById('ledger-date').value,
    entry_type: document.getElementById('ledger-type').value,
    party_name: document.getElementById('ledger-party').value.trim(),
    amount: Number(document.getElementById('ledger-amount').value) || 0,
    payment_mode: document.getElementById('ledger-mode').value,
    reference_no: document.getElementById('ledger-ref').value.trim(),
    description: document.getElementById('ledger-desc').value.trim()
  };

  try {
    const res = await ApiClient.createData('ledger_entries', ledgerData);
    if (res.success && res.record) {
      APP_STATE.ledgerEntries.push({ id: res.record.id, ...res.record.data });
      showToast('Ledger voucher recorded successfully.', 'success');
      document.getElementById('modal-ledger').classList.add('hidden');
      renderLedger();
      renderDashboard();
    }
  } catch (err) {
    showToast('Failed to save ledger entry.', 'error');
  }
};

window.deleteLedgerEntry = async (id) => {
  if (!confirm('Delete this ledger voucher entry?')) return;
  try {
    await ApiClient.deleteData(id);
    APP_STATE.ledgerEntries = APP_STATE.ledgerEntries.filter(e => e.id !== id);
    showToast('Entry removed.', 'info');
    renderLedger();
    renderDashboard();
  } catch (e) {
    showToast('Failed to delete voucher.', 'error');
  }
};

document.getElementById('btn-export-ledger-csv').onclick = () => {
  let csv = "Date,Party Name,Entry Type,Amount,Payment Mode,Reference No,Description\n";
  APP_STATE.ledgerEntries.forEach(l => {
    csv += `"${l.entry_date}","${l.party_name}","${l.entry_type}",${l.amount},"${l.payment_mode || ''}","${l.reference_no || ''}","${l.description || ''}"\n`;
  });
  downloadBlob(csv, "Company_Ledger_Statement.csv", "text/csv;charset=utf-8;");
};

// =========================================================
// SECTION: PARTIES MASTER (CUSTOMERS & VENDORS)
// =========================================================
function renderParties() {
  const tbody = document.getElementById('parties-table-body');
  if (APP_STATE.customers.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-slate-400">No parties registered. Click "+ Add New Party".</td></tr>';
    return;
  }

  tbody.innerHTML = APP_STATE.customers.map(p => `
    <tr class="hover:bg-slate-700/20 transition">
      <td class="p-3 font-semibold text-white">${escapeHtml(p.name)}</td>
      <td class="p-3 font-mono text-slate-300 uppercase">${escapeHtml(p.gstin || 'Unregistered')}</td>
      <td class="p-3 text-slate-400">${escapeHtml(p.type || 'Customer')}</td>
      <td class="p-3 text-slate-300">${escapeHtml(p.state || 'Maharashtra (27)')}</td>
      <td class="p-3 text-slate-400">${escapeHtml(p.phone || '-')}<div class="text-[10px]">${escapeHtml(p.email || '')}</div></td>
      <td class="p-3 text-right font-mono font-medium text-emerald-400">₹${Number(p.opening_balance || 0).toFixed(2)}</td>
      <td class="p-3 text-right">
        <button onclick="window.deleteParty('${p.id}')" title="Delete" class="p-1 hover:text-rose-400 text-slate-400 rounded">
          <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      </td>
    </tr>
  `).join('');
}

document.getElementById('btn-open-new-party').onclick = () => {
  document.getElementById('modal-party-title').textContent = 'Add Party Master';
  document.getElementById('party-edit-id').value = '';
  document.getElementById('form-party').reset();
  document.getElementById('modal-party').classList.remove('hidden');
};

document.getElementById('form-party').onsubmit = async (e) => {
  e.preventDefault();
  const partyRecord = {
    name: document.getElementById('party-name').value.trim(),
    gstin: document.getElementById('party-gstin').value.trim().toUpperCase(),
    type: document.getElementById('party-type').value,
    phone: document.getElementById('party-phone').value.trim(),
    state: document.getElementById('party-state').value.trim(),
    email: document.getElementById('party-email').value.trim(),
    address: document.getElementById('party-address').value.trim(),
    opening_balance: Number(document.getElementById('party-opening').value) || 0
  };

  try {
    const res = await ApiClient.createData('customers', partyRecord);
    if (res.success && res.record) {
      APP_STATE.customers.push({ id: res.record.id, ...res.record.data });
      showToast('Party added successfully.', 'success');
      document.getElementById('modal-party').classList.add('hidden');
      renderParties();
      populateDropdowns();
    }
  } catch (err) {
    showToast('Failed to add party.', 'error');
  }
};

window.deleteParty = async (id) => {
  if (!confirm('Delete this party from registry?')) return;
  try {
    await ApiClient.deleteData(id);
    APP_STATE.customers = APP_STATE.customers.filter(c => c.id !== id);
    showToast('Party deleted.', 'info');
    renderParties();
    populateDropdowns();
  } catch (e) {
    showToast('Failed to delete party.', 'error');
  }
};

// =========================================================
// SECTION: ITEMS MASTER (PRODUCTS & SERVICES)
// =========================================================
function renderItems() {
  const tbody = document.getElementById('items-table-body');
  if (APP_STATE.items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">No items configured. Click "+ Add Product / Service".</td></tr>';
    return;
  }

  tbody.innerHTML = APP_STATE.items.map(it => `
    <tr class="hover:bg-slate-700/20 transition">
      <td class="p-3 font-semibold text-white">${escapeHtml(it.name)}<div class="text-[10px] text-slate-400">${escapeHtml(it.description || '')}</div></td>
      <td class="p-3 font-mono text-slate-300">${escapeHtml(it.hsn)}</td>
      <td class="p-3 font-mono text-slate-400">${escapeHtml(it.unit || 'NOS')}</td>
      <td class="p-3 text-right font-mono font-medium text-emerald-400">₹${Number(it.rate).toFixed(2)}</td>
      <td class="p-3 text-right font-mono font-semibold text-indigo-400">${it.gst_rate}%</td>
      <td class="p-3 text-right">
        <button onclick="window.deleteItem('${it.id}')" title="Delete" class="p-1 hover:text-rose-400 text-slate-400 rounded">
          <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      </td>
    </tr>
  `).join('');
}

document.getElementById('btn-open-new-item').onclick = () => {
  document.getElementById('modal-item-title').textContent = 'Add Product / Service';
  document.getElementById('item-edit-id').value = '';
  document.getElementById('form-item').reset();
  document.getElementById('modal-item').classList.remove('hidden');
};

document.getElementById('form-item').onsubmit = async (e) => {
  e.preventDefault();
  const itemRecord = {
    name: document.getElementById('item-name').value.trim(),
    hsn: document.getElementById('item-hsn').value.trim(),
    unit: document.getElementById('item-unit').value,
    rate: Number(document.getElementById('item-rate').value) || 0,
    gst_rate: Number(document.getElementById('item-tax').value) || 18,
    description: document.getElementById('item-desc').value.trim()
  };

  try {
    const res = await ApiClient.createData('items', itemRecord);
    if (res.success && res.record) {
      APP_STATE.items.push({ id: res.record.id, ...res.record.data });
      showToast('Item saved to catalog.', 'success');
      document.getElementById('modal-item').classList.add('hidden');
      renderItems();
    }
  } catch (err) {
    showToast('Failed to save item.', 'error');
  }
};

window.deleteItem = async (id) => {
  if (!confirm('Delete item from catalog?')) return;
  try {
    await ApiClient.deleteData(id);
    APP_STATE.items = APP_STATE.items.filter(i => i.id !== id);
    showToast('Item removed.', 'info');
    renderItems();
  } catch (e) {
    showToast('Failed to delete item.', 'error');
  }
};

// =========================================================
// SECTION: STAFF MANAGEMENT (Up to 5 Users)
// =========================================================
function renderStaff() {
  const tbody = document.getElementById('staff-table-body');
  const countDisplay = document.getElementById('staff-count-display');
  const staffMembers = APP_STATE.staffList || [];

  countDisplay.textContent = `${staffMembers.length} / 4`;

  if (staffMembers.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="p-6 text-center text-slate-400">No staff accounts created yet. Up to 4 staff accounts can be created.</td></tr>';
    return;
  }

  tbody.innerHTML = staffMembers.map(s => `
    <tr class="hover:bg-slate-700/20 transition">
      <td class="p-3 font-semibold text-white">${escapeHtml(s.name || 'Operator')}</td>
      <td class="p-3 font-mono text-slate-300">${escapeHtml(s.email)}</td>
      <td class="p-3">
        <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-900/60 text-indigo-300 border border-indigo-700">Staff / Operator</span>
      </td>
      <td class="p-3 text-right">
        <button onclick="window.removeStaffAccount('${s.id}')" title="Delete Staff" class="p-1 hover:text-rose-400 text-slate-400 rounded">
          <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      </td>
    </tr>
  `).join('');
}

document.getElementById('btn-open-new-staff').onclick = () => {
  if ((APP_STATE.staffList || []).length >= 4) {
    showToast('Staff quota limit reached (Max 4 staff accounts allowed for 5 total user license).', 'error');
    return;
  }
  document.getElementById('form-staff').reset();
  document.getElementById('modal-staff').classList.remove('hidden');
};

document.getElementById('form-staff').onsubmit = async (e) => {
  e.preventDefault();
  const name = document.getElementById('staff-name').value.trim();
  const email = document.getElementById('staff-email').value.trim();
  const password = document.getElementById('staff-password').value;

  const btn = document.getElementById('btn-create-staff-submit');
  try {
    btn.disabled = true;
    btn.textContent = 'Creating...';

    const res = await ApiClient.createStaff(name, email, password);
    if (res.success || res.user || !res.error) {
      showToast('Staff member account created!', 'success');
      document.getElementById('modal-staff').classList.add('hidden');
      const staffRes = await ApiClient.listStaff();
      APP_STATE.staffList = staffRes.staff || staffRes.users || [];
      renderStaff();
    } else {
      showToast(res.error || 'Failed to create staff account.', 'error');
    }
  } catch (err) {
    showToast('Network error creating staff member.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Staff User';
  }
};

window.removeStaffAccount = async (id) => {
  if (!confirm('Are you sure you want to revoke this staff login?')) return;
  try {
    const res = await ApiClient.deleteStaff(id);
    if (res.success || !res.error) {
      showToast('Staff account revoked.', 'info');
      APP_STATE.staffList = APP_STATE.staffList.filter(s => s.id !== id);
      renderStaff();
    }
  } catch (e) {
    showToast('Failed to delete staff account.', 'error');
  }
};

// =========================================================
// HELPER FUNCTIONS & DROPDOWNS POPULATION
// =========================================================
function populateDropdowns() {
  // Invoice Party Dropdown
  const invSelect = document.getElementById('inv-party-select');
  invSelect.innerHTML = '<option value="">-- Choose Party or Add Details --</option>' +
    APP_STATE.customers.map(c => `
      <option value="${escapeHtml(c.name)}" data-gstin="${escapeHtml(c.gstin || '')}" data-addr="${escapeHtml(c.address || '')}">${escapeHtml(c.name)} (${c.gstin || 'B2C'})</option>
    `).join('');

  invSelect.onchange = () => {
    const opt = invSelect.options[invSelect.selectedIndex];
    if (opt && opt.value) {
      document.getElementById('inv-party-gstin').value = opt.getAttribute('data-gstin') || '';
      document.getElementById('inv-party-address').value = opt.getAttribute('data-addr') || '';
    }
  };

  // Ledger Party Filter
  const ledgerSelect = document.getElementById('ledger-party-filter');
  ledgerSelect.innerHTML = '<option value="all">All Parties / General</option>' +
    APP_STATE.customers.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
}

function initModals() {
  document.querySelectorAll('.close-modal').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('#modal-invoice, #modal-invoice-view, #modal-eway, #modal-ledger, #modal-party, #modal-item, #modal-staff')
        .forEach(m => m.classList.add('hidden'));
    };
  });
}

function initForms() {
  // Safe ESC key closes modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('#modal-invoice, #modal-invoice-view, #modal-eway, #modal-ledger, #modal-party, #modal-item, #modal-staff')
        .forEach(m => m.classList.add('hidden'));
    }
  });
}

function downloadBlob(content, filename, contentType) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  if (typeof str !== 'string') return String(str || '');
  return str.replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}