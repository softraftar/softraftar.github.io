/**
 * MediCare HMS - Comprehensive Offline Hospital Management System
 * Built with HTML5, CSS3/Tailwind, and ES6+ JavaScript.
 * Runs 100% offline using LocalStorage persistence and browser calculation engines.
 */

// Application Keys
const APP_STORAGE_KEY = 'medicarehms_offline_store_v1';
const APP_CONFIG_KEY = 'medicarehms_config_v1';

// Seed Initial Hospital Data to allow instant realistic offline usage
const DEFAULT_HOSPITAL_DATA = {
  doctors: [
    { id: "DOC-101", name: "Dr. Arthur Vance, MD", specialty: "Cardiology", fee: 120, chamber: "Suite 101", phone: "555-0101", status: "Available" },
    { id: "DOC-102", name: "Dr. Elena Rostova, MD", specialty: "Neurology", fee: 150, chamber: "Suite 104", phone: "555-0102", status: "Available" },
    { id: "DOC-103", name: "Dr. Marcus Reed, FACS", specialty: "General Surgery", fee: 180, chamber: "OR Block 2", phone: "555-0103", status: "In Surgery" },
    { id: "DOC-104", name: "Dr. Maya Lin, MD", specialty: "Pediatrics", fee: 90, chamber: "Suite 205", phone: "555-0104", status: "Available" },
    { id: "DOC-105", name: "Dr. Samuel O'Connor, MD", specialty: "Emergency & Trauma", fee: 110, chamber: "ER Bay 1", phone: "555-0105", status: "Available" }
  ],
  wards: [
    {
      id: "WARD-ICU",
      name: "Intensive Care Unit (ICU)",
      type: "Critical Care",
      daily_rate: 650,
      beds: [
        { id: "ICU-01", number: "ICU-01", status: "Occupied", patient_id: "PAT-001" },
        { id: "ICU-02", number: "ICU-02", status: "Occupied", patient_id: "PAT-004" },
        { id: "ICU-03", number: "ICU-03", status: "Available", patient_id: null },
        { id: "ICU-04", number: "ICU-04", status: "Cleaning", patient_id: null }
      ]
    },
    {
      id: "WARD-GEN-M",
      name: "General Ward (Male)",
      type: "General",
      daily_rate: 150,
      beds: [
        { id: "GEN-M-01", number: "M-101", status: "Occupied", patient_id: "PAT-002" },
        { id: "GEN-M-02", number: "M-102", status: "Available", patient_id: null },
        { id: "GEN-M-03", number: "M-103", status: "Available", patient_id: null },
        { id: "GEN-M-04", number: "M-104", status: "Available", patient_id: null }
      ]
    },
    {
      id: "WARD-GEN-F",
      name: "General Ward (Female)",
      type: "General",
      daily_rate: 150,
      beds: [
        { id: "GEN-F-01", number: "F-201", status: "Occupied", patient_id: "PAT-003" },
        { id: "GEN-F-02", number: "F-202", status: "Available", patient_id: null },
        { id: "GEN-F-03", number: "F-203", status: "Available", patient_id: null },
        { id: "GEN-F-04", number: "F-204", status: "Cleaning", patient_id: null }
      ]
    },
    {
      id: "WARD-DELUXE",
      name: "Private Deluxe Suite",
      type: "Private",
      daily_rate: 420,
      beds: [
        { id: "DLX-301", number: "DLX-301", status: "Available", patient_id: null },
        { id: "DLX-302", number: "DLX-302", status: "Available", patient_id: null }
      ]
    }
  ],
  patients: [
    {
      id: "PAT-001",
      name: "Jonathan Myers",
      age: 62,
      gender: "Male",
      blood_group: "O+",
      phone: "+1 555-0143",
      emergency_contact: "Claire Myers (+1 555-0144)",
      admission_type: "IPD",
      bed_id: "ICU-01",
      doctor_id: "DOC-101",
      allergies: "Penicillin",
      notes: "Admitted with acute myocardial infarction. Post-angioplasty monitoring.",
      admission_date: getDaysAgo(3),
      status: "Admitted"
    },
    {
      id: "PAT-002",
      name: "Liam Alexander",
      age: 34,
      gender: "Male",
      blood_group: "A+",
      phone: "+1 555-0182",
      emergency_contact: "Robert Alexander (+1 555-0183)",
      admission_type: "IPD",
      bed_id: "GEN-M-01",
      doctor_id: "DOC-103",
      allergies: "None",
      notes: "Post-op laparoscopic appendectomy day 2. Stable vitals.",
      admission_date: getDaysAgo(2),
      status: "Admitted"
    },
    {
      id: "PAT-003",
      name: "Beatrice Hall",
      age: 28,
      gender: "Female",
      blood_group: "B+",
      phone: "+1 555-0199",
      emergency_contact: "Thomas Hall (+1 555-0198)",
      admission_type: "IPD",
      bed_id: "GEN-F-01",
      doctor_id: "DOC-105",
      allergies: "Sulfa drugs",
      notes: "Severe dehydration secondary to acute gastroenteritis.",
      admission_date: getDaysAgo(1),
      status: "Admitted"
    },
    {
      id: "PAT-004",
      name: "Robert Henderson",
      age: 71,
      gender: "Male",
      blood_group: "AB-",
      phone: "+1 555-0211",
      emergency_contact: "Margaret Henderson (+1 555-0212)",
      admission_type: "IPD",
      bed_id: "ICU-02",
      doctor_id: "DOC-102",
      allergies: "Iodine contrast",
      notes: "Transient ischemic attack evaluation, continuous telemetry.",
      admission_date: getDaysAgo(4),
      status: "Admitted"
    },
    {
      id: "PAT-005",
      name: "Sophia Martinez",
      age: 8,
      gender: "Female",
      blood_group: "O+",
      phone: "+1 555-0245",
      emergency_contact: "Carlos Martinez (+1 555-0246)",
      admission_type: "OPD",
      bed_id: null,
      doctor_id: "DOC-104",
      allergies: "None",
      notes: "Pediatric checkup for recurrent asthma wheezing.",
      admission_date: getTodayStr(),
      status: "Active"
    }
  ],
  appointments: [
    {
      id: "APT-201",
      token: "T-01",
      patient_id: "PAT-005",
      doctor_id: "DOC-104",
      date: getTodayStr(),
      time: "09:30",
      reason: "Pediatric nebulizer assessment",
      status: "IN_CONSULTATION"
    },
    {
      id: "APT-202",
      token: "T-02",
      patient_id: "PAT-003",
      doctor_id: "DOC-101",
      date: getTodayStr(),
      time: "10:15",
      reason: "Cardiology follow-up",
      status: "WAITING"
    },
    {
      id: "APT-203",
      token: "T-03",
      patient_id: "PAT-002",
      doctor_id: "DOC-103",
      date: getTodayStr(),
      time: "11:00",
      reason: "Surgical wound inspection",
      status: "WAITING"
    }
  ],
  pharmacy: [
    { id: "MED-01", name: "Amoxicillin 500mg", generic: "Amoxicillin Trihydrate", category: "Antibiotics", price: 14.50, stock: 120, min_stock: 30, batch: "B-902", expiry: "2026-08-30" },
    { id: "MED-02", name: "Paracetamol 650mg", generic: "Acetaminophen", category: "Analgesics", price: 4.00, stock: 450, min_stock: 50, batch: "B-771", expiry: "2027-01-15" },
    { id: "MED-03", name: "Atorvastatin 20mg", generic: "Atorvastatin Calcium", category: "Cardiovascular", price: 28.00, stock: 75, min_stock: 25, batch: "B-554", expiry: "2026-11-20" },
    { id: "MED-04", name: "Normal Saline 0.9% 500ml", generic: "Sodium Chloride IV", category: "IV Fluids", price: 8.50, stock: 95, min_stock: 20, batch: "B-108", expiry: "2027-04-10" },
    { id: "MED-05", name: "Adrenaline 1mg/ml", generic: "Epinephrine Injection", category: "Emergency & ICU", price: 18.00, stock: 14, min_stock: 20, batch: "B-419", expiry: "2025-12-01" },
    { id: "MED-06", name: "Ceftriaxone 1g Inj", generic: "Ceftriaxone Sodium", category: "Antibiotics", price: 32.00, stock: 48, min_stock: 25, batch: "B-883", expiry: "2026-05-18" }
  ],
  diagnostics: [
    {
      id: "LAB-301",
      test_code: "CBC-01",
      name: "Complete Blood Count (CBC) with Platelets",
      patient_id: "PAT-001",
      category: "Hematology",
      cost: 45.00,
      order_date: getDaysAgo(2),
      status: "Normal",
      findings: "WBC: 7,400/uL, Hemoglobin: 14.1 g/dL, Platelets: 230,000/uL. Normal limits.",
      notes: "Routine post-procedure check"
    },
    {
      id: "LAB-302",
      test_code: "RAD-02",
      name: "Chest X-Ray PA View",
      patient_id: "PAT-004",
      category: "Radiology & X-Ray",
      cost: 65.00,
      order_date: getDaysAgo(1),
      status: "Abnormal",
      findings: "Mild cardiomegaly noted, clear lung parenchyma, no acute consolidation.",
      notes: "Cardiopulmonary clearance"
    },
    {
      id: "LAB-303",
      test_code: "BIO-03",
      name: "Comprehensive Metabolic Panel (CMP)",
      patient_id: "PAT-003",
      category: "Biochemistry",
      cost: 55.00,
      order_date: getTodayStr(),
      status: "Pending",
      findings: "",
      notes: "Electrolyte check for dehydration"
    }
  ],
  invoices: [
    {
      id: "INV-801",
      patient_id: "PAT-002",
      date: getDaysAgo(1),
      consultation_fee: 180,
      bed_days: 2,
      bed_rate: 150,
      bed_charge: 300,
      pharmacy_total: 62.50,
      lab_total: 90.00,
      subtotal: 632.50,
      tax_percent: 5,
      tax_amount: 31.63,
      discount: 30.00,
      net_total: 634.13,
      payment_status: "Paid"
    }
  ]
};

// State Container
let store = { ...DEFAULT_HOSPITAL_DATA };

// Helper Date Utilities
function getTodayStr() {
  const d = new Date();
  return d.toISOString().split('T')[0];
}

function getDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

function calculateDaysDifference(startDateStr) {
  if (!startDateStr) return 1;
  const start = new Date(startDateStr);
  const now = new Date(getTodayStr());
  const diffTime = Math.abs(now - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

// Storage Operations
function loadFromStorage() {
  try {
    const data = localStorage.getItem(APP_STORAGE_KEY);
    if (data) {
      store = JSON.parse(data);
    } else {
      store = DEFAULT_HOSPITAL_DATA;
      saveToStorage();
    }
  } catch (err) {
    console.error("Storage load error:", err);
    store = DEFAULT_HOSPITAL_DATA;
  }
}

function saveToStorage() {
  try {
    localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.error("Storage save error:", err);
    showToast("Error saving data to local storage", "error");
  }
}

// Live Clock in Top/Sidebar
function initClock() {
  const clockEl = document.getElementById('appClock');
  const update = () => {
    if (clockEl) {
      const now = new Date();
      clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + " | " + now.toLocaleDateString();
    }
  };
  update();
  setInterval(update, 1000);
}

// Tab Switching System
function switchTab(tabId) {
  // Update nav buttons
  document.querySelectorAll('.nav-tab').forEach(btn => {
    if (btn.dataset.tab === tabId) {
      btn.classList.add('active-tab');
      btn.classList.remove('text-slate-400');
    } else {
      btn.classList.remove('active-tab');
      btn.classList.add('text-slate-400');
    }
  });

  // Update tab panels
  document.querySelectorAll('.tab-content').forEach(section => {
    section.classList.add('hidden');
  });

  const activeSection = document.getElementById(`tab-${tabId}`);
  if (activeSection) {
    activeSection.classList.remove('hidden');
  }

  // Update header title based on active tab
  const titles = {
    dashboard: { title: "Hospital Command Center", sub: "Real-time patient census, admissions & diagnostics" },
    patients: { title: "Patient Directory & Records", sub: "Comprehensive Inpatient & Outpatient electronic health registry" },
    beds: { title: "Bed Matrix & Ward Capacity", sub: "Live visual bed allocation and room availability" },
    appointments: { title: "OPD Appointments & Queue", sub: "Doctor consultation tokens, triage prioritization & scheduling" },
    doctors: { title: "Medical Specialists & Rosters", sub: "Physician directory, departments and duty scheduling" },
    pharmacy: { title: "Pharmacy & Dispensary", sub: "Point-of-care medication stock control and drug dispensing" },
    diagnostics: { title: "Diagnostics & Pathology", sub: "Clinical lab tests, specimen status and validated results" },
    billing: { title: "Invoicing & Financial Clearance", sub: "Offline deterministic cost calculations, fees & receipts" },
    settings: { title: "System Settings & Portability", sub: "Local storage backup, JSON import/export & facility details" }
  };

  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');
  if (titles[tabId]) {
    pageTitle.textContent = titles[tabId].title;
    pageSubtitle.textContent = titles[tabId].sub;
  }

  // Close mobile sidebar if open
  closeMobileSidebar();

  // Re-render relevant view
  renderCurrentView(tabId);
}

function renderCurrentView(tabId) {
  updateMetricsAndBadges();
  switch (tabId) {
    case 'dashboard':
      renderDashboard();
      break;
    case 'patients':
      renderPatients();
      break;
    case 'beds':
      renderWardsAndBeds();
      break;
    case 'appointments':
      renderAppointments();
      break;
    case 'doctors':
      renderDoctors();
      break;
    case 'pharmacy':
      renderPharmacy();
      break;
    case 'diagnostics':
      renderDiagnostics();
      break;
    case 'billing':
      renderBilling();
      break;
  }
}

// ================= OFFLINE BUSINESS CALCULATIONS =================
// Rule 11 & Deterministic Calculations

/**
 * Calculates bed stay charge locally: days * daily_rate
 */
function calculateBedStayCharge(days, dailyRate) {
  const safeDays = Math.max(0, parseInt(days) || 0);
  const safeRate = Math.max(0, parseFloat(dailyRate) || 0);
  return Number((safeDays * safeRate).toFixed(2));
}

/**
 * Calculates bed occupancy percentage: (occupied / total) * 100
 */
function calculateBedOccupancy() {
  let totalBeds = 0;
  let occupiedBeds = 0;
  let availableBeds = 0;

  store.wards.forEach(ward => {
    ward.beds.forEach(bed => {
      totalBeds++;
      if (bed.status === 'Occupied') occupiedBeds++;
      else if (bed.status === 'Available') availableBeds++;
    });
  });

  const rate = totalBeds > 0 ? ((occupiedBeds / totalBeds) * 100).toFixed(1) : 0;
  return { totalBeds, occupiedBeds, availableBeds, rate: Number(rate) };
}

/**
 * Computes billing subtotal, tax amount, and net total locally in JavaScript
 */
function calculateInvoiceDeterministic(consultationFee, bedCharge, pharmacyTotal, labTotal, taxPercent, discount) {
  const fee = parseFloat(consultationFee) || 0;
  const bed = parseFloat(bedCharge) || 0;
  const pharm = parseFloat(pharmacyTotal) || 0;
  const lab = parseFloat(labTotal) || 0;
  const taxPct = Math.max(0, parseFloat(taxPercent) || 0);
  const disc = Math.max(0, parseFloat(discount) || 0);

  const subtotal = Number((fee + bed + pharm + lab).toFixed(2));
  const taxAmount = Number(((subtotal * taxPct) / 100).toFixed(2));
  const netTotal = Number(Math.max(0, subtotal + taxAmount - disc).toFixed(2));

  return { subtotal, taxAmount, netTotal };
}

// ================= RENDER FUNCTIONS =================

function updateMetricsAndBadges() {
  const { totalBeds, occupiedBeds, availableBeds, rate } = calculateBedOccupancy();
  
  // Update sidebar counter badges
  const navPatientCount = document.getElementById('navPatientCount');
  if (navPatientCount) navPatientCount.textContent = store.patients.length;

  const navBedAvailable = document.getElementById('navBedAvailable');
  if (navBedAvailable) navBedAvailable.textContent = `${availableBeds} Free`;

  const pendingAptsCount = store.appointments.filter(a => a.date === getTodayStr() && a.status === 'WAITING').length;
  const navAptCount = document.getElementById('navAptCount');
  if (navAptCount) navAptCount.textContent = pendingAptsCount;

  // Check low stock
  const lowStockCount = store.pharmacy.filter(m => m.stock <= m.min_stock).length;
  const lowStockBadge = document.getElementById('navLowStockBadge');
  if (lowStockBadge) {
    if (lowStockCount > 0) {
      lowStockBadge.classList.remove('hidden');
      lowStockBadge.textContent = `${lowStockCount} Low`;
    } else {
      lowStockBadge.classList.add('hidden');
    }
  }

  // Dashboard Stats
  const statTotalPatients = document.getElementById('statTotalPatients');
  if (statTotalPatients) statTotalPatients.textContent = store.patients.length;

  const statInpatients = document.getElementById('statInpatients');
  if (statInpatients) {
    const inpatientsCount = store.patients.filter(p => p.admission_type === 'IPD' && p.status === 'Admitted').length;
    statInpatients.textContent = inpatientsCount;
  }

  const statOccupancyRate = document.getElementById('statOccupancyRate');
  if (statOccupancyRate) statOccupancyRate.textContent = `${rate}%`;

  const statBedRatio = document.getElementById('statBedRatio');
  if (statBedRatio) statBedRatio.textContent = `${occupiedBeds}/${totalBeds} Beds`;

  const statOccupancyBar = document.getElementById('statOccupancyBar');
  if (statOccupancyBar) statOccupancyBar.style.width = `${Math.min(100, rate)}%`;

  const statTodayApts = document.getElementById('statTodayApts');
  if (statTodayApts) {
    const todayCount = store.appointments.filter(a => a.date === getTodayStr()).length;
    statTodayApts.textContent = todayCount;
  }

  const statPendingApts = document.getElementById('statPendingApts');
  if (statPendingApts) statPendingApts.textContent = pendingAptsCount;

  // Revenue calculation from invoices
  let totalRevenue = 0;
  let unpaidCount = 0;
  store.invoices.forEach(inv => {
    if (inv.payment_status === 'Paid') {
      totalRevenue += inv.net_total;
    } else {
      unpaidCount++;
    }
  });

  const statTotalRevenue = document.getElementById('statTotalRevenue');
  if (statTotalRevenue) statTotalRevenue.textContent = `$${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const statUnpaidBills = document.getElementById('statUnpaidBills');
  if (statUnpaidBills) statUnpaidBills.textContent = unpaidCount;
}

function renderDashboard() {
  updateMetricsAndBadges();

  // Render ward tags
  const dashWardTags = document.getElementById('dashWardTags');
  if (dashWardTags) {
    dashWardTags.innerHTML = store.wards.map(w => {
      const occ = w.beds.filter(b => b.status === 'Occupied').length;
      return `<span class="px-2 py-1 bg-slate-100 rounded-lg text-[11px] text-slate-700 font-medium">${w.name}: <strong class="text-slate-900">${occ}/${w.beds.length}</strong></span>`;
    }).join('');
  }

  // Render Mini Bed Grid on Dashboard
  const dashBedMiniGrid = document.getElementById('dashBedMiniGrid');
  if (dashBedMiniGrid) {
    let allBeds = [];
    store.wards.forEach(w => {
      w.beds.forEach(b => {
        allBeds.push({ ...b, wardName: w.name, rate: w.daily_rate });
      });
    });

    dashBedMiniGrid.innerHTML = allBeds.slice(0, 12).map(bed => {
      let statusColor = "bg-emerald-500 text-white";
      let statusBorder = "border-emerald-200 bg-emerald-50/50";
      let statusText = "Vacant";

      if (bed.status === 'Occupied') {
        statusColor = "bg-rose-500 text-white";
        statusBorder = "border-rose-200 bg-rose-50/50";
        statusText = "Occupied";
      } else if (bed.status === 'Cleaning') {
        statusColor = "bg-amber-500 text-white";
        statusBorder = "border-amber-200 bg-amber-50/50";
        statusText = "Cleaning";
      }

      return `
        <div class="p-2.5 rounded-xl border ${statusBorder} flex flex-col items-center text-center">
          <div class="w-2.5 h-2.5 rounded-full ${statusColor} mb-1"></div>
          <p class="font-bold text-xs text-slate-800 font-mono">${bed.number}</p>
          <p class="text-[10px] text-slate-500 truncate w-full mt-0.5">${bed.wardName.split(' ')[0]}</p>
          <span class="text-[9px] font-semibold uppercase px-1.5 py-0.2 rounded mt-1 ${bed.status === 'Occupied' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${statusText}</span>
        </div>
      `;
    }).join('');
  }

  // Render Active Queue Table
  const dashQueueTable = document.getElementById('dashQueueTable');
  if (dashQueueTable) {
    const queue = store.appointments.filter(a => a.status === 'WAITING' || a.status === 'IN_CONSULTATION').slice(0, 5);
    if (queue.length === 0) {
      dashQueueTable.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-slate-400">Queue is currently clear. No patients waiting.</td></tr>`;
    } else {
      dashQueueTable.innerHTML = queue.map(apt => {
        const patient = store.patients.find(p => p.id === apt.patient_id) || { name: "Unknown Patient" };
        const doctor = store.doctors.find(d => d.id === apt.doctor_id) || { name: "Attending Dr." };
        const isCurrent = apt.status === 'IN_CONSULTATION';
        
        return `
          <tr class="hover:bg-slate-50/80">
            <td class="py-2.5 font-mono font-bold text-teal-700">${apt.token}</td>
            <td class="py-2.5 font-semibold text-slate-800">${patient.name}</td>
            <td class="py-2.5 text-slate-600">${doctor.name}</td>
            <td class="py-2.5">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isCurrent ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-indigo-50 text-indigo-700'}">
                ${isCurrent ? 'In Consultation' : 'Waiting'}
              </span>
            </td>
            <td class="py-2.5 text-right">
              ${isCurrent ? 
                `<button onclick="updateAppointmentStatus('${apt.id}', 'COMPLETED')" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold">Done</button>` :
                `<button onclick="updateAppointmentStatus('${apt.id}', 'IN_CONSULTATION')" class="px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded text-[11px] font-semibold">Call</button>`
              }
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  // Render Inpatients Table
  const dashInpatientTable = document.getElementById('dashInpatientTable');
  if (dashInpatientTable) {
    const inpatients = store.patients.filter(p => p.admission_type === 'IPD' && p.status === 'Admitted').slice(0, 5);
    if (inpatients.length === 0) {
      dashInpatientTable.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-slate-400">No inpatients currently admitted.</td></tr>`;
    } else {
      dashInpatientTable.innerHTML = inpatients.map(pat => {
        const days = calculateDaysDifference(pat.admission_date);
        return `
          <tr class="hover:bg-slate-50/80">
            <td class="py-2.5 font-mono text-slate-500">${pat.id}</td>
            <td class="py-2.5 font-semibold text-slate-800">${pat.name} (${pat.age}y)</td>
            <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-700">${pat.bed_id || 'Unassigned'}</span></td>
            <td class="py-2.5 font-mono text-slate-600">${days} day${days > 1 ? 's' : ''}</td>
            <td class="py-2.5 text-right">
              <button onclick="prepareDischargeBill('${pat.id}') class="text-teal-600 hover:text-teal-800 font-semibold text-xs">Bill & Discharge</button>
            </td>
          </tr>
        `;
      }).join('');
    }
  }
}

// ---------------- Patients Directory ----------------
function renderPatients() {
  const tbody = document.getElementById('patientsTableBody');
  const search = (document.getElementById('patientSearchInput')?.value || '').toLowerCase();
  const typeFilter = document.getElementById('patientTypeFilter')?.value || 'ALL';

  let filtered = store.patients.filter(pat => {
    const matchesSearch = pat.name.toLowerCase().includes(search) ||
                          pat.id.toLowerCase().includes(search) ||
                          pat.phone.toLowerCase().includes(search) ||
                          pat.blood_group.toLowerCase().includes(search);
    
    let matchesType = true;
    if (typeFilter === 'IPD') matchesType = pat.admission_type === 'IPD' && pat.status === 'Admitted';
    else if (typeFilter === 'OPD') matchesType = pat.admission_type === 'OPD';
    else if (typeFilter === 'DISCHARGED') matchesType = pat.status === 'Discharged';

    return matchesSearch && matchesType;
  });

  const countSummary = document.getElementById('patientListCountSummary');
  if (countSummary) countSummary.textContent = `Showing ${filtered.length} of ${store.patients.length} patients`;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">No patients matching your search criteria.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(pat => {
    const doctor = store.doctors.find(d => d.id === pat.doctor_id);
    const isIPD = pat.admission_type === 'IPD';
    const isDischarged = pat.status === 'Discharged';

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-5 py-3.5">
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs uppercase">
              ${pat.name.slice(0, 2)}
            </div>
            <div>
              <p class="font-bold text-slate-900">${pat.name}</p>
              <p class="text-xs text-slate-400 font-mono">${pat.id} &bull; ${pat.age} yrs &bull; ${pat.gender}</p>
            </div>
          </div>
        </td>
        <td class="px-4 py-3.5">
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${isIPD ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-teal-50 text-teal-700 border border-teal-200'}">
            ${isIPD ? 'Inpatient (IPD)' : 'Outpatient (OPD)'}
          </span>
          ${pat.bed_id ? `<p class="text-xs text-slate-500 mt-1 font-mono">Bed: <strong class="text-slate-800">${pat.bed_id}</strong></p>` : ''}
        </td>
        <td class="px-4 py-3.5">
          <p class="text-xs text-slate-700 font-medium">${pat.phone}</p>
          <p class="text-[11px] text-slate-400">${pat.emergency_contact || 'No emergency contact'}</p>
        </td>
        <td class="px-4 py-3.5">
          <span class="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 rounded text-xs font-bold font-mono">${pat.blood_group}</span>
          ${pat.allergies && pat.allergies !== 'None' ? `<p class="text-[11px] text-amber-700 mt-1 font-medium truncate max-w-[140px]" title="${pat.allergies}">⚠️ ${pat.allergies}</p>` : ''}
        </td>
        <td class="px-4 py-3.5">
          <p class="text-xs font-medium text-slate-800">${doctor ? doctor.name : 'Unassigned'}</p>
          <p class="text-[11px] text-slate-500">${doctor ? doctor.specialty : ''}</p>
        </td>
        <td class="px-4 py-3.5">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${isDischarged ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
            ${pat.status}
          </span>
        </td>
        <td class="px-5 py-3.5 text-right space-x-1">
          ${isIPD && !isDischarged ? `
            <button onclick="prepareDischargeBill('${pat.id}')" title="Discharge and generate final bill" class="p-1.5 text-teal-600 hover:text-teal-800 hover:bg-teal-50 rounded-lg transition-all">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
            </button>
          ` : ''}
          <button onclick="editPatient('${pat.id}')" title="Edit patient details" class="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-all">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
          </button>
          <button onclick="deletePatient('${pat.id}')" title="Delete patient" class="p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ---------------- Wards & Bed Matrix ----------------
function renderWardsAndBeds() {
  const summaryGrid = document.getElementById('wardSummaryGrid');
  const visualContainer = document.getElementById('wardsVisualContainer');

  // Render ward quick cards
  if (summaryGrid) {
    summaryGrid.innerHTML = store.wards.map(ward => {
      const occupied = ward.beds.filter(b => b.status === 'Occupied').length;
      const total = ward.beds.length;
      const pct = total > 0 ? Math.round((occupied / total) * 100) : 0;

      return `
        <div class="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-500 uppercase">${ward.type}</span>
              <span class="text-xs font-mono font-bold text-teal-600">$${ward.daily_rate}/day</span>
            </div>
            <h4 class="font-bold text-slate-800 text-sm mt-1">${ward.name}</h4>
          </div>
          <div class="mt-4">
            <div class="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Occupancy</span>
              <span class="font-bold text-slate-800 font-mono">${occupied} / ${total} Beds</span>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div class="h-1.5 bg-teal-600 rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render full ward interactive beds
  if (visualContainer) {
    visualContainer.innerHTML = store.wards.map(ward => {
      return `
        <div class="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h4 class="font-bold text-slate-900 text-base">${ward.name}</h4>
              <p class="text-xs text-slate-500">Tier: ${ward.type} &bull; Daily Stay Rate: <span class="font-mono font-bold text-slate-700">$${ward.daily_rate}</span></p>
            </div>
            <span class="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-xs font-semibold font-mono self-start sm:self-auto">
              ${ward.beds.filter(b => b.status === 'Available').length} Beds Free
            </span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            ${ward.beds.map(bed => {
              const patient = bed.patient_id ? store.patients.find(p => p.id === bed.patient_id) : null;
              
              let borderClass = "border-emerald-200 bg-emerald-50/30";
              let badgeClass = "bg-emerald-100 text-emerald-800";
              let iconColor = "text-emerald-600";

              if (bed.status === 'Occupied') {
                borderClass = "border-rose-200 bg-rose-50/30";
                badgeClass = "bg-rose-100 text-rose-800";
                iconColor = "text-rose-600";
              } else if (bed.status === 'Cleaning') {
                borderClass = "border-amber-200 bg-amber-50/30";
                badgeClass = "bg-amber-100 text-amber-800";
                iconColor = "text-amber-600";
              }

              return `
                <div class="bed-card p-3 rounded-xl border ${borderClass} flex flex-col justify-between">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-mono font-bold text-slate-800">${bed.number}</span>
                    <span class="w-2 h-2 rounded-full ${bed.status === 'Available' ? 'bg-emerald-500' : bed.status === 'Occupied' ? 'bg-rose-500' : 'bg-amber-500'}"></span>
                  </div>

                  <div class="my-2.5">
                    ${bed.status === 'Occupied' && patient ? `
                      <p class="font-bold text-xs text-slate-900 truncate" title="${patient.name}">${patient.name}</p>
                      <p class="text-[10px] text-slate-500 font-mono">${patient.id} &bull; ${patient.blood_group}</p>
                    ` : `
                      <p class="text-xs text-slate-400 italic">${bed.status === 'Cleaning' ? 'Sanitizing Bed' : 'Vacant Bed'}</p>
                    `}
                  </div>

                  <div class="pt-2 border-t border-slate-100/80 flex items-center justify-between">
                    <select onchange="updateBedStatus('${ward.id}', '${bed.id}', this.value)" class="text-[10px] bg-white border border-slate-200 rounded px-1.5 py-0.5 font-medium text-slate-700">
                      <option value="Available" ${bed.status === 'Available' ? 'selected' : ''}>Available</option>
                      <option value="Occupied" ${bed.status === 'Occupied' ? 'selected' : ''}>Occupied</option>
                      <option value="Cleaning" ${bed.status === 'Cleaning' ? 'selected' : ''}>Cleaning</option>
                    </select>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');
  }
}

// ---------------- Appointments ----------------
function renderAppointments() {
  const tbody = document.getElementById('appointmentsTableBody');
  const dateFilter = document.getElementById('appointmentDateFilter')?.value;
  const docFilter = document.getElementById('appointmentDoctorFilter')?.value || 'ALL';
  const statusFilter = document.getElementById('appointmentStatusFilter')?.value || 'ALL';

  // Populate doctor filter options
  const doctorSelect = document.getElementById('appointmentDoctorFilter');
  if (doctorSelect && doctorSelect.children.length <= 1) {
    store.doctors.forEach(doc => {
      const opt = document.createElement('option');
      opt.value = doc.id;
      opt.textContent = `${doc.name} (${doc.specialty})`;
      doctorSelect.appendChild(opt);
    });
  }

  let filtered = store.appointments.filter(apt => {
    let matchDate = true;
    if (dateFilter) matchDate = apt.date === dateFilter;

    let matchDoc = true;
    if (docFilter !== 'ALL') matchDoc = apt.doctor_id === docFilter;

    let matchStatus = true;
    if (statusFilter !== 'ALL') matchStatus = apt.status === statusFilter;

    return matchDate && matchDoc && matchStatus;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">No appointments scheduled for selected filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(apt => {
    const patient = store.patients.find(p => p.id === apt.patient_id) || { name: "Unknown", phone: "N/A", age: "-" };
    const doctor = store.doctors.find(d => d.id === apt.doctor_id) || { name: "General Duty", chamber: "ER" };

    let statusBadge = "bg-amber-100 text-amber-800";
    if (apt.status === 'IN_CONSULTATION') statusBadge = "bg-indigo-100 text-indigo-800 animate-pulse";
    else if (apt.status === 'COMPLETED') statusBadge = "bg-emerald-100 text-emerald-800";
    else if (apt.status === 'CANCELLED') statusBadge = "bg-slate-100 text-slate-600";

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-5 py-3.5">
          <span class="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-xs">${apt.token}</span>
        </td>
        <td class="px-4 py-3.5">
          <p class="font-bold text-slate-900">${patient.name}</p>
          <p class="text-xs text-slate-500">${patient.phone} &bull; ${patient.age}y</p>
        </td>
        <td class="px-4 py-3.5">
          <p class="font-medium text-slate-800">${doctor.name}</p>
          <p class="text-xs text-slate-500">${doctor.chamber}</p>
        </td>
        <td class="px-4 py-3.5">
          <p class="text-xs font-semibold text-slate-800 font-mono">${apt.date}</p>
          <p class="text-[11px] text-slate-500 font-mono">${apt.time}</p>
        </td>
        <td class="px-4 py-3.5 text-xs text-slate-600 max-w-xs truncate" title="${apt.reason}">
          ${apt.reason || 'General Health Consultation'}
        </td>
        <td class="px-4 py-3.5">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${statusBadge}">
            ${apt.status.replace('_', ' ')}
          </span>
        </td>
        <td class="px-5 py-3.5 text-right space-x-1">
          <select onchange="updateAppointmentStatus('${apt.id}', this.value)" class="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-medium text-slate-700">
            <option value="WAITING" ${apt.status === 'WAITING' ? 'selected' : ''}>Waiting</option>
            <option value="IN_CONSULTATION" ${apt.status === 'IN_CONSULTATION' ? 'selected' : ''}>In Consultation</option>
            <option value="COMPLETED" ${apt.status === 'COMPLETED' ? 'selected' : ''}>Completed</option>
            <option value="CANCELLED" ${apt.status === 'CANCELLED' ? 'selected' : ''}>Cancelled</option>
          </select>
        </td>
      </tr>
    `;
  }).join('');
}

// ---------------- Doctors ----------------
function renderDoctors() {
  const container = document.getElementById('doctorsGrid');
  if (!container) return;

  container.innerHTML = store.doctors.map(doc => {
    let statusBg = "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (doc.status === 'In Surgery') statusBg = "bg-amber-50 text-amber-700 border-amber-200";
    else if (doc.status === 'On Leave') statusBg = "bg-slate-100 text-slate-600 border-slate-200";

    return `
      <div class="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-teal-600 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200/60">${doc.specialty}</span>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBg}">${doc.status}</span>
          </div>

          <div class="mt-4 flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 text-white flex items-center justify-center font-bold text-base shadow-sm">
              ${doc.name.replace('Dr. ', '').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h4 class="font-bold text-slate-900 text-sm">${doc.name}</h4>
              <p class="text-xs text-slate-500">Chamber: ${doc.chamber || 'Clinic A'}</p>
            </div>
          </div>

          <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span class="text-slate-500">Consultation Fee</span>
            <span class="font-mono font-bold text-slate-900 text-sm">$${doc.fee}.00</span>
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
          <button onclick="quickBookDoctor('${doc.id}')" class="w-full py-2 bg-slate-50 hover:bg-teal-50 hover:text-teal-700 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all">
            Schedule OPD Token
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// ---------------- Pharmacy ----------------
function renderPharmacy() {
  const tbody = document.getElementById('pharmacyTableBody');
  const search = (document.getElementById('pharmacySearchInput')?.value || '').toLowerCase();
  const catFilter = document.getElementById('pharmacyCategoryFilter')?.value || 'ALL';

  let filtered = store.pharmacy.filter(m => {
    const matchesSearch = m.name.toLowerCase().includes(search) || m.generic.toLowerCase().includes(search);
    const matchesCat = catFilter === 'ALL' || m.category === catFilter;
    return matchesSearch && matchesCat;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">No drugs found in inventory.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(m => {
    const isLow = m.stock <= m.min_stock;

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-5 py-3.5">
          <p class="font-bold text-slate-900">${m.name}</p>
          <p class="text-xs text-slate-400 italic">${m.generic || 'Generic Formula'}</p>
        </td>
        <td class="px-4 py-3.5 text-xs text-slate-600 font-medium">${m.category}</td>
        <td class="px-4 py-3.5">
          <p class="text-xs font-mono text-slate-800 font-semibold">${m.batch || 'BCH-00'}</p>
          <p class="text-[11px] text-slate-400 font-mono">Exp: ${m.expiry || 'N/A'}</p>
        </td>
        <td class="px-4 py-3.5 font-mono font-bold text-slate-800 text-xs">$${m.price.toFixed(2)}</td>
        <td class="px-4 py-3.5">
          <span class="font-mono font-bold text-sm ${isLow ? 'text-amber-600' : 'text-slate-800'}">${m.stock}</span>
          <span class="text-xs text-slate-400">units</span>
        </td>
        <td class="px-4 py-3.5">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${isLow ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-emerald-50 text-emerald-700'}">
            ${isLow ? 'Low Stock Alert' : 'In Stock'}
          </span>
        </td>
        <td class="px-5 py-3.5 text-right space-x-1">
          <button onclick="quickRestockMedicine('${m.id}')" title="Quick restock +50" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold">
            + Restock
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ---------------- Diagnostics ----------------
function renderDiagnostics() {
  const tbody = document.getElementById('labTestsTableBody');
  if (!tbody) return;

  if (store.diagnostics.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">No laboratory test orders recorded.</td></tr>`;
    return;
  }

  tbody.innerHTML = store.diagnostics.map(t => {
    const patient = store.patients.find(p => p.id === t.patient_id) || { name: "Unknown", id: "N/A" };

    let statusBadge = "bg-amber-100 text-amber-800";
    if (t.status === 'Normal') statusBadge = "bg-emerald-100 text-emerald-800";
    else if (t.status === 'Abnormal') statusBadge = "bg-rose-100 text-rose-800 font-bold";
    else if (t.status === 'Critical') statusBadge = "bg-red-600 text-white animate-pulse font-bold";

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-5 py-3.5">
          <p class="font-bold text-slate-900">${t.name}</p>
          <span class="text-xs font-mono text-teal-600">${t.test_code || t.id}</span>
        </td>
        <td class="px-4 py-3.5">
          <p class="font-medium text-slate-800">${patient.name}</p>
          <p class="text-xs text-slate-400 font-mono">${patient.id}</p>
        </td>
        <td class="px-4 py-3.5 text-xs text-slate-600 font-medium">${t.category}</td>
        <td class="px-4 py-3.5 text-xs font-mono text-slate-600">${t.order_date}</td>
        <td class="px-4 py-3.5 font-mono font-bold text-slate-800 text-xs">$${t.cost.toFixed(2)}</td>
        <td class="px-4 py-3.5">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusBadge}">
            ${t.status}
          </span>
          ${t.findings ? `<p class="text-[11px] text-slate-500 mt-1 max-w-xs truncate" title="${t.findings}">${t.findings}</p>` : ''}
        </td>
        <td class="px-5 py-3.5 text-right space-x-1">
          <button onclick="openLabResultModal('${t.id}')" class="px-3 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg text-xs font-semibold">
            ${t.findings ? 'Edit Result' : 'Enter Result'}
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ---------------- Billing & Invoices ----------------
function renderBilling() {
  const tbody = document.getElementById('invoicesTableBody');
  if (!tbody) return;

  if (store.invoices.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400">No invoices recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = store.invoices.map(inv => {
    const patient = store.patients.find(p => p.id === inv.patient_id) || { name: "Unknown Patient" };

    let payBadge = "bg-emerald-100 text-emerald-800";
    if (inv.payment_status === 'Unpaid') payBadge = "bg-rose-100 text-rose-800";
    else if (inv.payment_status === 'Partial') payBadge = "bg-amber-100 text-amber-800";

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="px-5 py-3.5 font-mono font-bold text-teal-700">${inv.id}</td>
        <td class="px-4 py-3.5">
          <p class="font-bold text-slate-900">${patient.name}</p>
          <p class="text-xs text-slate-400 font-mono">${patient.id}</p>
        </td>
        <td class="px-4 py-3.5 font-mono text-xs text-slate-600">${inv.date}</td>
        <td class="px-4 py-3.5 font-mono text-xs text-slate-800">$${inv.subtotal.toFixed(2)}</td>
        <td class="px-4 py-3.5 text-xs text-slate-500 font-mono">
          Tax: ${inv.tax_percent}% | Disc: $${inv.discount.toFixed(2)}
        </td>
        <td class="px-4 py-3.5 font-mono font-bold text-sm text-slate-900">$${inv.net_total.toFixed(2)}</td>
        <td class="px-4 py-3.5">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${payBadge}">
            ${inv.payment_status}
          </span>
        </td>
        <td class="px-5 py-3.5 text-right space-x-1">
          <button onclick="viewPrintableInvoice('${inv.id}')" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold">
            Print / Receipt
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ================= ACTION HANDLERS & MODAL MANAGERS =================

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('hidden');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('hidden');
}

// Patient Modal Handlers
function openPatientModal(preselectedType = 'OPD') {
  document.getElementById('patientForm').reset();
  document.getElementById('patientFormId').value = '';
  document.getElementById('patientModalTitle').textContent = "Register New Patient";
  document.getElementById('patientAdmissionType').value = preselectedType;
  
  populateDoctorDropdowns();
  populateAvailableBedsDropdown();
  handleAdmissionTypeChange();

  openModal('patientModal');
}

function handleAdmissionTypeChange() {
  const type = document.getElementById('patientAdmissionType').value;
  const bedGroup = document.getElementById('patientBedSelectionGroup');
  if (type === 'IPD') {
    bedGroup.classList.remove('hidden');
    populateAvailableBedsDropdown();
  } else {
    bedGroup.classList.add('hidden');
  }
}

function populateAvailableBedsDropdown(selectedBedId = null) {
  const bedSelect = document.getElementById('patientAssignedBed');
  if (!bedSelect) return;
  bedSelect.innerHTML = '';

  let count = 0;
  store.wards.forEach(ward => {
    ward.beds.forEach(bed => {
      if (bed.status === 'Available' || bed.id === selectedBedId) {
        count++;
        const opt = document.createElement('option');
        opt.value = bed.id;
        opt.textContent = `${bed.number} (${ward.name} - $${ward.daily_rate}/day)`;
        if (bed.id === selectedBedId) opt.selected = true;
        bedSelect.appendChild(opt);
      }
    });
  });

  if (count === 0) {
    const opt = document.createElement('option');
    opt.value = "";
    opt.textContent = "No beds available in any ward";
    bedSelect.appendChild(opt);
  }
}

function populateDoctorDropdowns() {
  const selects = ['patientAttendingDoctor', 'aptDoctorSelect'];
  selects.forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = '';
    store.doctors.forEach(doc => {
      const opt = document.createElement('option');
      opt.value = doc.id;
      opt.textContent = `${doc.name} - ${doc.specialty} ($${doc.fee})`;
      sel.appendChild(opt);
    });
  });
}

function populatePatientDropdowns() {
  const selects = ['aptPatientSelect', 'dispensePatientSelect', 'labPatientSelect', 'invPatientSelect'];
  selects.forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = '<option value="">-- Select Patient --</option>';
    store.patients.forEach(pat => {
      const opt = document.createElement('option');
      opt.value = pat.id;
      opt.textContent = `${pat.name} (${pat.id}) - ${pat.admission_type}`;
      sel.appendChild(opt);
    });
  });
}

function handleSavePatient(e) {
  e.preventDefault();

  const idField = document.getElementById('patientFormId').value;
  const name = document.getElementById('patientName').value.trim();
  const age = parseInt(document.getElementById('patientAge').value) || 0;
  const gender = document.getElementById('patientGender').value;
  const blood_group = document.getElementById('patientBloodGroup').value;
  const phone = document.getElementById('patientPhone').value.trim();
  const emergency_contact = document.getElementById('patientEmergencyContact').value.trim();
  const admission_type = document.getElementById('patientAdmissionType').value;
  const doctor_id = document.getElementById('patientAttendingDoctor').value;
  const allergies = document.getElementById('patientAllergies').value.trim();
  const notes = document.getElementById('patientNotes').value.trim();

  let assignedBed = null;
  if (admission_type === 'IPD') {
    assignedBed = document.getElementById('patientAssignedBed').value;
  }

  if (idField) {
    // Update existing
    const pat = store.patients.find(p => p.id === idField);
    if (pat) {
      // If bed changed, release old bed
      if (pat.bed_id && pat.bed_id !== assignedBed) {
        releaseBed(pat.bed_id);
      }
      pat.name = name;
      pat.age = age;
      pat.gender = gender;
      pat.blood_group = blood_group;
      pat.phone = phone;
      pat.emergency_contact = emergency_contact;
      pat.admission_type = admission_type;
      pat.bed_id = assignedBed;
      pat.doctor_id = doctor_id;
      pat.allergies = allergies;
      pat.notes = notes;

      if (assignedBed) {
        occupyBed(assignedBed, pat.id);
      }
      showToast(`Updated record for ${pat.name}`);
    }
  } else {
    // Create new
    const newId = `PAT-${String(store.patients.length + 1).padStart(3, '0')}`;
    const newPat = {
      id: newId,
      name,
      age,
      gender,
      blood_group,
      phone,
      emergency_contact,
      admission_type,
      bed_id: assignedBed,
      doctor_id,
      allergies,
      notes,
      admission_date: getTodayStr(),
      status: admission_type === 'IPD' ? 'Admitted' : 'Active'
    };

    store.patients.unshift(newPat);

    if (assignedBed) {
      occupyBed(assignedBed, newId);
    }
    showToast(`Patient ${name} registered successfully as ${newId}`);
  }

  saveToStorage();
  closeModal('patientModal');
  renderCurrentView('patients');
}

function editPatient(id) {
  const pat = store.patients.find(p => p.id === id);
  if (!pat) return;

  populateDoctorDropdowns();
  populateAvailableBedsDropdown(pat.bed_id);

  document.getElementById('patientFormId').value = pat.id;
  document.getElementById('patientModalTitle').textContent = `Edit Patient: ${pat.name}`;
  document.getElementById('patientName').value = pat.name;
  document.getElementById('patientAge').value = pat.age;
  document.getElementById('patientGender').value = pat.gender;
  document.getElementById('patientBloodGroup').value = pat.blood_group;
  document.getElementById('patientPhone').value = pat.phone;
  document.getElementById('patientEmergencyContact').value = pat.emergency_contact || '';
  document.getElementById('patientAdmissionType').value = pat.admission_type;
  document.getElementById('patientAttendingDoctor').value = pat.doctor_id || '';
  document.getElementById('patientAllergies').value = pat.allergies || '';
  document.getElementById('patientNotes').value = pat.notes || '';

  handleAdmissionTypeChange();
  if (pat.bed_id) {
    document.getElementById('patientAssignedBed').value = pat.bed_id;
  }

  openModal('patientModal');
}

function deletePatient(id) {
  if (!confirm("Are you sure you want to delete this patient record? Associated beds will be released.")) return;

  const pat = store.patients.find(p => p.id === id);
  if (pat && pat.bed_id) {
    releaseBed(pat.bed_id);
  }

  store.patients = store.patients.filter(p => p.id !== id);
  saveToStorage();
  showToast("Patient record removed");
  renderCurrentView('patients');
}

// Bed State Helpers
function occupyBed(bedId, patientId) {
  store.wards.forEach(w => {
    w.beds.forEach(b => {
      if (b.id === bedId) {
        b.status = 'Occupied';
        b.patient_id = patientId;
      }
    });
  });
}

function releaseBed(bedId) {
  store.wards.forEach(w => {
    w.beds.forEach(b => {
      if (b.id === bedId) {
        b.status = 'Available';
        b.patient_id = null;
      }
    });
  });
}

function updateBedStatus(wardId, bedId, newStatus) {
  const ward = store.wards.find(w => w.id === wardId);
  if (!ward) return;
  const bed = ward.beds.find(b => b.id === bedId);
  if (!bed) return;

  bed.status = newStatus;
  if (newStatus !== 'Occupied') {
    bed.patient_id = null;
  }
  saveToStorage();
  showToast(`Bed ${bed.number} status updated to ${newStatus}`);
  renderCurrentView('beds');
}

// Appointment Handlers
function openAppointmentModal() {
  populatePatientDropdowns();
  populateDoctorDropdowns();
  document.getElementById('appointmentForm').reset();
  document.getElementById('aptDate').value = getTodayStr();
  openModal('appointmentModal');
}

function handleSaveAppointment(e) {
  e.preventDefault();
  const patient_id = document.getElementById('aptPatientSelect').value;
  const doctor_id = document.getElementById('aptDoctorSelect').value;
  const date = document.getElementById('aptDate').value;
  const time = document.getElementById('aptTime').value;
  const reason = document.getElementById('aptReason').value.trim();

  const nextTokenNum = store.appointments.filter(a => a.date === date).length + 1;
  const token = `T-${String(nextTokenNum).padStart(2, '0')}`;
  const newId = `APT-${Date.now().toString().slice(-4)}`;

  const newApt = {
    id: newId,
    token,
    patient_id,
    doctor_id,
    date,
    time,
    reason,
    status: "WAITING"
  };

  store.appointments.push(newApt);
  saveToStorage();
  closeModal('appointmentModal');
  showToast(`Token ${token} issued for appointment`);
  renderCurrentView('appointments');
}

function updateAppointmentStatus(aptId, newStatus) {
  const apt = store.appointments.find(a => a.id === aptId);
  if (!apt) return;
  apt.status = newStatus;
  saveToStorage();
  showToast(`Appointment ${apt.token} updated to ${newStatus}`);
  updateMetricsAndBadges();
  renderCurrentView('appointments');
}

function quickBookDoctor(docId) {
  openAppointmentModal();
  const docSelect = document.getElementById('aptDoctorSelect');
  if (docSelect) docSelect.value = docId;
}

// Doctor Handlers
function openDoctorModal() {
  document.getElementById('doctorForm').reset();
  openModal('doctorModal');
}

function handleSaveDoctor(e) {
  e.preventDefault();
  const name = document.getElementById('docName').value.trim();
  const specialty = document.getElementById('docSpecialty').value;
  const fee = parseFloat(document.getElementById('docFee').value) || 0;
  const chamber = document.getElementById('docChamber').value.trim();
  const status = document.getElementById('docStatus').value;

  const newDoc = {
    id: `DOC-${store.doctors.length + 101}`,
    name,
    specialty,
    fee,
    chamber,
    phone: "555-0199",
    status
  };

  store.doctors.push(newDoc);
  saveToStorage();
  closeModal('doctorModal');
  showToast(`Doctor ${name} added to roster`);
  renderCurrentView('doctors');
}

// Pharmacy Handlers
function openMedicineModal() {
  document.getElementById('medicineForm').reset();
  openModal('medicineModal');
}

function handleSaveMedicine(e) {
  e.preventDefault();
  const name = document.getElementById('medName').value.trim();
  const generic = document.getElementById('medGeneric').value.trim();
  const category = document.getElementById('medCategory').value;
  const price = parseFloat(document.getElementById('medPrice').value) || 0;
  const stock = parseInt(document.getElementById('medStock').value) || 0;
  const min_stock = parseInt(document.getElementById('medMinStock').value) || 20;
  const batch = document.getElementById('medBatch').value.trim();
  const expiry = document.getElementById('medExpiry').value;

  const newMed = {
    id: `MED-${String(store.pharmacy.length + 1).padStart(2, '0')}`,
    name,
    generic,
    category,
    price,
    stock,
    min_stock,
    batch,
    expiry
  };

  store.pharmacy.push(newMed);
  saveToStorage();
  closeModal('medicineModal');
  showToast(`Added ${name} to Pharmacy stock`);
  renderCurrentView('pharmacy');
}

function quickRestockMedicine(medId) {
  const med = store.pharmacy.find(m => m.id === medId);
  if (!med) return;
  med.stock += 50;
  saveToStorage();
  showToast(`Restocked ${med.name} (+50 units)`);
  renderCurrentView('pharmacy');
}

function openDispenseModal() {
  populatePatientDropdowns();
  const medSelect = document.getElementById('dispenseMedSelect');
  if (medSelect) {
    medSelect.innerHTML = '<option value="">-- Choose Medicine --</option>';
    store.pharmacy.forEach(med => {
      const opt = document.createElement('option');
      opt.value = med.id;
      opt.textContent = `${med.name} (Stock: ${med.stock} - $${med.price.toFixed(2)})`;
      medSelect.appendChild(opt);
    });
  }
  document.getElementById('dispenseQty').value = 1;
  calculateDispenseTotal();
  openModal('dispenseModal');
}

function calculateDispenseTotal() {
  const medId = document.getElementById('dispenseMedSelect')?.value;
  const qty = parseInt(document.getElementById('dispenseQty')?.value) || 0;
  const totalDisplay = document.getElementById('dispenseTotalDisplay');

  const med = store.pharmacy.find(m => m.id === medId);
  if (med && qty > 0) {
    const total = (med.price * qty).toFixed(2);
    if (totalDisplay) totalDisplay.textContent = `$${total}`;
  } else {
    if (totalDisplay) totalDisplay.textContent = `$0.00`;
  }
}

function handleDispenseMedicine(e) {
  e.preventDefault();
  const patientId = document.getElementById('dispensePatientSelect').value;
  const medId = document.getElementById('dispenseMedSelect').value;
  const qty = parseInt(document.getElementById('dispenseQty').value) || 0;

  const med = store.pharmacy.find(m => m.id === medId);
  if (!med) return;

  if (med.stock < qty) {
    alert(`Insufficient stock! Only ${med.stock} units available.`);
    return;
  }

  // Deduct inventory stock deterministically
  med.stock -= qty;

  saveToStorage();
  closeModal('dispenseModal');
  showToast(`Dispensed ${qty}x ${med.name} successfully`);
  renderCurrentView('pharmacy');
}

// Lab / Diagnostics Handlers
function openLabTestModal() {
  populatePatientDropdowns();
  document.getElementById('labForm').reset();
  openModal('labModal');
}

function handleSaveLabTest(e) {
  e.preventDefault();
  const patient_id = document.getElementById('labPatientSelect').value;
  const name = document.getElementById('labTestName').value.trim();
  const category = document.getElementById('labCategory').value;
  const cost = parseFloat(document.getElementById('labCost').value) || 0;
  const notes = document.getElementById('labNotes').value.trim();

  const newTest = {
    id: `LAB-${Date.now().toString().slice(-4)}`,
    test_code: `TEST-${String(store.diagnostics.length + 1).padStart(2, '0')}`,
    name,
    patient_id,
    category,
    cost,
    order_date: getTodayStr(),
    status: "Pending",
    findings: "",
    notes
  };

  store.diagnostics.unshift(newTest);
  saveToStorage();
  closeModal('labModal');
  showToast(`Ordered lab test: ${name}`);
  renderCurrentView('diagnostics');
}

function openLabResultModal(testId) {
  const test = store.diagnostics.find(t => t.id === testId);
  if (!test) return;

  const patient = store.patients.find(p => p.id === test.patient_id) || { name: "Patient" };
  document.getElementById('labResultTestId').value = test.id;
  document.getElementById('labResultTestTitle').textContent = test.name;
  document.getElementById('labResultPatientTitle').textContent = `Patient: ${patient.name} (${patient.id})`;
  document.getElementById('labResultFindings').value = test.findings || '';
  document.getElementById('labResultStatus').value = test.status === 'Pending' ? 'Normal' : test.status;

  openModal('labResultModal');
}

function handleSaveLabResult(e) {
  e.preventDefault();
  const testId = document.getElementById('labResultTestId').value;
  const findings = document.getElementById('labResultFindings').value.trim();
  const status = document.getElementById('labResultStatus').value;

  const test = store.diagnostics.find(t => t.id === testId);
  if (test) {
    test.findings = findings;
    test.status = status;
    saveToStorage();
    showToast(`Committed diagnostic results for ${test.name}`);
    closeModal('labResultModal');
    renderCurrentView('diagnostics');
  }
}

// ---------------- Billing & Invoicing Engine ----------------
function openInvoiceModal(prefillPatientId = null) {
  populatePatientDropdowns();
  document.getElementById('invoiceForm').reset();
  document.getElementById('invDate').value = getTodayStr();

  if (prefillPatientId) {
    document.getElementById('invPatientSelect').value = prefillPatientId;
    populateBillingFromPatient();
  } else {
    calculateInvoiceTotal();
  }

  openModal('invoiceModal');
}

function prepareDischargeBill(patientId) {
  switchTab('billing');
  openInvoiceModal(patientId);
  const dischargeCheck = document.getElementById('invDischargeCheck');
  if (dischargeCheck) dischargeCheck.checked = true;
}

function populateBillingFromPatient() {
  const patientId = document.getElementById('invPatientSelect')?.value;
  if (!patientId) return;

  const patient = store.patients.find(p => p.id === patientId);
  if (!patient) return;

  // 1. Consultation fee from assigned doctor
  let docFee = 0;
  if (patient.doctor_id) {
    const doc = store.doctors.find(d => d.id === patient.doctor_id);
    if (doc) docFee = doc.fee;
  }
  document.getElementById('invDocFee').value = docFee;

  // 2. Bed charges calculation if IPD
  let bedDays = 0;
  let bedRate = 0;
  if (patient.admission_type === 'IPD' && patient.bed_id) {
    bedDays = calculateDaysDifference(patient.admission_date);
    // Find bed daily rate
    store.wards.forEach(w => {
      const b = w.beds.find(bed => bed.id === patient.bed_id);
      if (b) bedRate = w.daily_rate;
    });
  }
  document.getElementById('invBedDays').value = bedDays;
  document.getElementById('invBedRate').value = bedRate;

  // 3. Diagnostic lab tests ordered for patient
  let labTotal = 0;
  store.diagnostics.forEach(t => {
    if (t.patient_id === patientId) labTotal += t.cost;
  });
  document.getElementById('invLabTotal').value = labTotal;

  // Recalculate
  calculateBedStayAndTotal();
}

function calculateBedStayAndTotal() {
  const days = document.getElementById('invBedDays').value;
  const rate = document.getElementById('invBedRate').value;
  const stayCharge = calculateBedStayCharge(days, rate);

  const displayEl = document.getElementById('invBedStayCalculated');
  if (displayEl) displayEl.textContent = `$${stayCharge.toFixed(2)}`;

  calculateInvoiceTotal();
}

function calculateInvoiceTotal() {
  const docFee = document.getElementById('invDocFee')?.value || 0;
  const days = document.getElementById('invBedDays')?.value || 0;
  const rate = document.getElementById('invBedRate')?.value || 0;
  const bedCharge = calculateBedStayCharge(days, rate);
  const pharmTotal = document.getElementById('invPharmacyTotal')?.value || 0;
  const labTotal = document.getElementById('invLabTotal')?.value || 0;
  const taxPct = document.getElementById('invTaxPercent')?.value || 0;
  const discount = document.getElementById('invDiscount')?.value || 0;

  const { subtotal, taxAmount, netTotal } = calculateInvoiceDeterministic(
    docFee,
    bedCharge,
    pharmTotal,
    labTotal,
    taxPct,
    discount
  );

  const display = document.getElementById('invNetTotalDisplay');
  if (display) display.textContent = `$${netTotal.toFixed(2)}`;

  const breakdown = document.getElementById('invSummaryBreakdown');
  if (breakdown) {
    breakdown.textContent = `Subtotal: $${subtotal.toFixed(2)} | Tax (${taxPct}%): $${taxAmount.toFixed(2)} | Concession: $${parseFloat(discount).toFixed(2)}`;
  }
}

function handleSaveInvoice(e) {
  e.preventDefault();
  const patient_id = document.getElementById('invPatientSelect').value;
  const date = document.getElementById('invDate').value;
  const consultation_fee = parseFloat(document.getElementById('invDocFee').value) || 0;
  const bed_days = parseInt(document.getElementById('invBedDays').value) || 0;
  const bed_rate = parseFloat(document.getElementById('invBedRate').value) || 0;
  const bed_charge = calculateBedStayCharge(bed_days, bed_rate);
  const pharmacy_total = parseFloat(document.getElementById('invPharmacyTotal').value) || 0;
  const lab_total = parseFloat(document.getElementById('invLabTotal').value) || 0;
  const tax_percent = parseFloat(document.getElementById('invTaxPercent').value) || 0;
  const discount = parseFloat(document.getElementById('invDiscount').value) || 0;
  const payment_status = document.getElementById('invPaymentStatus').value;
  const shouldDischarge = document.getElementById('invDischargeCheck').checked;

  const { subtotal, taxAmount, netTotal } = calculateInvoiceDeterministic(
    consultation_fee,
    bed_charge,
    pharmacy_total,
    lab_total,
    tax_percent,
    discount
  );

  const invoiceId = `INV-${store.invoices.length + 801}`;
  const newInvoice = {
    id: invoiceId,
    patient_id,
    date,
    consultation_fee,
    bed_days,
    bed_rate,
    bed_charge,
    pharmacy_total,
    lab_total,
    subtotal,
    tax_percent,
    tax_amount: taxAmount,
    discount,
    net_total: netTotal,
    payment_status
  };

  store.invoices.unshift(newInvoice);

  // If discharge checkbox was checked
  if (shouldDischarge) {
    const pat = store.patients.find(p => p.id === patient_id);
    if (pat) {
      if (pat.bed_id) {
        releaseBed(pat.bed_id);
        pat.bed_id = null;
      }
      pat.status = 'Discharged';
    }
  }

  saveToStorage();
  closeModal('invoiceModal');
  showToast(`Invoice ${invoiceId} generated successfully`);
  renderCurrentView('billing');

  // Immediately pop open printable view
  viewPrintableInvoice(invoiceId);
}

function viewPrintableInvoice(invoiceId) {
  const inv = store.invoices.find(i => i.id === invoiceId);
  if (!inv) return;

  const patient = store.patients.find(p => p.id === inv.patient_id) || { name: "Patient", phone: "N/A", id: "N/A" };
  const container = document.getElementById('printableInvoiceCard');
  if (!container) return;

  container.innerHTML = `
    <div class="flex items-center justify-between border-b border-slate-200 pb-4">
      <div>
        <h2 class="text-xl font-black text-slate-900 tracking-tight">St. Mary's General Hospital</h2>
        <p class="text-xs text-slate-500">Official Clinical Billing & Discharge Receipt</p>
        <p class="text-[11px] text-slate-400 font-mono">Accreditation: JCAHO-9921-MED</p>
      </div>
      <div class="text-right">
        <span class="text-xs font-bold font-mono px-2 py-1 rounded bg-teal-50 text-teal-800 border border-teal-200">${inv.id}</span>
        <p class="text-xs text-slate-500 mt-1">Date: <strong class="text-slate-800 font-mono">${inv.date}</strong></p>
      </div>
    </div>

    <!-- Patient Header -->
    <div class="p-3 bg-slate-50 rounded-xl text-xs space-y-1">
      <div class="flex justify-between">
        <span class="text-slate-500">Patient Name:</span>
        <strong class="text-slate-800">${patient.name} (${patient.id})</strong>
      </div>
      <div class="flex justify-between">
        <span class="text-slate-500">Contact:</span>
        <span class="text-slate-700">${patient.phone}</span>
      </div>
      <div class="flex justify-between">
        <span class="text-slate-500">Payment Status:</span>
        <span class="font-bold uppercase ${inv.payment_status === 'Paid' ? 'text-emerald-700' : 'text-rose-700'}">${inv.payment_status}</span>
      </div>
    </div>

    <!-- Line Item Breakdown -->
    <div class="space-y-2 text-xs">
      <div class="flex justify-between text-slate-500 font-semibold border-b border-slate-100 pb-1">
        <span>Clinical Service Description</span>
        <span>Amount ($)</span>
      </div>

      <div class="flex justify-between text-slate-700">
        <span>Physician / Specialist Consultation Fee</span>
        <span class="font-mono">$${inv.consultation_fee.toFixed(2)}</span>
      </div>

      <div class="flex justify-between text-slate-700">
        <span>Hospital Stay (${inv.bed_days} day${inv.bed_days !== 1 ? 's' : ''} @ $${inv.bed_rate}/day)</span>
        <span class="font-mono">$${inv.bed_charge.toFixed(2)}</span>
      </div>

      <div class="flex justify-between text-slate-700">
        <span>Dispensary & Pharmaceuticals</span>
        <span class="font-mono">$${inv.pharmacy_total.toFixed(2)}</span>
      </div>

      <div class="flex justify-between text-slate-700">
        <span>Diagnostic Pathology & Imaging</span>
        <span class="font-mono">$${inv.lab_total.toFixed(2)}</span>
      </div>

      <div class="pt-2 border-t border-slate-200 space-y-1 text-slate-600">
        <div class="flex justify-between">
          <span>Gross Subtotal:</span>
          <span class="font-mono">$${inv.subtotal.toFixed(2)}</span>
        </div>
        <div class="flex justify-between">
          <span>Hospital Tax (${inv.tax_percent}%):</span>
          <span class="font-mono">+$${inv.tax_amount.toFixed(2)}</span>
        </div>
        <div class="flex justify-between text-emerald-700">
          <span>Concession / Discount:</span>
          <span class="font-mono">-$${inv.discount.toFixed(2)}</span>
        </div>
      </div>

      <!-- Net Payable -->
      <div class="pt-2 border-t-2 border-slate-900 flex justify-between items-baseline text-sm">
        <span class="font-bold text-slate-900">Total Net Amount:</span>
        <span class="font-black text-xl font-mono text-slate-900">$${inv.net_total.toFixed(2)}</span>
      </div>
    </div>

    <!-- Actions -->
    <div class="no-print pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
      <button onclick="closeModal('receiptModal')" class="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs hover:bg-slate-50">Close</button>
      <button onclick="window.print()" class="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
        Print Clinical Invoice
      </button>
    </div>
  `;

  openModal('receiptModal');
}

// ================= OFFLINE IMPORT / EXPORT =================

function exportHospitalData() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(store, null, 2));
  const dlAnchorElem = document.createElement('a');
  dlAnchorElem.setAttribute("href", dataStr);
  dlAnchorElem.setAttribute("download", `medicare_hospital_backup_${getTodayStr()}.json`);
  dlAnchorElem.click();
  showToast("Hospital JSON database exported");
}

function importHospitalData(event) {
  const fileReader = new FileReader();
  fileReader.onload = function(e) {
    try {
      const importedData = JSON.parse(e.target.result);
      if (importedData.patients && importedData.wards && importedData.doctors) {
        store = importedData;
        saveToStorage();
        showToast("Hospital snapshot successfully restored!");
        renderCurrentView('dashboard');
      } else {
        alert("Invalid MediCare HMS backup file structure.");
      }
    } catch (err) {
      alert("Failed to parse JSON backup file.");
    }
  };
  if (event.target.files[0]) {
    fileReader.readAsText(event.target.files[0]);
  }
}

function resetToSampleData() {
  if (confirm("Reset local database to initial clinical sample data? All newly added offline entries will be refreshed.")) {
    store = JSON.parse(JSON.stringify(DEFAULT_HOSPITAL_DATA));
    saveToStorage();
    showToast("Hospital database reset to sample records");
    renderCurrentView('dashboard');
  }
}

function saveHospitalConfig() {
  showToast("Facility configurations updated locally");
}

// Toast Alert System
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast-enter px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 pointer-events-auto ${
    type === 'error' ? 'bg-rose-900 border-rose-800 text-white' : 'bg-slate-900 border-slate-800 text-teal-300'
  }`;

  toast.innerHTML = `
    <span class="w-2 h-2 rounded-full ${type === 'error' ? 'bg-rose-400' : 'bg-teal-400'}"></span>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

// Mobile Sidebar Controls
function openMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('-translate-x-full');
  document.getElementById('sidebarOverlay')?.classList.remove('hidden');
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.add('-translate-x-full');
  document.getElementById('sidebarOverlay')?.classList.add('hidden');
}

// Setup Event Listeners
function setupEventListeners() {
  // Navigation Tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      if (target) switchTab(target);
    });
  });

  // Mobile menu toggle
  document.getElementById('openSidebarBtn')?.addEventListener('click', openMobileSidebar);
  document.getElementById('closeSidebarBtn')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebarOverlay')?.addEventListener('click', closeMobileSidebar);

  // Search & Filter event bindings
  document.getElementById('patientSearchInput')?.addEventListener('input', () => renderPatients());
  document.getElementById('patientTypeFilter')?.addEventListener('change', () => renderPatients());

  document.getElementById('appointmentDateFilter')?.addEventListener('change', () => renderAppointments());
  document.getElementById('appointmentDoctorFilter')?.addEventListener('change', () => renderAppointments());
  document.getElementById('appointmentStatusFilter')?.addEventListener('change', () => renderAppointments());

  document.getElementById('pharmacySearchInput')?.addEventListener('input', () => renderPharmacy());
  document.getElementById('pharmacyCategoryFilter')?.addEventListener('change', () => renderPharmacy());
}

// App Initialization
window.addEventListener('DOMContentLoaded', () => {
  loadFromStorage();
  initClock();
  setupEventListeners();
  switchTab('dashboard');
});