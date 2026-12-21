/**
 * DirectContacts - Form Submission without Login
 * Features:
 * 1. Immediate client IndexedDB persistence (zero login barrier).
 * 2. Background transparent device account sync via TrumpleDroid generic /data API.
 * 3. Complete CRUD: Create, Read, Update, Delete.
 * 4. Local deterministic calculations: counts, validity %, durations.
 * 5. Instant search and CSV exporter.
 */

const API_BASE = "https://trumpledroid-api.cloudbeta28624.workers.dev";
const COLLECTION_NAME = "submissions";
const DB_NAME = "DirectContactsDB";
const DB_VERSION = 1;
const STORE_NAME = "entries";

// App state
let appConfig = { app_id: "directcontacts" };
let authToken = null;
let localDb = null;
let cachedEntries = [];
let isSyncing = false;

// DOM Elements
const contactForm = document.getElementById("contactForm");
const inputName = document.getElementById("inputName");
const inputPhone = document.getElementById("inputPhone");
const inputAddress = document.getElementById("inputAddress");
const charCount = document.getElementById("charCount");
const submitBtn = document.getElementById("submitBtn");
const submitSpinner = document.getElementById("submitSpinner");
const submitBtnText = document.getElementById("submitBtnText");
const resetFormBtn = document.getElementById("resetFormBtn");

const nameError = document.getElementById("nameError");
const phoneError = document.getElementById("phoneError");
const addressError = document.getElementById("addressError");

const recordsContainer = document.getElementById("recordsContainer");
const recordCountEl = document.getElementById("recordCount");
const searchInput = document.getElementById("searchInput");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const refreshBtn = document.getElementById("refreshBtn");

const statTotal = document.getElementById("statTotal");
const statToday = document.getElementById("statToday");
const statValidPhone = document.getElementById("statValidPhone");

const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const toastContainer = document.getElementById("toastContainer");

// Edit Modal Elements
const editModal = document.getElementById("editModal");
const editRecordId = document.getElementById("editRecordId");
const editName = document.getElementById("editName");
const editPhone = document.getElementById("editPhone");
const editAddress = document.getElementById("editAddress");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const saveEditBtn = document.getElementById("saveEditBtn");

// ----------------------------------------------------
// Toast Notification Engine
// ----------------------------------------------------
function showToast(message, type = "info") {
  const toast = document.createElement("div");
  const bgStyles = {
    success: "bg-emerald-900/90 border-emerald-500/50 text-emerald-100",
    error: "bg-rose-900/90 border-rose-500/50 text-rose-100",
    info: "bg-indigo-900/90 border-indigo-500/50 text-indigo-100"
  };

  toast.className = `p-3.5 rounded-xl border shadow-xl flex items-center justify-between text-xs font-medium pointer-events-auto transition-all transform duration-200 translate-y-2 opacity-0 ${bgStyles[type] || bgStyles.info}`;
  toast.innerHTML = `
    <div class="flex items-center gap-2">
      <span>${type === 'success' ? '✅' : type === 'error' ? '⚠️' : 'ℹ️'}</span>
      <span>${message}</span>
    </div>
    <button class="text-slate-400 hover:text-white ml-3 text-sm">&times;</button>
  `;

  const closeBtn = toast.querySelector("button");
  closeBtn.addEventListener("click", () => removeToast(toast));

  toastContainer.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove("translate-y-2", "opacity-0");
  });

  setTimeout(() => removeToast(toast), 4000);
}

function removeToast(toast) {
  if (!toast || !toast.parentNode) return;
  toast.classList.add("opacity-0", "translate-y-2");
  setTimeout(() => toast.remove(), 250);
}

// ----------------------------------------------------
// IndexedDB Engine (Zero-login instant local database)
// ----------------------------------------------------
function initIndexedDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "local_id" });
        store.createIndex("remote_id", "remote_id", { unique: false });
        store.createIndex("created_at", "created_at", { unique: false });
      }
    };

    request.onsuccess = (e) => {
      localDb = e.target.result;
      resolve(localDb);
    };

    request.onerror = (e) => {
      console.warn("IndexedDB fallback warning:", e.target.error);
      resolve(null);
    };
  });
}

function idbSaveRecord(entry) {
  return new Promise((resolve) => {
    if (!localDb) return resolve(entry);
    const tx = localDb.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(entry);
    tx.oncomplete = () => resolve(entry);
    tx.onerror = () => resolve(entry);
  });
}

function idbGetAllRecords() {
  return new Promise((resolve) => {
    if (!localDb) return resolve([]);
    const tx = localDb.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => resolve([]);
  });
}

function idbDeleteRecord(localId) {
  return new Promise((resolve) => {
    if (!localDb) return resolve();
    const tx = localDb.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(localId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// ----------------------------------------------------
// Transparent Anonymous Cloud Auth & Data Sync
// Allows true database persistence without prompting login
// ----------------------------------------------------
async function loadMetaAndSetupAuth() {
  try {
    const res = await fetch("app-meta.json");
    if (res.ok) {
      const data = await res.json();
      if (data && data.app_id) {
        appConfig.app_id = data.app_id;
      }
    }
  } catch (err) {
    console.log("Using default app_id:", appConfig.app_id);
  }

  // Check existing session
  const storedToken = localStorage.getItem("dc_auth_token");
  if (storedToken) {
    authToken = storedToken;
    updateStatusPill(true, "Cloud DB Active");
    return;
  }

  // Provision an anonymous guest identity in background
  let guestEmail = localStorage.getItem("dc_guest_email");
  let guestPass = localStorage.getItem("dc_guest_pass");

  if (!guestEmail || !guestPass) {
    const randomHex = Math.random().toString(36).substring(2, 10);
    guestEmail = `guest_${randomHex}@directcontacts.internal`;
    guestPass = `Key_${Math.random().toString(36).substring(2, 12)}!9`;
    localStorage.setItem("dc_guest_email", guestEmail);
    localStorage.setItem("dc_guest_pass", guestPass);
  }

  try {
    updateStatusPill(false, "Connecting to Cloud DB...");

    // Step 1: POST /register (Note: never expects token from register)
    const regRes = await fetch(`${API_BASE}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: appConfig.app_id,
        email: guestEmail,
        password: guestPass
      })
    });

    // Step 2: POST /login to obtain authentication token
    const loginRes = await fetch(`${API_BASE}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: appConfig.app_id,
        email: guestEmail,
        password: guestPass
      })
    });

    if (loginRes.ok) {
      const loginData = await loginRes.json();
      if (loginData.token) {
        authToken = loginData.token;
        localStorage.setItem("dc_auth_token", authToken);
        updateStatusPill(true, "Cloud DB Active");
        return;
      }
    }
  } catch (error) {
    console.warn("Background cloud init note:", error);
  }

  // Even if cloud connection is offline, local database is 100% functional
  updateStatusPill(true, "Local DB Active");
}

function updateStatusPill(isActive, text) {
  if (isActive) {
    statusDot.className = "w-2 h-2 rounded-full bg-emerald-400";
    statusText.textContent = text;
    statusText.className = "text-emerald-400 font-medium";
  } else {
    statusDot.className = "w-2 h-2 rounded-full bg-amber-400 animate-pulse";
    statusText.textContent = text;
    statusText.className = "text-amber-400";
  }
}

// ----------------------------------------------------
// Deterministic Calculations & Business Logic
// (Mandatory local JavaScript calculation rule)
// ----------------------------------------------------
function calculateDeterministicMetrics(entries) {
  // Total Count calculation
  const totalCount = entries.length;

  // Added in last 24h calculation
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const recentEntries = entries.filter((e) => {
    const timestamp = e.created_at ? new Date(e.created_at).getTime() : 0;
    return timestamp >= dayAgo;
  });
  const todayCount = recentEntries.length;

  // Phone number valid formatting percentage calculation
  let validPhoneCount = 0;
  const phonePattern = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
  
  entries.forEach((e) => {
    const cleanPhone = (e.phone || "").trim().replace(/\s+/g, " ");
    if (cleanPhone.length >= 7 && phonePattern.test(cleanPhone)) {
      validPhoneCount += 1;
    }
  });

  const phoneValidPct = totalCount > 0 ? Math.round((validPhoneCount / totalCount) * 100) : 100;

  return {
    total: totalCount,
    today: todayCount,
    validPhonePercentage: phoneValidPct
  };
}

function updateMetricsDisplay() {
  const metrics = calculateDeterministicMetrics(cachedEntries);
  statTotal.textContent = metrics.total;
  statToday.textContent = metrics.today;
  statValidPhone.textContent = `${metrics.validPhonePercentage}%`;
  recordCountEl.textContent = metrics.total;
}

// ----------------------------------------------------
// Database Operations (CRUD)
// ----------------------------------------------------

// 1. CREATE
async function saveContactRecord(name, phone, address) {
  const localId = "local_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
  const nowIso = new Date().toISOString();

  const newRecord = {
    local_id: localId,
    remote_id: null,
    name: name.trim(),
    phone: phone.trim(),
    address: address.trim(),
    created_at: nowIso,
    updated_at: nowIso,
    synced: false
  };

  // Immediate save to Local Database
  await idbSaveRecord(newRecord);
  cachedEntries.unshift(newRecord);
  renderRecords(getFilteredEntries());
  updateMetricsDisplay();

  // Background Cloud Sync via generic POST /data
  if (authToken) {
    try {
      const response = await fetch(`${API_BASE}/data`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify({
          collection: COLLECTION_NAME,
          data: {
            name: newRecord.name,
            phone: newRecord.phone,
            address: newRecord.address
          }
        })
      });

      if (response.ok) {
        const result = await response.json();
        // Parse exact contract: root.success -> record.id & record.data
        if (result && result.success && result.record && result.record.id) {
          newRecord.remote_id = result.record.id;
          newRecord.synced = true;
          await idbSaveRecord(newRecord);
          renderRecords(getFilteredEntries());
        }
      }
    } catch (err) {
      console.warn("Background remote sync deferred:", err);
    }
  }

  showToast("Record successfully saved to database!", "success");
}

// 2. READ & FETCH
async function loadAllDatabaseRecords() {
  // Load local indexedDB records first
  const localRecords = await idbGetAllRecords();
  localRecords.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  cachedEntries = localRecords;

  renderRecords(getFilteredEntries());
  updateMetricsDisplay();

  // Next, fetch cloud database records if token exists
  if (authToken) {
    try {
      const response = await fetch(`${API_BASE}/data?collection=${COLLECTION_NAME}`, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${authToken}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        // Contract: root.success -> records[] -> record.id & record.data
        if (result && result.success && Array.isArray(result.records)) {
          for (const rec of result.records) {
            const data = rec.data || {};
            // Match with local record or add
            const existing = cachedEntries.find((c) => c.remote_id === rec.id);
            if (!existing) {
              const cloudEntry = {
                local_id: "synced_" + rec.id,
                remote_id: rec.id,
                name: data.name || "Unknown",
                phone: data.phone || "",
                address: data.address || "",
                created_at: rec.created_at || new Date().toISOString(),
                updated_at: rec.updated_at || new Date().toISOString(),
                synced: true
              };
              await idbSaveRecord(cloudEntry);
              cachedEntries.push(cloudEntry);
            }
          }
          cachedEntries.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
          renderRecords(getFilteredEntries());
          updateMetricsDisplay();
        }
      }
    } catch (err) {
      console.warn("Cloud read sync note:", err);
    }
  }
}

// 3. UPDATE
async function updateContactRecord(localId, updatedData) {
  const index = cachedEntries.findIndex((e) => e.local_id === localId);
  if (index === -1) return;

  const current = cachedEntries[index];
  current.name = updatedData.name.trim();
  current.phone = updatedData.phone.trim();
  current.address = updatedData.address.trim();
  current.updated_at = new Date().toISOString();

  await idbSaveRecord(current);
  renderRecords(getFilteredEntries());
  updateMetricsDisplay();

  if (authToken && current.remote_id) {
    try {
      // Contract: PUT /data with { id, data }
      await fetch(`${API_BASE}/data`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify({
          id: current.remote_id,
          data: {
            name: current.name,
            phone: current.phone,
            address: current.address
          }
        })
      });
    } catch (err) {
      console.warn("Cloud update note:", err);
    }
  }

  showToast("Record updated in database", "success");
}

// 4. DELETE
async function deleteContactRecord(localId) {
  const index = cachedEntries.findIndex((e) => e.local_id === localId);
  if (index === -1) return;

  const toDelete = cachedEntries[index];
  const remoteId = toDelete.remote_id;

  // Delete from local
  await idbDeleteRecord(localId);
  cachedEntries.splice(index, 1);
  renderRecords(getFilteredEntries());
  updateMetricsDisplay();

  // Delete from remote via DELETE /data?id=<id>
  if (authToken && remoteId) {
    try {
      await fetch(`${API_BASE}/data?id=${encodeURIComponent(remoteId)}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${authToken}`
        }
      });
    } catch (err) {
      console.warn("Cloud delete note:", err);
    }
  }

  showToast("Record deleted from database", "info");
}

// ----------------------------------------------------
// UI Rendering & Search
// ----------------------------------------------------
function getFilteredEntries() {
  const query = (searchInput.value || "").trim().toLowerCase();
  if (!query) return cachedEntries;

  return cachedEntries.filter((entry) => {
    return (
      (entry.name && entry.name.toLowerCase().includes(query)) ||
      (entry.phone && entry.phone.toLowerCase().includes(query)) ||
      (entry.address && entry.address.toLowerCase().includes(query))
    );
  });
}

function renderRecords(entries) {
  if (entries.length === 0) {
    const isSearching = (searchInput.value || "").trim().length > 0;
    recordsContainer.innerHTML = `
      <div class="py-12 text-center text-slate-400">
        <div class="text-3xl mb-2">${isSearching ? "🔍" : "📇"}</div>
        <p class="text-sm font-semibold text-slate-300">
          ${isSearching ? "No matching records found" : "Database is empty"}
        </p>
        <p class="text-xs text-slate-500 mt-1">
          ${isSearching ? "Try a different search term" : "Submit a name, phone, and address above to save your first record."}
        </p>
      </div>
    `;
    return;
  }

  recordsContainer.innerHTML = entries.map((item) => {
    const formattedDate = item.created_at ? new Date(item.created_at).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }) : "Just now";

    return `
      <div class="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 transition-all hover:border-slate-600 record-card-enter group" data-id="${item.local_id}">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h4 class="text-sm font-bold text-white truncate">${escapeHtml(item.name)}</h4>
              <span class="text-[10px] font-medium px-2 py-0.5 rounded-full ${item.synced ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'}">
                ${item.synced ? "Cloud + Local DB" : "Local DB"}
              </span>
            </div>
            
            <div class="mt-2 text-xs text-slate-300 flex items-center gap-2 flex-wrap">
              <span class="flex items-center gap-1 bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700/60 font-mono">
                📞 ${escapeHtml(item.phone)}
              </span>
              <button 
                onclick="navigator.clipboard.writeText('${escapeHtml(item.phone)}'); showToast('Phone copied to clipboard!', 'info')"
                class="text-[11px] text-slate-400 hover:text-indigo-400 cursor-pointer"
                title="Copy phone"
              >
                Copy
              </button>
            </div>

            <p class="mt-2 text-xs text-slate-400 leading-relaxed bg-slate-800/40 p-2.5 rounded-lg border border-slate-800">
              📍 <span class="text-slate-300">${escapeHtml(item.address)}</span>
            </p>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1.5 opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onclick="openEditModal('${item.local_id}')"
              class="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition cursor-pointer" 
              title="Edit record"
            >
              ✏️
            </button>
            <button 
              onclick="confirmDeleteRecord('${item.local_id}')"
              class="p-1.5 hover:bg-rose-500/20 rounded-lg text-slate-400 hover:text-rose-400 transition cursor-pointer" 
              title="Delete record"
            >
              🗑️
            </button>
          </div>
        </div>

        <div class="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
          <span>Saved: ${formattedDate}</span>
          <span class="font-mono text-[10px]">ID: ${item.local_id.substring(0, 14)}</span>
        </div>
      </div>
    `;
  }).join("");
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ----------------------------------------------------
// Form Validations & Handling
// ----------------------------------------------------
function validateForm() {
  let isValid = true;

  // Name validation
  const nameVal = inputName.value.trim();
  if (!nameVal) {
    nameError.textContent = "Please enter a full name.";
    nameError.classList.remove("hidden");
    isValid = false;
  } else if (nameVal.length < 2) {
    nameError.textContent = "Name must have at least 2 characters.";
    nameError.classList.remove("hidden");
    isValid = false;
  } else {
    nameError.classList.add("hidden");
  }

  // Phone validation
  const phoneVal = inputPhone.value.trim();
  const phoneRegex = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
  if (!phoneVal) {
    phoneError.textContent = "Please enter a phone number.";
    phoneError.classList.remove("hidden");
    isValid = false;
  } else if (!phoneRegex.test(phoneVal)) {
    phoneError.textContent = "Enter a valid phone number (e.g. +1 555-123-4567).";
    phoneError.classList.remove("hidden");
    isValid = false;
  } else {
    phoneError.classList.add("hidden");
  }

  // Address validation
  const addrVal = inputAddress.value.trim();
  if (!addrVal) {
    addressError.textContent = "Please enter an address.";
    addressError.classList.remove("hidden");
    isValid = false;
  } else if (addrVal.length < 5) {
    addressError.textContent = "Address is too short. Please provide a complete address.";
    addressError.classList.remove("hidden");
    isValid = false;
  } else {
    addressError.classList.add("hidden");
  }

  return isValid;
}

contactForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!validateForm()) return;

  submitBtn.disabled = true;
  submitSpinner.classList.remove("hidden");
  submitBtnText.textContent = "Saving to DB...";

  try {
    await saveContactRecord(inputName.value, inputPhone.value, inputAddress.value);
    contactForm.reset();
    charCount.textContent = "0 characters";
  } catch (error) {
    showToast("Error saving record: " + error.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitSpinner.classList.add("hidden");
    submitBtnText.textContent = "Save to Database";
  }
});

// Dynamic Character counter
inputAddress.addEventListener("input", () => {
  const len = inputAddress.value.length;
  charCount.textContent = `${len} character${len === 1 ? '' : 's'}`;
});

resetFormBtn.addEventListener("click", () => {
  contactForm.reset();
  nameError.classList.add("hidden");
  phoneError.classList.add("hidden");
  addressError.classList.add("hidden");
  charCount.textContent = "0 characters";
});

// Search input listener
searchInput.addEventListener("input", () => {
  renderRecords(getFilteredEntries());
});

// Refresh button listener
refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  refreshBtn.classList.add("opacity-50");
  await loadAllDatabaseRecords();
  showToast("Database refreshed", "info");
  refreshBtn.disabled = false;
  refreshBtn.classList.remove("opacity-50");
});

// ----------------------------------------------------
// Edit Modal Logic
// ----------------------------------------------------
window.openEditModal = function (localId) {
  const record = cachedEntries.find((r) => r.local_id === localId);
  if (!record) return;

  editRecordId.value = record.local_id;
  editName.value = record.name;
  editPhone.value = record.phone;
  editAddress.value = record.address;

  editModal.classList.remove("hidden");
};

function closeEditModal() {
  editModal.classList.add("hidden");
}

cancelEditBtn.addEventListener("click", closeEditModal);

saveEditBtn.addEventListener("click", async () => {
  const id = editRecordId.value;
  const name = editName.value.trim();
  const phone = editPhone.value.trim();
  const address = editAddress.value.trim();

  if (!name || !phone || !address) {
    showToast("All fields are required.", "error");
    return;
  }

  await updateContactRecord(id, { name, phone, address });
  closeEditModal();
});

// ----------------------------------------------------
// Deletion Confirmation
// ----------------------------------------------------
window.confirmDeleteRecord = async function (localId) {
  if (confirm("Are you sure you want to permanently delete this record from the database?")) {
    await deleteContactRecord(localId);
  }
};

// ----------------------------------------------------
// CSV Export Functionality
// ----------------------------------------------------
exportCsvBtn.addEventListener("click", () => {
  if (cachedEntries.length === 0) {
    showToast("No database records to export.", "info");
    return;
  }

  const headers = ["Name", "Phone", "Address", "Date Added"];
  const rows = cachedEntries.map((e) => [
    `"${(e.name || "").replace(/"/g, '""')}"`,
    `"${(e.phone || "").replace(/"/g, '""')}"`,
    `"${(e.address || "").replace(/"/g, '""')}"`,
    `"${e.created_at || ""}"`
  ]);

  const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `directcontacts_export_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showToast(`Exported ${cachedEntries.length} records to CSV`, "success");
});

// ----------------------------------------------------
// Application Bootstrap
// ----------------------------------------------------
window.addEventListener("DOMContentLoaded", async () => {
  try {
    // 1. Initialize local IndexedDB store
    await initIndexedDb();

    // 2. Load stored records immediately for instant display
    await loadAllDatabaseRecords();

    // 3. Authenticate background transparent session (no user login prompted)
    await loadMetaAndSetupAuth();

    // 4. Perform cloud sync once authenticated
    if (authToken) {
      await loadAllDatabaseRecords();
    }
  } catch (err) {
    console.error("Initialization error:", err);
  }
});