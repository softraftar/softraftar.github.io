/**
 * HomeServiceHub - Production Service Booking & Billing Engine
 * Strictly connects to TrumpleDroid generic backend API
 */

// Application Runtime Configuration
const CONFIG = {
  apiBaseUrl: "https://trumpledroid-api.cloudbeta28624.workers.dev",
  appId: "homeservicehub",
  sessionKey: "hsh_auth_session"
};

// Application State
const STATE = {
  session: null, // { token, user: { id, email, role, user_admin_id, name } }
  services: [],
  bookings: [],
  invoices: [],
  staffList: [],
  currentTab: "catalog",
  bookingFilter: { search: "", status: "all", page: 1, pageSize: 6 },
  activeInvoiceData: null
};

// Default seed data for immediate demonstration if collection is newly created
const DEFAULT_SERVICES = [
  {
    title: "Whole Home Deep Cleaning",
    category: "Cleaning",
    price: 149.00,
    duration_minutes: 180,
    description: "Intensive sanitization covering bedrooms, kitchen, floor scrub, and bathroom disinfection.",
    image_url: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=80"
  },
  {
    title: "Air Conditioner Master Overhaul",
    category: "Appliance",
    price: 89.00,
    duration_minutes: 75,
    description: "Coil wash, filter purification, gas leak inspection, and cooling performance calibration.",
    image_url: "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80"
  },
  {
    title: "Precision Plumbing & Leak Fix",
    category: "Plumbing",
    price: 75.00,
    duration_minutes: 60,
    description: "Rapid drain unclogging, pipe seal replacement, valve repair, and water pressure testing.",
    image_url: "https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?auto=format&fit=crop&w=800&q=80"
  },
  {
    title: "Complete Electrical Safety Diagnostic",
    category: "Electrical",
    price: 95.00,
    duration_minutes: 90,
    description: "Circuit breaker diagnostics, short-circuit trace, outlet replacements, and earthing checks.",
    image_url: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=800&q=80"
  },
  {
    title: "Interior Accent Wall Painting",
    category: "Painting",
    price: 120.00,
    duration_minutes: 150,
    description: "Surface preparation, priming, two coats of premium low-VOC emulsion, and edge trim finishing.",
    image_url: "https://images.unsplash.com/photo-1589939705384-5185137a7f0f?auto=format&fit=crop&w=800&q=80"
  },
  {
    title: "Refrigerator Compressor & Thermal Care",
    category: "Appliance",
    price: 85.00,
    duration_minutes: 60,
    description: "Thermostat diagnosis, condenser coil cleaning, door gasket resealing, and defroster check.",
    image_url: "https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?auto=format&fit=crop&w=800&q=80"
  }
];

/* ==========================================================================
   OFFLINE DETERMINISTIC CALCULATIONS (Zero network calls for calculation)
   ========================================================================== */

const BusinessCalculations = {
  // Logic: (subtotal * tax_rate) / 100
  calculateTaxAmount(subtotal, taxRate) {
    const s = Number(subtotal) || 0;
    const r = Number(taxRate) || 0;
    return Math.round(((s * r) / 100) * 100) / 100;
  },

  // Logic: subtotal + tax_amount - discount_amount
  calculateInvoiceTotal(subtotal, taxAmount, discountAmount) {
    const s = Number(subtotal) || 0;
    const t = Number(taxAmount) || 0;
    const d = Number(discountAmount) || 0;
    const net = s + t - d;
    return Math.max(0, Math.round(net * 100) / 100);
  },

  // Aggregation of all fetched invoices
  computeInvoiceAggregates(invoices) {
    let gross = 0;
    let tax = 0;
    let net = 0;
    invoices.forEach(inv => {
      gross += Number(inv.subtotal) || 0;
      tax += Number(inv.tax_amount) || 0;
      net += Number(inv.final_amount) || 0;
    });
    return {
      grossRevenue: Math.round(gross * 100) / 100,
      totalTax: Math.round(tax * 100) / 100,
      netRevenue: Math.round(net * 100) / 100
    };
  },

  // Aggregation of bookings counts
  computeBookingStatusCounts(bookings) {
    let total = bookings.length;
    let pending = 0;
    let progress = 0;
    let completed = 0;

    bookings.forEach(b => {
      const s = (b.status || "").toLowerCase();
      if (s === "pending") pending++;
      else if (s === "in progress" || s === "confirmed") progress++;
      else if (s === "completed") completed++;
    });

    return { total, pending, progress, completed };
  }
};

/* ==========================================================================
   GENERIC TRUMPLEDROID API CLIENT
   ========================================================================== */

const ApiClient = {
  async register(email, password) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email: email.trim(),
        password
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || "Registration failed");
    }
    return data;
  },

  async login(email, password) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email: email.trim(),
        password
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      throw new Error(data.error || data.message || "Login failed - Invalid credentials");
    }
    return data; // { success: true, token: "...", user: {...} }
  },

  async logout(token) {
    if (!token) return;
    try {
      await fetch(`${CONFIG.apiBaseUrl}/logout`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
    } catch (e) {
      console.warn("Logout request failed quietly:", e);
    }
  },

  async requestOtp(email) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email: email.trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || "Could not request OTP");
    }
    return data;
  },

  async resetPassword(email, otp, newPassword) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: CONFIG.appId,
        email: email.trim(),
        otp: otp.trim(),
        new_password: newPassword
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || "Password reset failed");
    }
    return data;
  },

  // DATA CRUD (Generic /data)
  async createData(collection, payload, token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        collection,
        data: payload
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.record) {
      throw new Error(data.error || data.message || "Create operation failed");
    }
    return data.record; // { id, app_id, user_id, collection, data: {...} }
  },

  async readData(collection, token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data?collection=${encodeURIComponent(collection)}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || "Failed to fetch data");
    }
    return data.records || [];
  },

  async updateData(id, payload, token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        id,
        data: payload
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.id) {
      throw new Error(data.error || data.message || "Update operation failed");
    }
    return data;
  },

  async deleteData(id, token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/data?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || "Delete operation failed");
    }
    return data;
  },

  // STAFF ENDPOINTS (Owner session ONLY)
  async createStaff(name, email, password, token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/staff`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        password
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || "Failed to create staff account");
    }
    return data;
  },

  async listStaff(token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/staff`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return [];
    }
    return data.staff || data.records || [];
  },

  async deleteStaff(staffId, token) {
    const res = await fetch(`${CONFIG.apiBaseUrl}/staff?id=${encodeURIComponent(staffId)}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || data.message || "Failed to remove staff");
    }
    return data;
  }
};

/* ==========================================================================
   TOAST & UI FEEDBACK HELPERS
   ========================================================================== */

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `p-3.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center justify-between gap-3 pointer-events-auto transform transition-all duration-300 translate-y-2 opacity-0 ${
    type === "success" ? "bg-emerald-50 text-emerald-900 border-emerald-200" :
    type === "error" ? "bg-rose-50 text-rose-900 border-rose-200" :
    "bg-slate-900 text-white border-slate-700"
  }`;

  const icon = type === "success" ? "✓" : type === "error" ? "⚠" : "ℹ";
  toast.innerHTML = `
    <div class="flex items-center gap-2">
      <span class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${type === 'success' ? 'bg-emerald-200 text-emerald-800' : type === 'error' ? 'bg-rose-200 text-rose-800' : 'bg-slate-700 text-white'}">${icon}</span>
      <span>${message}</span>
    </div>
    <button class="text-slate-400 hover:text-slate-600 font-bold ml-2">✕</button>
  `;

  toast.querySelector("button").addEventListener("click", () => {
    toast.remove();
  });

  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove("translate-y-2", "opacity-0");
  });

  setTimeout(() => {
    toast.classList.add("opacity-0");
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

/* ==========================================================================
   SESSION & AUTH MANAGEMENT
   ========================================================================== */

function loadSavedSession() {
  try {
    const raw = localStorage.getItem(CONFIG.sessionKey);
    if (raw) {
      STATE.session = JSON.parse(raw);
    }
  } catch (e) {
    console.error("Failed loading session:", e);
    STATE.session = null;
  }
}

function saveSession(sessionData) {
  STATE.session = sessionData;
  localStorage.setItem(CONFIG.sessionKey, JSON.stringify(sessionData));
  updateAuthUI();
}

function clearSession() {
  STATE.session = null;
  localStorage.removeItem(CONFIG.sessionKey);
  updateAuthUI();
}

function getUserEffectiveRole() {
  if (!STATE.session || !STATE.session.user) return "guest";
  const user = STATE.session.user;
  if (user.role === "staff") return "staff";
  if (user.custom_role === "owner" || user.role === "owner" || user.role === "admin") return "owner";
  return "customer";
}

function updateAuthUI() {
  const loggedInContainer = document.getElementById("loggedInButtons");
  const loggedOutContainer = document.getElementById("loggedOutButtons");
  const roleBadgeContainer = document.getElementById("roleBadgeContainer");
  const roleBadge = document.getElementById("userRoleBadge");
  const userNameDisplay = document.getElementById("userNameDisplay");
  const userRoleSub = document.getElementById("userRoleSub");
  const navStaffTab = document.getElementById("navStaffTab");
  const mobileNavStaffTab = document.getElementById("mobileNavStaffTab");
  const btnOpenNewService = document.getElementById("btnOpenNewServiceModal");

  const effectiveRole = getUserEffectiveRole();

  if (STATE.session && STATE.session.token) {
    loggedInContainer.classList.remove("hidden");
    loggedOutContainer.classList.add("hidden");
    roleBadgeContainer.classList.remove("hidden");
    roleBadgeContainer.classList.add("flex");

    const email = STATE.session.user?.email || "User";
    const name = STATE.session.user?.name || email.split("@")[0];
    userNameDisplay.textContent = name;
    userRoleSub.textContent = effectiveRole.toUpperCase() + " ACCESS";

    // Set Role Badge Styling
    if (effectiveRole === "owner") {
      roleBadge.textContent = "Owner / Admin";
      roleBadge.className = "px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md bg-purple-100 text-purple-800 border border-purple-200";
      navStaffTab.classList.remove("hidden");
      mobileNavStaffTab.classList.remove("hidden");
      if (btnOpenNewService) btnOpenNewService.classList.remove("hidden");
    } else if (effectiveRole === "staff") {
      roleBadge.textContent = "Technician Staff";
      roleBadge.className = "px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md bg-blue-100 text-blue-800 border border-blue-200";
      navStaffTab.classList.add("hidden");
      mobileNavStaffTab.classList.add("hidden");
      if (btnOpenNewService) btnOpenNewService.classList.add("hidden");
    } else {
      roleBadge.textContent = "Customer";
      roleBadge.className = "px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200";
      navStaffTab.classList.add("hidden");
      mobileNavStaffTab.classList.add("hidden");
      if (btnOpenNewService) btnOpenNewService.classList.add("hidden");
    }
  } else {
    loggedInContainer.classList.add("hidden");
    loggedOutContainer.classList.remove("hidden");
    roleBadgeContainer.classList.add("hidden");
    roleBadgeContainer.classList.remove("flex");
    navStaffTab.classList.add("hidden");
    mobileNavStaffTab.classList.add("hidden");
    if (btnOpenNewService) btnOpenNewService.classList.add("hidden");
  }
}

/* ==========================================================================
   DATA FETCHING & SEEDING ROUTINES
   ========================================================================== */

async function syncAllData() {
  if (!STATE.session || !STATE.session.token) {
    // Render default guest view services
    STATE.services = DEFAULT_SERVICES.map((s, idx) => ({ id: `local-${idx}`, data: s }));
    renderServicesCatalog();
    return;
  }

  try {
    const token = STATE.session.token;

    // 1. Fetch Services
    const serviceRecords = await ApiClient.readData("services", token);
    if (serviceRecords.length === 0 && getUserEffectiveRole() === "owner") {
      // Seed default catalog for owner so dashboard is immediately rich
      for (const svc of DEFAULT_SERVICES) {
        await ApiClient.createData("services", svc, token);
      }
      STATE.services = await ApiClient.readData("services", token);
    } else if (serviceRecords.length === 0) {
      STATE.services = DEFAULT_SERVICES.map((s, idx) => ({ id: `local-${idx}`, data: s }));
    } else {
      STATE.services = serviceRecords;
    }

    // 2. Fetch Bookings
    const bookingRecords = await ApiClient.readData("bookings", token);
    STATE.bookings = bookingRecords;

    // 3. Fetch Invoices
    const invoiceRecords = await ApiClient.readData("invoices", token);
    STATE.invoices = invoiceRecords;

    // 4. Fetch Staff (if Owner)
    if (getUserEffectiveRole() === "owner") {
      try {
        const staffData = await ApiClient.listStaff(token);
        STATE.staffList = staffData;
      } catch (e) {
        console.warn("Could not list staff:", e);
      }
    }

    // Refresh UI
    renderServicesCatalog();
    renderBookingsView();
    renderInvoicesView();
    renderStaffView();

  } catch (err) {
    console.error("Sync error:", err);
    showToast(err.message, "error");
  }
}

/* ==========================================================================
   SERVICES CATALOG RENDERING & ACTIONS
   ========================================================================== */

function renderServicesCatalog() {
  const container = document.getElementById("servicesGrid");
  const emptyState = document.getElementById("servicesEmptyState");
  const countBadge = document.getElementById("serviceCountBadge");
  const search = (document.getElementById("serviceSearchInput")?.value || "").toLowerCase().trim();
  const category = document.getElementById("serviceCategoryFilter")?.value || "all";

  if (!container) return;

  const filtered = STATE.services.filter(item => {
    const d = item.data;
    const matchesSearch = !search || d.title.toLowerCase().includes(search) || d.description.toLowerCase().includes(search);
    const matchesCategory = category === "all" || d.category === category;
    return matchesSearch && matchesCategory;
  });

  countBadge.textContent = `${filtered.length} Services`;

  if (filtered.length === 0) {
    container.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  container.innerHTML = filtered.map(item => {
    const s = item.data;
    const id = item.id;
    const isOwner = getUserEffectiveRole() === "owner";

    return `
      <div class="service-card bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col justify-between">
        <div>
          <div class="relative h-44 w-full overflow-hidden bg-slate-100">
            <img src="${s.image_url || 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=80'}" alt="${s.title}" class="w-full h-full object-cover">
            <span class="absolute top-3 right-3 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white/90 backdrop-blur-md text-indigo-700 shadow-sm border border-slate-100">${s.category}</span>
          </div>
          <div class="p-5">
            <div class="flex items-start justify-between gap-2 mb-2">
              <h3 class="font-bold text-slate-900 text-base leading-snug">${s.title}</h3>
            </div>
            <p class="text-xs text-slate-500 line-clamp-2 mb-4">${s.description}</p>
            <div class="flex items-center gap-3 text-xs text-slate-400 font-medium">
              <span class="flex items-center gap-1">
                <svg class="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                ${s.duration_minutes || 60} mins
              </span>
              <span>•</span>
              <span class="text-emerald-600 font-semibold">100% Verified</span>
            </div>
          </div>
        </div>
        <div class="p-5 pt-0 border-t border-slate-50 flex items-center justify-between mt-2">
          <div>
            <span class="text-[10px] uppercase font-bold text-slate-400 block">Starting From</span>
            <span class="text-lg font-black text-slate-900">$${Number(s.price).toFixed(2)}</span>
          </div>
          <div class="flex items-center gap-2">
            ${isOwner ? `
              <button onclick="handleDeleteService('${id}')" class="p-2 text-rose-500 hover:bg-rose-50 rounded-lg text-xs font-semibold transition-colors" title="Delete Service">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              </button>
            ` : ''}
            <button onclick="openBookingModal('${id}')" class="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all hover:shadow-indigo-200">
              Book Slot
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

window.openBookingModal = function(serviceId) {
  const service = STATE.services.find(s => s.id === serviceId);
  if (!service) return;

  const d = service.data;
  document.getElementById("bookServiceId").value = serviceId;
  document.getElementById("bookServiceTitle").value = d.title;
  document.getElementById("bookServicePrice").value = d.price;
  document.getElementById("bookServiceName").textContent = d.title;
  document.getElementById("bookServiceRate").textContent = `$${Number(d.price).toFixed(2)} Base Rate • ${d.duration_minutes || 60} min`;

  // Pre-fill user data if authenticated
  if (STATE.session && STATE.session.user) {
    document.getElementById("bookCustomerEmail").value = STATE.session.user.email || "";
    document.getElementById("bookCustomerName").value = STATE.session.user.name || "";
  }

  // Set default minimum date as today
  const today = new Date().toISOString().split("T")[0];
  const dateInput = document.getElementById("bookDate");
  dateInput.min = today;
  dateInput.value = today;

  document.getElementById("bookingModal").classList.remove("hidden");
};

window.handleDeleteService = async function(serviceId) {
  if (!confirm("Are you sure you want to remove this service from catalog?")) return;
  try {
    await ApiClient.deleteData(serviceId, STATE.session.token);
    showToast("Service deleted successfully", "success");
    await syncAllData();
  } catch (e) {
    showToast(e.message, "error");
  }
};

/* ==========================================================================
   BOOKINGS WORKFLOW (Scheduling, Status Updates, Staff Assignment)
   ========================================================================== */

function renderBookingsView() {
  const tbody = document.getElementById("bookingsTableBody");
  const emptyState = document.getElementById("bookingsEmptyState");
  const paginationInfo = document.getElementById("bookingPaginationInfo");
  const paginationButtons = document.getElementById("bookingPaginationButtons");

  // Status Metrics locally computed
  const metrics = BusinessCalculations.computeBookingStatusCounts(STATE.bookings.map(b => b.data));
  document.getElementById("statTotalBookings").textContent = metrics.total;
  document.getElementById("statPendingBookings").textContent = metrics.pending;
  document.getElementById("statProgressBookings").textContent = metrics.progress;
  document.getElementById("statCompletedBookings").textContent = metrics.completed;

  const search = (document.getElementById("bookingSearchInput")?.value || "").toLowerCase().trim();
  const statusFilter = document.getElementById("bookingStatusFilter")?.value || "all";

  const filtered = STATE.bookings.filter(b => {
    const d = b.data;
    const matchesSearch = !search || 
      (d.customer_name || "").toLowerCase().includes(search) ||
      (d.service_title || "").toLowerCase().includes(search) ||
      (b.id || "").toLowerCase().includes(search);
    const matchesStatus = statusFilter === "all" || (d.status || "").toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    emptyState.classList.remove("hidden");
    paginationInfo.textContent = "Showing 0 entries";
    paginationButtons.innerHTML = "";
    return;
  }

  emptyState.classList.add("hidden");

  // Pagination logic
  const page = STATE.bookingFilter.page;
  const pageSize = STATE.bookingFilter.pageSize;
  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginated = filtered.slice(startIdx, startIdx + pageSize);

  paginationInfo.textContent = `Showing ${startIdx + 1} to ${Math.min(startIdx + pageSize, filtered.length)} of ${filtered.length} entries`;

  // Render pagination buttons
  let pageBtnsHtml = "";
  for (let p = 1; p <= totalPages; p++) {
    pageBtnsHtml += `
      <button onclick="setBookingsPage(${p})" class="px-2.5 py-1 text-xs font-semibold rounded-md ${p === safePage ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">
        ${p}
      </button>
    `;
  }
  paginationButtons.innerHTML = pageBtnsHtml;

  const role = getUserEffectiveRole();

  tbody.innerHTML = paginated.map(record => {
    const b = record.data;
    const id = record.id;
    const refCode = `#ORD-${id.slice(0, 6).toUpperCase()}`;

    // Status Badge Styling
    let statusBadgeClass = "bg-slate-100 text-slate-700";
    if (b.status === "Pending") statusBadgeClass = "bg-amber-100 text-amber-800 border border-amber-200";
    else if (b.status === "Confirmed") statusBadgeClass = "bg-blue-100 text-blue-800 border border-blue-200";
    else if (b.status === "In Progress") statusBadgeClass = "bg-indigo-100 text-indigo-800 border border-indigo-200";
    else if (b.status === "Completed") statusBadgeClass = "bg-emerald-100 text-emerald-800 border border-emerald-200";
    else if (b.status === "Cancelled") statusBadgeClass = "bg-rose-100 text-rose-800 border border-rose-200";

    return `
      <tr class="hover:bg-slate-50/70 transition-colors">
        <td class="py-3.5 px-4 font-mono font-semibold text-slate-800">${refCode}</td>
        <td class="py-3.5 px-4">
          <p class="font-bold text-slate-900">${b.service_title}</p>
          <p class="text-[11px] text-slate-400 mt-0.5">${b.booking_date} • ${b.slot_time}</p>
        </td>
        <td class="py-3.5 px-4">
          <p class="font-semibold text-slate-800">${b.customer_name || 'Anonymous'}</p>
          <p class="text-[11px] text-slate-400">${b.customer_phone} • ${b.customer_email}</p>
        </td>
        <td class="py-3.5 px-4">
          <span class="inline-flex items-center gap-1.5 text-xs font-medium ${b.staff_name ? 'text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md' : 'text-slate-400 italic'}">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
            ${b.staff_name || 'Unassigned'}
          </span>
        </td>
        <td class="py-3.5 px-4 font-bold text-slate-900">$${Number(b.total_amount || 0).toFixed(2)}</td>
        <td class="py-3.5 px-4">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${statusBadgeClass}">${b.status || 'Pending'}</span>
        </td>
        <td class="py-3.5 px-4 text-right">
          <div class="flex items-center justify-end gap-1.5">
            <button onclick="openOrderStatusModal('${id}')" class="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 rounded-lg text-xs font-semibold transition-colors" title="Update Status & Staff">
              Status / Staff
            </button>
            <button onclick="openInvoiceGeneratorForBooking('${id}')" class="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-semibold transition-colors" title="Invoice Summary">
              Billing
            </button>
            ${role === "owner" ? `
              <button onclick="handleDeleteBooking('${id}')" class="p-1.5 text-rose-400 hover:text-rose-600 rounded hover:bg-rose-50" title="Delete Booking">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

window.setBookingsPage = function(pageNumber) {
  STATE.bookingFilter.page = pageNumber;
  renderBookingsView();
};

window.openOrderStatusModal = function(bookingId) {
  const booking = STATE.bookings.find(b => b.id === bookingId);
  if (!booking) return;

  const d = booking.data;
  document.getElementById("statusModalBookingId").value = bookingId;
  document.getElementById("statusModalRef").textContent = `Ref: #ORD-${bookingId.slice(0, 6).toUpperCase()} • ${d.customer_name}`;
  document.getElementById("statusSelect").value = d.status || "Pending";
  document.getElementById("statusNotes").value = d.notes || "";

  // Populate Staff Selection Dropdown
  const staffSelect = document.getElementById("staffAssignSelect");
  const isOwner = getUserEffectiveRole() === "owner";
  const staffContainer = document.getElementById("staffAssignContainer");

  if (!isOwner) {
    staffContainer.classList.add("hidden");
  } else {
    staffContainer.classList.remove("hidden");
    let optionsHtml = `<option value="">-- Unassigned --</option>`;
    STATE.staffList.forEach(st => {
      const isSelected = st.id === d.staff_id ? "selected" : "";
      optionsHtml += `<option value="${st.id}" data-name="${st.name || st.email}" ${isSelected}>${st.name || st.email} (${st.email})</option>`;
    });
    staffSelect.innerHTML = optionsHtml;
  }

  document.getElementById("orderStatusModal").classList.remove("hidden");
};

window.handleDeleteBooking = async function(bookingId) {
  if (!confirm("Are you sure you want to delete this booking record?")) return;
  try {
    await ApiClient.deleteData(bookingId, STATE.session.token);
    showToast("Booking deleted", "success");
    await syncAllData();
  } catch (e) {
    showToast(e.message, "error");
  }
};

/* ==========================================================================
   INVOICE AND BILLING VIEW (OFFLINE DETERMINISTIC ENGINE)
   ========================================================================== */

function renderInvoicesView() {
  const tbody = document.getElementById("invoicesTableBody");
  const emptyState = document.getElementById("invoicesEmptyState");

  // Run offline metric calculation over all fetched records
  const aggregates = BusinessCalculations.computeInvoiceAggregates(STATE.invoices.map(i => i.data));
  document.getElementById("statGrossRevenue").textContent = `$${aggregates.grossRevenue.toFixed(2)}`;
  document.getElementById("statTotalTax").textContent = `$${aggregates.totalTax.toFixed(2)}`;
  document.getElementById("statNetRevenue").textContent = `$${aggregates.netRevenue.toFixed(2)}`;

  if (STATE.invoices.length === 0) {
    tbody.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  tbody.innerHTML = STATE.invoices.map(item => {
    const inv = item.data;
    const id = item.id;
    const invCode = `#INV-${id.slice(0, 6).toUpperCase()}`;

    const isPaid = inv.payment_status === "Paid";

    return `
      <tr class="hover:bg-slate-50/70 transition-colors">
        <td class="py-3 px-4 font-mono font-bold text-slate-800">${invCode}</td>
        <td class="py-3 px-4">
          <p class="font-semibold text-slate-800">${inv.customer_name || 'Customer'}</p>
          <p class="text-[11px] text-slate-400">${inv.customer_email || ''}</p>
        </td>
        <td class="py-3 px-4 text-slate-700">${inv.service_title}</td>
        <td class="py-3 px-4 font-semibold text-slate-800">$${Number(inv.subtotal || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-slate-500">
          <span class="text-xs font-medium text-indigo-700">+$${Number(inv.tax_amount || 0).toFixed(2)}</span> / 
          <span class="text-xs font-medium text-rose-600">-$${Number(inv.discount_amount || 0).toFixed(2)}</span>
        </td>
        <td class="py-3 px-4 font-extrabold text-emerald-700 text-sm">$${Number(inv.final_amount || 0).toFixed(2)}</td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
            ${inv.payment_status || 'Pending'}
          </span>
        </td>
        <td class="py-3 px-4 text-right">
          <div class="flex items-center justify-end gap-2">
            <button onclick="previewInvoiceDetails('${id}')" class="px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors">
              View Slip
            </button>
            ${getUserEffectiveRole() === "owner" ? `
              <button onclick="handleDeleteInvoice('${id}')" class="p-1 text-rose-400 hover:text-rose-600">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

window.openInvoiceGeneratorForBooking = function(bookingId) {
  const booking = STATE.bookings.find(b => b.id === bookingId);
  if (!booking) return;

  const d = booking.data;
  STATE.activeInvoiceData = {
    booking_id: bookingId,
    customer_name: d.customer_name,
    customer_email: d.customer_email,
    service_title: d.service_title,
    subtotal: Number(d.total_amount) || 99.00
  };

  document.getElementById("invIdDisplay").textContent = `INV-${Date.now().toString().slice(-6)}`;
  document.getElementById("invDateDisplay").textContent = `Date: ${new Date().toLocaleDateString()}`;
  document.getElementById("invCustomerName").textContent = d.customer_name;
  document.getElementById("invCustomerEmail").textContent = d.customer_email;
  document.getElementById("invServiceTitle").textContent = d.service_title;
  document.getElementById("invBookingRef").textContent = `Ref: #ORD-${bookingId.slice(0, 6).toUpperCase()}`;

  // Populate interactive calculation inputs
  document.getElementById("calcSubtotal").value = (Number(d.total_amount) || 99.00).toFixed(2);
  document.getElementById("calcTaxRate").value = "10.0";
  document.getElementById("calcDiscount").value = "0.00";

  // Trigger deterministic client-side calculation
  recalculateInvoiceSummary();

  document.getElementById("invoiceModal").classList.remove("hidden");
};

window.previewInvoiceDetails = function(invoiceId) {
  const invRecord = STATE.invoices.find(i => i.id === invoiceId);
  if (!invRecord) return;
  const inv = invRecord.data;

  document.getElementById("invIdDisplay").textContent = `#INV-${invoiceId.slice(0, 6).toUpperCase()}`;
  document.getElementById("invDateDisplay").textContent = `Date: ${inv.created_date || new Date().toLocaleDateString()}`;
  document.getElementById("invCustomerName").textContent = inv.customer_name;
  document.getElementById("invCustomerEmail").textContent = inv.customer_email;
  document.getElementById("invServiceTitle").textContent = inv.service_title;
  document.getElementById("invBookingRef").textContent = `Ref: ${inv.booking_id ? '#ORD-' + inv.booking_id.slice(0, 6).toUpperCase() : 'Custom'}`;

  document.getElementById("calcSubtotal").value = Number(inv.subtotal).toFixed(2);
  document.getElementById("calcTaxRate").value = Number(inv.tax_rate || 0).toFixed(1);
  document.getElementById("calcDiscount").value = Number(inv.discount_amount || 0).toFixed(2);
  document.getElementById("invPaymentStatus").value = inv.payment_status || "Paid";
  document.getElementById("invPaymentMethod").value = inv.payment_method || "Credit Card";

  recalculateInvoiceSummary();
  document.getElementById("invoiceModal").classList.remove("hidden");
};

window.handleDeleteInvoice = async function(invoiceId) {
  if (!confirm("Are you sure you want to delete this invoice record?")) return;
  try {
    await ApiClient.deleteData(invoiceId, STATE.session.token);
    showToast("Invoice removed", "success");
    await syncAllData();
  } catch (e) {
    showToast(e.message, "error");
  }
};

// Deterministic local re-calculation on every keystroke/input change
function recalculateInvoiceSummary() {
  const subtotal = parseFloat(document.getElementById("calcSubtotal")?.value) || 0;
  const taxRate = parseFloat(document.getElementById("calcTaxRate")?.value) || 0;
  const discount = parseFloat(document.getElementById("calcDiscount")?.value) || 0;

  // Local calculation formulas defined in api_schema.json
  const calculatedTax = BusinessCalculations.calculateTaxAmount(subtotal, taxRate);
  const netPayable = BusinessCalculations.calculateInvoiceTotal(subtotal, calculatedTax, discount);

  // Update UI outputs instantly
  const taxDisplay = document.getElementById("calcTaxDisplay");
  const finalDisplay = document.getElementById("calcFinalAmountDisplay");
  if (taxDisplay) taxDisplay.textContent = `$${calculatedTax.toFixed(2)}`;
  if (finalDisplay) finalDisplay.textContent = `$${netPayable.toFixed(2)}`;

  // Update payment badge
  const paymentStatus = document.getElementById("invPaymentStatus")?.value || "Paid";
  const badge = document.getElementById("invPaymentBadge");
  if (badge) {
    badge.textContent = paymentStatus.toUpperCase();
    if (paymentStatus === "Paid") {
      badge.className = "inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200";
    } else {
      badge.className = "inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-amber-100 text-amber-800 border border-amber-200";
    }
  }
}

/* ==========================================================================
   STAFF MANAGEMENT VIEW (Owner only)
   ========================================================================== */

function renderStaffView() {
  const container = document.getElementById("staffCardsContainer");
  if (!container) return;

  if (STATE.staffList.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200 p-8">
        <div class="w-12 h-12 mx-auto mb-3 bg-slate-100 rounded-full flex items-center justify-center text-slate-400">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
        </div>
        <h4 class="text-sm font-bold text-slate-800">No Staff Accounts Yet</h4>
        <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">Create employee or technician logins so they can access their assigned job tickets.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = STATE.staffList.map(st => {
    // Count jobs assigned to this staff member
    const assignedBookings = STATE.bookings.filter(b => b.data.staff_id === st.id);
    const completedJobs = assignedBookings.filter(b => b.data.status === "Completed").length;

    return `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
        <div>
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-base">
                ${(st.name || st.email || "S")[0].toUpperCase()}
              </div>
              <div>
                <h4 class="font-bold text-slate-900 text-sm leading-tight">${st.name || 'Technician'}</h4>
                <p class="text-[11px] text-slate-400 mt-0.5">${st.email}</p>
              </div>
            </div>
            <button onclick="handleDeleteStaffMember('${st.id}')" class="text-slate-400 hover:text-rose-600 p-1 rounded" title="Remove Staff">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2 mt-5 p-3 bg-slate-50 rounded-xl text-center">
            <div>
              <p class="text-[10px] uppercase font-bold text-slate-400">Total Jobs</p>
              <p class="text-sm font-bold text-slate-800">${assignedBookings.length}</p>
            </div>
            <div>
              <p class="text-[10px] uppercase font-bold text-slate-400">Completed</p>
              <p class="text-sm font-bold text-emerald-600">${completedJobs}</p>
            </div>
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span class="text-emerald-700 font-medium flex items-center gap-1">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span> Active Staff
          </span>
          <span class="text-[10px] font-mono text-slate-400">ID: ${st.id.slice(0, 8)}</span>
        </div>
      </div>
    `;
  }).join("");
}

window.handleDeleteStaffMember = async function(staffId) {
  if (!confirm("Are you sure you want to remove this staff account?")) return;
  try {
    await ApiClient.deleteStaff(staffId, STATE.session.token);
    showToast("Staff account removed", "success");
    await syncAllData();
  } catch (e) {
    showToast(e.message, "error");
  }
};

/* ==========================================================================
   DOM INITIALIZATION & EVENT LISTENERS
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  loadSavedSession();
  updateAuthUI();
  syncAllData();

  // Navigation Tabs Switching
  const navTabs = document.querySelectorAll(".nav-tab, .mobile-nav-tab");
  navTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const target = tab.getAttribute("data-tab");
      switchTab(target);
    });
  });

  function switchTab(targetTab) {
    STATE.currentTab = targetTab;
    document.querySelectorAll(".tab-pane").forEach(pane => pane.classList.remove("active"));
    document.querySelectorAll(".nav-tab, .mobile-nav-tab").forEach(t => {
      if (t.getAttribute("data-tab") === targetTab) {
        t.classList.add("active", "text-indigo-700", "bg-indigo-50");
        t.classList.remove("text-slate-600");
      } else {
        t.classList.remove("active", "text-indigo-700", "bg-indigo-50");
        t.classList.add("text-slate-600");
      }
    });

    const targetPane = document.getElementById(`${targetTab}View`);
    if (targetPane) targetPane.classList.add("active");
  }

  // Auth Modal Buttons
  document.getElementById("btnOpenLogin")?.addEventListener("click", () => {
    document.getElementById("authModal").classList.remove("hidden");
    document.getElementById("loginForm").classList.remove("hidden");
    document.getElementById("registerForm").classList.add("hidden");
    document.getElementById("forgotPwdContainer").classList.add("hidden");
    document.getElementById("authTabLogin").classList.add("bg-white", "text-indigo-700", "shadow-sm");
    document.getElementById("authTabRegister").classList.remove("bg-white", "text-indigo-700", "shadow-sm");
  });

  document.getElementById("btnOpenRegister")?.addEventListener("click", () => {
    document.getElementById("authModal").classList.remove("hidden");
    document.getElementById("loginForm").classList.add("hidden");
    document.getElementById("registerForm").classList.remove("hidden");
    document.getElementById("forgotPwdContainer").classList.add("hidden");
    document.getElementById("authTabRegister").classList.add("bg-white", "text-indigo-700", "shadow-sm");
    document.getElementById("authTabLogin").classList.remove("bg-white", "text-indigo-700", "shadow-sm");
  });

  document.getElementById("authTabLogin")?.addEventListener("click", () => {
    document.getElementById("loginForm").classList.remove("hidden");
    document.getElementById("registerForm").classList.add("hidden");
    document.getElementById("forgotPwdContainer").classList.add("hidden");
    document.getElementById("authTabLogin").classList.add("bg-white", "text-indigo-700", "shadow-sm");
    document.getElementById("authTabRegister").classList.remove("bg-white", "text-indigo-700", "shadow-sm");
  });

  document.getElementById("authTabRegister")?.addEventListener("click", () => {
    document.getElementById("loginForm").classList.add("hidden");
    document.getElementById("registerForm").classList.remove("hidden");
    document.getElementById("forgotPwdContainer").classList.add("hidden");
    document.getElementById("authTabRegister").classList.add("bg-white", "text-indigo-700", "shadow-sm");
    document.getElementById("authTabLogin").classList.remove("bg-white", "text-indigo-700", "shadow-sm");
  });

  // Forgot password triggers
  document.getElementById("btnForgotPwd")?.addEventListener("click", () => {
    document.getElementById("loginForm").classList.add("hidden");
    document.getElementById("registerForm").classList.add("hidden");
    document.getElementById("forgotPwdContainer").classList.remove("hidden");
  });

  document.getElementById("btnBackToLogin")?.addEventListener("click", () => {
    document.getElementById("forgotPwdContainer").classList.add("hidden");
    document.getElementById("loginForm").classList.remove("hidden");
  });

  // Auth: Sign In Form Submission
  document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;
    const btn = document.getElementById("btnSubmitLogin");

    try {
      btn.disabled = true;
      btn.textContent = "Verifying...";
      const res = await ApiClient.login(email, password);
      saveSession(res);
      showToast(`Welcome back, ${res.user?.email || 'User'}!`, "success");
      document.getElementById("authModal").classList.add("hidden");
      await syncAllData();
    } catch (err) {
      document.getElementById("authErrorMessage").textContent = err.message;
      document.getElementById("authErrorBanner").classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign In to Dashboard";
    }
  });

  // Auth: Registration Flow (Confirm register, then call login to extract token)
  document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("regName").value;
    const email = document.getElementById("regEmail").value;
    const password = document.getElementById("regPassword").value;
    const selectedRole = document.getElementById("regRole").value;
    const btn = document.getElementById("btnSubmitRegister");

    try {
      btn.disabled = true;
      btn.textContent = "Creating Account...";

      // 1. Register account
      await ApiClient.register(email, password);

      // 2. Obtain token strictly via /login
      btn.textContent = "Authenticating session...";
      const loginRes = await ApiClient.login(email, password);

      // Attach custom role metadata
      loginRes.user.name = name;
      loginRes.user.custom_role = selectedRole;

      saveSession(loginRes);
      showToast("Account created successfully!", "success");
      document.getElementById("authModal").classList.add("hidden");
      await syncAllData();

    } catch (err) {
      document.getElementById("authErrorMessage").textContent = err.message;
      document.getElementById("authErrorBanner").classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Create Account & Sign In";
    }
  });

  // OTP Step 1
  document.getElementById("btnRequestOtp")?.addEventListener("click", async () => {
    const email = document.getElementById("otpEmailInput").value;
    if (!email) {
      showToast("Please enter your email", "error");
      return;
    }
    try {
      await ApiClient.requestOtp(email);
      showToast("OTP code dispatched to your email", "success");
      document.getElementById("otpStep1").classList.add("hidden");
      document.getElementById("otpStep2").classList.remove("hidden");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // OTP Step 2
  document.getElementById("btnResetPassword")?.addEventListener("click", async () => {
    const email = document.getElementById("otpEmailInput").value;
    const otp = document.getElementById("otpCodeInput").value;
    const newPassword = document.getElementById("otpNewPasswordInput").value;

    if (!otp || !newPassword) {
      showToast("Please enter both OTP and your new password", "error");
      return;
    }

    try {
      await ApiClient.resetPassword(email, otp, newPassword);
      showToast("Password updated! Please sign in.", "success");
      document.getElementById("forgotPwdContainer").classList.add("hidden");
      document.getElementById("loginForm").classList.remove("hidden");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Logout Trigger
  document.getElementById("btnLogout")?.addEventListener("click", async () => {
    if (STATE.session && STATE.session.token) {
      await ApiClient.logout(STATE.session.token);
    }
    clearSession();
    showToast("Signed out successfully", "info");
    await syncAllData();
  });

  // Booking Form Submission
  document.getElementById("bookingForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!STATE.session || !STATE.session.token) {
      showToast("Please sign in or create an account to finalize your booking.", "error");
      document.getElementById("authModal").classList.remove("hidden");
      return;
    }

    const payload = {
      service_id: document.getElementById("bookServiceId").value,
      service_title: document.getElementById("bookServiceTitle").value,
      customer_name: document.getElementById("bookCustomerName").value,
      customer_email: document.getElementById("bookCustomerEmail").value,
      customer_phone: document.getElementById("bookCustomerPhone").value,
      address: document.getElementById("bookAddress").value,
      booking_date: document.getElementById("bookDate").value,
      slot_time: document.getElementById("bookTimeSlot").value,
      status: "Pending",
      staff_id: "",
      staff_name: "Unassigned",
      notes: document.getElementById("bookNotes").value || "",
      total_amount: parseFloat(document.getElementById("bookServicePrice").value) || 0
    };

    const btn = document.getElementById("btnConfirmBooking");
    try {
      btn.disabled = true;
      btn.textContent = "Reserving Slot...";
      await ApiClient.createData("bookings", payload, STATE.session.token);
      showToast("Appointment booked successfully!", "success");
      document.getElementById("bookingModal").classList.add("hidden");
      await syncAllData();
      switchTab("bookings");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Confirm & Reserve Slot";
    }
  });

  // Save Booking Status & Staff Assignment
  document.getElementById("btnSaveStatusUpdate")?.addEventListener("click", async () => {
    const bookingId = document.getElementById("statusModalBookingId").value;
    const newStatus = document.getElementById("statusSelect").value;
    const notes = document.getElementById("statusNotes").value;
    const staffSelect = document.getElementById("staffAssignSelect");

    const payload = {
      status: newStatus,
      notes: notes
    };

    if (getUserEffectiveRole() === "owner" && staffSelect) {
      payload.staff_id = staffSelect.value || "";
      const selectedOption = staffSelect.options[staffSelect.selectedIndex];
      payload.staff_name = selectedOption ? selectedOption.getAttribute("data-name") || "Unassigned" : "Unassigned";
    }

    try {
      await ApiClient.updateData(bookingId, payload, STATE.session.token);
      showToast("Booking updated", "success");
      document.getElementById("orderStatusModal").classList.add("hidden");
      await syncAllData();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Dynamic live calculation input listeners
  ["calcSubtotal", "calcTaxRate", "calcDiscount", "invPaymentStatus"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", recalculateInvoiceSummary);
  });

  // Save Calculated Invoice to Backend
  document.getElementById("btnSaveInvoice")?.addEventListener("click", async () => {
    if (!STATE.session || !STATE.session.token) {
      showToast("Please sign in to record invoices", "error");
      return;
    }

    const subtotal = parseFloat(document.getElementById("calcSubtotal").value) || 0;
    const taxRate = parseFloat(document.getElementById("calcTaxRate").value) || 0;
    const discount = parseFloat(document.getElementById("calcDiscount").value) || 0;
    const taxAmount = BusinessCalculations.calculateTaxAmount(subtotal, taxRate);
    const finalAmount = BusinessCalculations.calculateInvoiceTotal(subtotal, taxAmount, discount);

    const payload = {
      booking_id: STATE.activeInvoiceData?.booking_id || "",
      customer_name: document.getElementById("invCustomerName").textContent,
      customer_email: document.getElementById("invCustomerEmail").textContent,
      service_title: document.getElementById("invServiceTitle").textContent,
      subtotal: subtotal,
      tax_rate: taxRate,
      tax_amount: taxAmount,
      discount_amount: discount,
      final_amount: finalAmount,
      payment_status: document.getElementById("invPaymentStatus").value,
      payment_method: document.getElementById("invPaymentMethod").value,
      created_date: new Date().toISOString().split("T")[0]
    };

    try {
      await ApiClient.createData("invoices", payload, STATE.session.token);
      showToast("Invoice saved and recorded", "success");
      document.getElementById("invoiceModal").classList.add("hidden");
      await syncAllData();
      switchTab("invoices");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Print Invoice Action
  document.getElementById("btnPrintInvoice")?.addEventListener("click", () => {
    window.print();
  });

  // Add Service Form (Owner)
  document.getElementById("btnOpenNewServiceModal")?.addEventListener("click", () => {
    document.getElementById("serviceModal").classList.remove("hidden");
  });

  document.getElementById("newServiceForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById("svcTitle").value,
      category: document.getElementById("svcCategory").value,
      price: parseFloat(document.getElementById("svcPrice").value) || 0,
      duration_minutes: parseInt(document.getElementById("svcDuration").value) || 60,
      description: document.getElementById("svcDescription").value,
      image_url: document.getElementById("svcImageUrl").value || "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=80"
    };

    try {
      await ApiClient.createData("services", payload, STATE.session.token);
      showToast("Service added to catalog", "success");
      document.getElementById("serviceModal").classList.add("hidden");
      document.getElementById("newServiceForm").reset();
      await syncAllData();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Staff Modal & Registration (POST /staff)
  document.getElementById("btnOpenCreateStaffModal")?.addEventListener("click", () => {
    document.getElementById("staffModal").classList.remove("hidden");
  });

  document.getElementById("createStaffForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("staffNameInput").value;
    const email = document.getElementById("staffEmailInput").value;
    const password = document.getElementById("staffPasswordInput").value;
    const btn = document.getElementById("btnSubmitCreateStaff");

    try {
      btn.disabled = true;
      btn.textContent = "Creating Staff...";
      await ApiClient.createStaff(name, email, password, STATE.session.token);
      showToast(`Staff member ${name} created`, "success");
      document.getElementById("staffModal").classList.add("hidden");
      document.getElementById("createStaffForm").reset();
      await syncAllData();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Register Staff";
    }
  });

  // Search & Filter event bindings
  document.getElementById("serviceSearchInput")?.addEventListener("input", renderServicesCatalog);
  document.getElementById("serviceCategoryFilter")?.addEventListener("change", renderServicesCatalog);
  document.getElementById("bookingSearchInput")?.addEventListener("input", () => {
    STATE.bookingFilter.page = 1;
    renderBookingsView();
  });
  document.getElementById("bookingStatusFilter")?.addEventListener("change", () => {
    STATE.bookingFilter.page = 1;
    renderBookingsView();
  });
  document.getElementById("btnRefreshBookings")?.addEventListener("click", syncAllData);

  // Quick Invoice Button
  document.getElementById("btnOpenNewInvoiceModal")?.addEventListener("click", () => {
    STATE.activeInvoiceData = {
      booking_id: "",
      customer_name: "Walk-in Client",
      customer_email: "client@example.com",
      service_title: "General Maintenance",
      subtotal: 100.00
    };
    document.getElementById("invIdDisplay").textContent = `INV-${Date.now().toString().slice(-6)}`;
    document.getElementById("invDateDisplay").textContent = `Date: ${new Date().toLocaleDateString()}`;
    document.getElementById("invCustomerName").textContent = "Walk-in Client";
    document.getElementById("invCustomerEmail").textContent = "client@example.com";
    document.getElementById("invServiceTitle").textContent = "General Maintenance Service";
    document.getElementById("invBookingRef").textContent = "Ref: #DIRECT-ENTRY";
    document.getElementById("calcSubtotal").value = "100.00";
    document.getElementById("calcTaxRate").value = "10.0";
    document.getElementById("calcDiscount").value = "0.00";
    recalculateInvoiceSummary();
    document.getElementById("invoiceModal").classList.remove("hidden");
  });

  document.getElementById("dismissBanner")?.addEventListener("click", () => {
    document.getElementById("demoBanner").remove();
  });
});