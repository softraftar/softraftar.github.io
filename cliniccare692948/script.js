/**
 * ClinicCare - Doctor Clinic Management System
 * Production Grade Web Application
 */

(function () {
  'use strict';

  // Constants
  const API_BASE_URL = 'https://trumpledroid-api.cloudbeta28624.workers.dev';
  const IMAGE_WORKER_URL = 'https://trumpledroid-image.cloudbeta28624.workers.dev';

  // State
  const state = {
    appId: 'cliniccare',
    token: null,
    user: null,
    currentView: 'dashboard',
    clinicSettings: null,
    patients: [],
    appointments: [],
    consultations: [],
    prescriptions: [],
    documents: [],
    payments: [],
    imageBlobCache: new Map(),
    calendarMonth: new Date()
  };

  // Utilities
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const colors = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      info: 'bg-slate-900 text-white'
    };
    toast.className = `${colors[type] || colors.info} px-4 py-3 rounded-xl shadow-lg text-xs font-medium flex items-center justify-between gap-3 pointer-events-auto transition-all duration-300 translate-y-2 opacity-0`;
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button class="opacity-70 hover:opacity-100 text-sm font-bold">&times;</button>
    `;
    toast.querySelector('button').onclick = () => {
      toast.remove();
    };
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    }, 10);
    setTimeout(() => {
      toast.classList.add('opacity-0');
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }

  function escapeHtml(str) {
    if (!str && str !== 0) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatINR(val) {
    const n = Number(val) || 0;
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDate(dStr) {
    if (!dStr) return '-';
    try {
      const parts = dStr.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return dStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      return `${day}/${month}/${d.getFullYear()}`;
    } catch {
      return dStr;
    }
  }

  function getTodayString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // --- API Client ---
  async function apiRequest(endpoint, method = 'GET', body = null, isUpload = false) {
    const headers = {};
    if (state.token) {
      headers['Authorization'] = `Bearer ${state.token}`;
    }
    if (!isUpload && body) {
      headers['Content-Type'] = 'application/json';
    }

    const options = {
      method,
      headers
    };

    if (body) {
      options.body = isUpload ? body : JSON.stringify(body);
    }

    const res = await fetch(`${API_BASE_URL}${endpoint}`, options);
    let json = {};
    try {
      json = await res.json();
    } catch (e) {
      throw new Error('Invalid backend server response');
    }

    if (!res.ok || json.success === false) {
      const errorMsg = json.error || json.message || `Request failed (${res.status})`;
      throw new Error(errorMsg);
    }
    return json;
  }

  // Generic Data CRUD
  async function dataCreate(collection, dataObj) {
    const res = await apiRequest('/data', 'POST', { collection, data: dataObj });
    if (!res.record || !res.record.id) {
      throw new Error('Failed to retrieve record after creation');
    }
    return res.record;
  }

  async function dataRead(collection) {
    const res = await apiRequest(`/data?collection=${encodeURIComponent(collection)}`, 'GET');
    return res.records || [];
  }

  async function dataUpdate(id, dataObj) {
    return await apiRequest('/data', 'PUT', { id, data: dataObj });
  }

  async function dataDelete(id) {
    return await apiRequest(`/data?id=${encodeURIComponent(id)}`, 'DELETE');
  }

  // --- Image Worker Client ---
  async function compressImageToCanvasBlob(file, maxBytes = 190000) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          const maxDim = 1200;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          let quality = 0.88;
          function attempt() {
            canvas.toBlob(
              (blob) => {
                if (!blob) return reject(new Error('Canvas compression failed'));
                if (blob.size <= maxBytes || quality <= 0.3) {
                  resolve(blob);
                } else {
                  quality -= 0.12;
                  attempt();
                }
              },
              'image/jpeg',
              quality
            );
          }
          attempt();
        };
        img.onerror = () => reject(new Error('Invalid image file'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Unable to read selected image'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadImageToWorker(file) {
    if (!state.token) throw new Error('Authentication required for file upload');
    const blob = await compressImageToCanvasBlob(file);
    const formData = new FormData();
    formData.append('image', blob, 'clinic_upload.jpg');

    const res = await fetch(`${IMAGE_WORKER_URL}/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${state.token}`
      },
      body: formData
    });

    const json = await res.json();
    if (!res.ok || !json.success || !json.image || !json.image.id) {
      throw new Error(json.message || json.error || 'Private cloud image upload failed');
    }
    return json.image.id;
  }

  async function fetchPrivateImageBlobUrl(imageId) {
    if (!imageId) return null;
    if (state.imageBlobCache.has(imageId)) {
      return state.imageBlobCache.get(imageId);
    }
    try {
      const res = await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
        headers: {
          Authorization: `Bearer ${state.token}`
        }
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      state.imageBlobCache.set(imageId, objectUrl);
      return objectUrl;
    } catch {
      return null;
    }
  }

  // --- Auth Workflow ---
  async function handleLogin(email, password) {
    const res = await apiRequest('/login', 'POST', {
      app_id: state.appId,
      email,
      password
    });
    if (!res.token) {
      throw new Error('Authentication failed - token missing in response');
    }
    state.token = res.token;
    state.user = res.user || { email };
    localStorage.setItem('cliniccare_token', state.token);
    localStorage.setItem('cliniccare_user', JSON.stringify(state.user));

    showToast('Signed in successfully', 'success');
    await loadInitialData();
    switchAuthToApp();
  }

  async function handleRegister(doctorData) {
    // 1. Call POST /register (Note: /register does NOT return token)
    await apiRequest('/register', 'POST', {
      app_id: state.appId,
      email: doctorData.email,
      password: doctorData.password
    });

    // 2. Perform automatic login immediately after registration
    const loginRes = await apiRequest('/login', 'POST', {
      app_id: state.appId,
      email: doctorData.email,
      password: doctorData.password
    });

    state.token = loginRes.token;
    state.user = loginRes.user || { email: doctorData.email };
    localStorage.setItem('cliniccare_token', state.token);
    localStorage.setItem('cliniccare_user', JSON.stringify(state.user));

    // 3. Save initial clinic settings record
    try {
      await dataCreate('clinic_settings', {
        doctor_name: doctorData.doctor_name,
        email: doctorData.email,
        phone: doctorData.phone,
        clinic_name: doctorData.clinic_name,
        qualification: doctorData.qualification,
        specialization: doctorData.specialization,
        clinic_address: doctorData.clinic_address,
        default_fee: 500,
        profile_image_id: '',
        clinic_logo_id: ''
      });
    } catch (e) {
      console.warn('Initial clinic settings initialization:', e);
    }

    showToast('Doctor Clinic registered successfully!', 'success');
    await loadInitialData();
    switchAuthToApp();
  }

  async function handleLogout() {
    try {
      if (state.token) {
        await apiRequest('/logout', 'POST');
      }
    } catch (e) {
      console.warn('Logout API cleanup:', e);
    }
    state.token = null;
    state.user = null;
    state.patients = [];
    state.appointments = [];
    state.consultations = [];
    state.prescriptions = [];
    state.documents = [];
    state.payments = [];
    state.clinicSettings = null;
    state.imageBlobCache.clear();
    localStorage.removeItem('cliniccare_token');
    localStorage.removeItem('cliniccare_user');

    switchAppToAuth();
    showToast('Signed out successfully', 'info');
  }

  async function handleRequestOTP(email) {
    const res = await apiRequest('/request-otp', 'POST', {
      app_id: state.appId,
      email
    });
    showToast(res.message || 'OTP sent to registered email', 'success');
    document.getElementById('form-forgot-request').classList.add('hidden');
    document.getElementById('form-forgot-reset').classList.remove('hidden');
  }

  async function handleResetPassword(email, otp, newPassword) {
    const res = await apiRequest('/reset-password', 'POST', {
      app_id: state.appId,
      email,
      otp,
      new_password: newPassword
    });
    showToast(res.message || 'Password reset successfully. Please log in.', 'success');
    showAuthSubView('login');
  }

  // --- View & UI Switchers ---
  function switchAuthToApp() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('main-app').classList.remove('hidden');
    switchView('dashboard');
  }

  function switchAppToAuth() {
    document.getElementById('main-app').classList.add('hidden');
    document.getElementById('auth-screen').classList.remove('hidden');
    showAuthSubView('login');
  }

  function showAuthSubView(view) {
    document.getElementById('auth-login-view').classList.toggle('hidden', view !== 'login');
    document.getElementById('auth-register-view').classList.toggle('hidden', view !== 'register');
    document.getElementById('auth-forgot-view').classList.toggle('hidden', view !== 'forgot');
  }

  function switchView(viewName) {
    state.currentView = viewName;
    const views = [
      'dashboard',
      'patients',
      'appointments',
      'consultations',
      'prescriptions',
      'documents',
      'payments',
      'followups',
      'reports',
      'settings'
    ];

    views.forEach((v) => {
      const el = document.getElementById(`view-${v}`);
      if (el) el.classList.toggle('hidden', v !== viewName);
    });

    // Update active nav styling
    document.querySelectorAll('.nav-item').forEach((btn) => {
      if (btn.getAttribute('data-view') === viewName) {
        btn.classList.add('nav-active');
        btn.classList.remove('text-slate-400');
        btn.classList.add('text-slate-200');
      } else {
        btn.classList.remove('nav-active');
        btn.classList.add('text-slate-400');
        btn.classList.remove('text-slate-200');
      }
    });

    document.querySelectorAll('.mobile-nav-item').forEach((btn) => {
      if (btn.getAttribute('data-view') === viewName) {
        btn.classList.add('text-teal-600', 'font-semibold');
        btn.classList.remove('text-slate-500');
      } else {
        btn.classList.remove('text-teal-600', 'font-semibold');
        btn.classList.add('text-slate-500');
      }
    });

    const pageTitleMap = {
      dashboard: 'Dashboard',
      patients: 'Patient Directory',
      appointments: 'Appointment Management',
      consultations: 'Clinical Consultations',
      prescriptions: 'Digital Prescriptions',
      documents: 'Medical Documents Vault',
      payments: 'Billing & Payments',
      followups: 'Patient Follow-ups',
      reports: 'Clinic Reports & Analytics',
      settings: 'Clinic Profile & Settings'
    };
    const titleEl = document.getElementById('page-title');
    if (titleEl) titleEl.textContent = pageTitleMap[viewName] || 'ClinicCare';

    // Refresh view data
    if (viewName === 'dashboard') renderDashboard();
    if (viewName === 'patients') renderPatientsTable();
    if (viewName === 'appointments') renderAppointments();
    if (viewName === 'consultations') renderConsultations();
    if (viewName === 'prescriptions') renderPrescriptions();
    if (viewName === 'documents') renderDocumentsGrid();
    if (viewName === 'payments') renderPayments();
    if (viewName === 'followups') renderFollowups();
    if (viewName === 'reports') renderReports();
    if (viewName === 'settings') populateSettingsForm();
  }

  // --- Initial Data Loading ---
  async function loadInitialData() {
    try {
      const [settingsRecs, patientsRecs, aptsRecs, consRecs, rxRecs, docRecs, payRecs] = await Promise.all([
        dataRead('clinic_settings'),
        dataRead('patients'),
        dataRead('appointments'),
        dataRead('consultations'),
        dataRead('prescriptions'),
        dataRead('medical_documents'),
        dataRead('payments')
      ]);

      state.clinicSettings = settingsRecs[0] || null;
      state.patients = patientsRecs;
      state.appointments = aptsRecs;
      state.consultations = consRecs;
      state.prescriptions = rxRecs;
      state.documents = docRecs;
      state.payments = payRecs;

      updateSidebarAndBranding();
      populatePatientDropdowns();
      renderDashboard();
    } catch (err) {
      showToast('Error syncing clinic cloud records: ' + err.message, 'error');
    }
  }

  function updateSidebarAndBranding() {
    const s = state.clinicSettings ? state.clinicSettings.data : null;
    const docName = s ? s.doctor_name : (state.user ? state.user.email : 'Doctor');
    const clinicName = s ? s.clinic_name : 'ClinicCare Medical';

    document.getElementById('sidebar-clinic-name').textContent = clinicName;
    document.getElementById('sidebar-doctor-name').textContent = docName;
    document.getElementById('sidebar-user-email').textContent = state.user ? state.user.email : '';
    document.getElementById('dash-greeting').textContent = `Good day, ${docName}`;
    document.getElementById('dash-date-badge').textContent = `Today: ${formatDate(getTodayString())}`;

    // Clinic Logo
    if (s && s.clinic_logo_id) {
      fetchPrivateImageBlobUrl(s.clinic_logo_id).then((url) => {
        if (url) {
          const img = document.getElementById('sidebar-logo-img');
          img.src = url;
          img.classList.remove('hidden');
          document.getElementById('sidebar-logo-fallback').classList.add('hidden');
        }
      });
    }

    // Doctor Avatar
    if (s && s.profile_image_id) {
      fetchPrivateImageBlobUrl(s.profile_image_id).then((url) => {
        if (url) {
          const img = document.getElementById('sidebar-avatar-img');
          img.src = url;
          img.classList.remove('hidden');
          document.getElementById('sidebar-avatar-fallback').classList.add('hidden');
        }
      });
    }
  }

  function populatePatientDropdowns() {
    const dropdownIds = [
      'apt-patient-id',
      'cons-patient-id',
      'rx-patient-id',
      'doc-patient-id',
      'pay-patient-id'
    ];

    dropdownIds.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const currentVal = el.value;
      el.innerHTML = '<option value="">-- Choose Patient --</option>';
      state.patients.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.data.full_name} (${p.data.patient_uid || 'ID-' + p.id.slice(0, 5)}) - ${p.data.phone}`;
        el.appendChild(opt);
      });
      el.value = currentVal;
    });
  }

  // --- 1. Dashboard Calculations & Rendering ---
  function renderDashboard() {
    const today = getTodayString();
    const currentMonthPrefix = today.slice(0, 7);

    // Patients Count
    const totalPatients = state.patients.length;
    document.getElementById('metric-total-patients').textContent = totalPatients;

    // Today's Appointments
    const todayApts = state.appointments.filter((a) => a.data.appointment_date === today);
    const completedToday = todayApts.filter((a) => a.data.status === 'Completed').length;
    document.getElementById('metric-today-appointments').textContent = todayApts.length;
    document.getElementById('metric-completed-sub').textContent = `${completedToday} completed so far`;

    // Collections calculation (local pure JS)
    let todayColl = 0;
    let monthColl = 0;
    let pendingDues = 0;

    state.payments.forEach((p) => {
      const amtPaid = Number(p.data.amount_paid) || 0;
      const pend = Number(p.data.pending_amount) || 0;
      const pDate = p.data.payment_date || '';

      if (pDate === today) {
        todayColl += amtPaid;
      }
      if (pDate.startsWith(currentMonthPrefix)) {
        monthColl += amtPaid;
      }
      pendingDues += pend;
    });

    document.getElementById('metric-today-collection').textContent = formatINR(todayColl);
    document.getElementById('metric-monthly-sub').textContent = `Monthly: ${formatINR(monthColl)}`;
    document.getElementById('metric-pending-dues').textContent = formatINR(pendingDues);

    // Render Weekly Revenue SVG Chart
    renderWeeklyRevenueChart();

    // Render Today's Schedule Table
    renderTodayScheduleTable(todayApts);

    // Render Upcoming Follow-up widget
    renderDashboardFollowups();
  }

  function renderWeeklyRevenueChart() {
    const container = document.getElementById('chart-revenue-container');
    const labelContainer = document.getElementById('chart-revenue-labels');
    if (!container || !labelContainer) return;

    container.innerHTML = '';
    labelContainer.innerHTML = '';

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const str = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayName = d.toLocaleDateString('en-IN', { weekday: 'short' });
      days.push({ dateStr: str, label: dayName, total: 0 });
    }

    state.payments.forEach((p) => {
      const paid = Number(p.data.amount_paid) || 0;
      const target = days.find((d) => d.dateStr === p.data.payment_date);
      if (target) target.total += paid;
    });

    const maxVal = Math.max(...days.map((d) => d.total), 1000);

    days.forEach((item) => {
      const barHeightPercent = Math.max(8, Math.min(100, Math.round((item.total / maxVal) * 100)));
      
      const barWrap = document.createElement('div');
      barWrap.className = 'flex-1 flex flex-col items-center justify-end h-full group relative';

      // Tooltip
      const tooltip = document.createElement('div');
      tooltip.className = 'absolute -top-7 opacity-0 group-hover:opacity-100 transition text-[10px] bg-slate-800 text-white px-1.5 py-0.5 rounded shadow pointer-events-none whitespace-nowrap z-10';
      tooltip.textContent = formatINR(item.total);

      const bar = document.createElement('div');
      bar.className = 'w-full max-w-[36px] bg-teal-600 rounded-t-md hover:bg-teal-500 transition-all';
      bar.style.height = `${barHeightPercent}%`;

      barWrap.appendChild(tooltip);
      barWrap.appendChild(bar);
      container.appendChild(barWrap);

      const lbl = document.createElement('div');
      lbl.className = 'flex-1 text-center truncate';
      lbl.textContent = item.label;
      labelContainer.appendChild(lbl);
    });
  }

  function renderTodayScheduleTable(todayApts) {
    const tbody = document.getElementById('dash-today-appointments-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (todayApts.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-6 text-slate-400">
            No consultations scheduled for today yet.
          </td>
        </tr>
      `;
      return;
    }

    todayApts.sort((a, b) => (a.data.appointment_time || '').localeCompare(b.data.appointment_time || ''));

    todayApts.forEach((apt) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-2.5 px-3 font-semibold text-slate-700">${escapeHtml(apt.data.appointment_time)}</td>
        <td class="py-2.5 px-3 font-medium text-slate-800">${escapeHtml(apt.data.patient_name)}</td>
        <td class="py-2.5 px-3 text-slate-500">${escapeHtml(apt.data.patient_phone || '-')}</td>
        <td class="py-2.5 px-3 text-slate-600">${escapeHtml(apt.data.consultation_type || 'Visit')}</td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold status-${(apt.data.status || 'scheduled').toLowerCase().replace(' ', '')}">
            ${escapeHtml(apt.data.status)}
          </span>
        </td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="window.ClinicApp.startConsultationForPatient('${apt.data.patient_id}', '${apt.id}')" class="text-xs text-teal-600 hover:text-teal-800 font-semibold mr-2">Consult</button>
          <button onclick="window.ClinicApp.updateAppointmentStatus('${apt.id}', 'Completed')" class="text-xs text-emerald-600 hover:text-emerald-800 font-semibold">Done</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderDashboardFollowups() {
    const container = document.getElementById('dash-followup-list');
    if (!container) return;
    container.innerHTML = '';

    const today = getTodayString();
    const upcoming = [];

    state.consultations.forEach((c) => {
      if (c.data.follow_up_date && c.data.follow_up_date >= today) {
        const patient = state.patients.find((p) => p.id === c.data.patient_id);
        upcoming.push({
          date: c.data.follow_up_date,
          patientName: patient ? patient.data.full_name : 'Unknown Patient',
          phone: patient ? patient.data.phone : '',
          diagnosis: c.data.diagnosis
        });
      }
    });

    if (upcoming.length === 0) {
      container.innerHTML = `<p class="text-xs text-slate-400 py-3 text-center">No upcoming follow-ups scheduled.</p>`;
      return;
    }

    upcoming.sort((a, b) => a.date.localeCompare(b.date));
    upcoming.slice(0, 5).forEach((item) => {
      const card = document.createElement('div');
      card.className = 'p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between text-xs';
      card.innerHTML = `
        <div>
          <p class="font-bold text-slate-800">${escapeHtml(item.patientName)}</p>
          <p class="text-[10px] text-slate-500">${escapeHtml(item.diagnosis || 'Review')}</p>
        </div>
        <div class="text-right">
          <span class="inline-block px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold text-[10px]">${formatDate(item.date)}</span>
        </div>
      `;
      container.appendChild(card);
    });
  }

  // --- 2. Patient Management Module ---
  function renderPatientsTable() {
    const tbody = document.getElementById('patients-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const search = (document.getElementById('patient-search-input')?.value || '').toLowerCase().trim();
    const genderFilter = document.getElementById('patient-filter-gender')?.value || '';

    const filtered = state.patients.filter((p) => {
      const d = p.data;
      const matchesSearch =
        !search ||
        (d.full_name && d.full_name.toLowerCase().includes(search)) ||
        (d.phone && d.phone.toLowerCase().includes(search)) ||
        (d.patient_uid && d.patient_uid.toLowerCase().includes(search));
      const matchesGender = !genderFilter || d.gender === genderFilter;
      return matchesSearch && matchesGender;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-8 text-slate-400">
            No patient records found matching criteria.
          </td>
        </tr>
      `;
      return;
    }

    filtered.forEach((p) => {
      const d = p.data;
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50/80 transition';
      tr.innerHTML = `
        <td class="py-3 px-4">
          <div class="flex items-center gap-3">
            <div id="patient-avatar-${p.id}" class="w-8 h-8 rounded-full bg-slate-200 text-slate-600 font-bold flex items-center justify-center shrink-0 overflow-hidden text-xs">
              <span>${d.full_name ? d.full_name.slice(0, 1).toUpperCase() : 'P'}</span>
            </div>
            <div>
              <p class="font-bold text-slate-800 hover:text-teal-600 cursor-pointer" onclick="window.ClinicApp.viewPatientProfile('${p.id}')">${escapeHtml(d.full_name)}</p>
              <p class="text-[10px] text-slate-400">${escapeHtml(d.address || 'No address')}</p>
            </div>
          </div>
        </td>
        <td class="py-3 px-3 font-mono font-medium text-slate-600">${escapeHtml(d.patient_uid || p.id.slice(0, 6))}</td>
        <td class="py-3 px-3 text-slate-600">${escapeHtml(d.age)} yrs / ${escapeHtml(d.gender)}</td>
        <td class="py-3 px-3 text-slate-600">${escapeHtml(d.phone)}</td>
        <td class="py-3 px-3 font-semibold text-slate-700">${escapeHtml(d.blood_group || '-')}</td>
        <td class="py-3 px-3">
          ${d.allergies ? `<span class="px-2 py-0.5 rounded bg-rose-50 text-rose-600 font-semibold text-[10px]">${escapeHtml(d.allergies)}</span>` : '<span class="text-slate-400">None</span>'}
        </td>
        <td class="py-3 px-4 text-right space-x-2">
          <button onclick="window.ClinicApp.viewPatientProfile('${p.id}')" class="text-xs text-sky-600 hover:underline font-medium">View Chart</button>
          <button onclick="window.ClinicApp.editPatient('${p.id}')" class="text-xs text-teal-600 hover:underline font-medium">Edit</button>
          <button onclick="window.ClinicApp.deletePatient('${p.id}')" class="text-xs text-rose-600 hover:underline font-medium">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);

      // Async load patient avatar if present
      if (d.photo_image_id) {
        fetchPrivateImageBlobUrl(d.photo_image_id).then((url) => {
          if (url) {
            const avatarBox = document.getElementById(`patient-avatar-${p.id}`);
            if (avatarBox) avatarBox.innerHTML = `<img src="${url}" class="w-full h-full object-cover">`;
          }
        });
      }
    });
  }

  function openPatientModal(patientId = null) {
    const modal = document.getElementById('modal-patient');
    const form = document.getElementById('form-patient');
    form.reset();
    document.getElementById('patient-record-id').value = '';
    document.getElementById('patient-photo-img').classList.add('hidden');
    document.getElementById('patient-photo-fallback').classList.remove('hidden');

    if (patientId) {
      const p = state.patients.find((item) => item.id === patientId);
      if (p) {
        document.getElementById('modal-patient-title').textContent = 'Edit Patient Record';
        document.getElementById('patient-record-id').value = p.id;
        document.getElementById('p-name').value = p.data.full_name || '';
        document.getElementById('p-phone').value = p.data.phone || '';
        document.getElementById('p-dob').value = p.data.dob || '';
        document.getElementById('p-age').value = p.data.age || '';
        document.getElementById('p-gender').value = p.data.gender || 'Male';
        document.getElementById('p-blood').value = p.data.blood_group || '';
        document.getElementById('p-emergency').value = p.data.emergency_contact || '';
        document.getElementById('p-address').value = p.data.address || '';
        document.getElementById('p-allergies').value = p.data.allergies || '';
        document.getElementById('p-conditions').value = p.data.existing_conditions || '';

        if (p.data.photo_image_id) {
          fetchPrivateImageBlobUrl(p.data.photo_image_id).then((url) => {
            if (url) {
              const img = document.getElementById('patient-photo-img');
              img.src = url;
              img.classList.remove('hidden');
              document.getElementById('patient-photo-fallback').classList.add('hidden');
            }
          });
        }
      }
    } else {
      document.getElementById('modal-patient-title').textContent = 'Add New Patient';
    }
    modal.classList.remove('hidden');
  }

  async function savePatientForm(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-patient');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const patientId = document.getElementById('patient-record-id').value;
    const fileInput = document.getElementById('patient-photo-input');

    try {
      let photoImageId = '';
      if (fileInput.files && fileInput.files[0]) {
        photoImageId = await uploadImageToWorker(fileInput.files[0]);
      }

      const patientData = {
        full_name: document.getElementById('p-name').value.trim(),
        phone: document.getElementById('p-phone').value.trim(),
        dob: document.getElementById('p-dob').value,
        age: Number(document.getElementById('p-age').value) || 0,
        gender: document.getElementById('p-gender').value,
        blood_group: document.getElementById('p-blood').value,
        emergency_contact: document.getElementById('p-emergency').value.trim(),
        address: document.getElementById('p-address').value.trim(),
        allergies: document.getElementById('p-allergies').value.trim(),
        existing_conditions: document.getElementById('p-conditions').value.trim(),
        notes: ''
      };

      if (patientId) {
        const existing = state.patients.find((p) => p.id === patientId);
        if (!photoImageId && existing && existing.data.photo_image_id) {
          patientData.photo_image_id = existing.data.photo_image_id;
        } else if (photoImageId) {
          patientData.photo_image_id = photoImageId;
        }
        patientData.patient_uid = existing ? existing.data.patient_uid : `PT-${Date.now().toString().slice(-4)}`;

        await dataUpdate(patientId, patientData);
        existing.data = { ...existing.data, ...patientData };
        showToast('Patient updated successfully', 'success');
      } else {
        patientData.photo_image_id = photoImageId;
        patientData.patient_uid = `PT-${Math.floor(1000 + Math.random() * 9000)}`;
        const newRecord = await dataCreate('patients', patientData);
        state.patients.unshift(newRecord);
        showToast('Patient registered successfully', 'success');
      }

      closeModal('modal-patient');
      populatePatientDropdowns();
      renderPatientsTable();
      renderDashboard();
    } catch (err) {
      showToast('Error saving patient: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Patient';
    }
  }

  async function deletePatient(patientId) {
    if (!confirm('Are you sure you want to permanently delete this patient record?')) return;
    try {
      await dataDelete(patientId);
      state.patients = state.patients.filter((p) => p.id !== patientId);
      showToast('Patient record deleted', 'info');
      populatePatientDropdowns();
      renderPatientsTable();
      renderDashboard();
    } catch (err) {
      showToast('Error deleting patient: ' + err.message, 'error');
    }
  }

  async function viewPatientProfile(patientId) {
    const patient = state.patients.find((p) => p.id === patientId);
    if (!patient) return;

    const modal = document.getElementById('modal-patient-profile');
    const container = document.getElementById('profile-content');
    const d = patient.data;

    const pConsultations = state.consultations.filter((c) => c.data.patient_id === patientId);
    const pPrescriptions = state.prescriptions.filter((rx) => rx.data.patient_id === patientId);
    const pDocuments = state.documents.filter((doc) => doc.data.patient_id === patientId);
    const pPayments = state.payments.filter((pay) => pay.data.patient_id === patientId);

    // Calculate total spend and pending
    let totalPaid = 0;
    let totalPending = 0;
    pPayments.forEach((py) => {
      totalPaid += Number(py.data.amount_paid) || 0;
      totalPending += Number(py.data.pending_amount) || 0;
    });

    container.innerHTML = `
      <!-- Header Banner -->
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200 gap-4">
        <div class="flex items-center gap-4">
          <div id="view-profile-avatar" class="w-16 h-16 rounded-full bg-teal-600 text-white font-bold flex items-center justify-center text-xl overflow-hidden shrink-0">
            ${d.full_name ? d.full_name.slice(0, 1).toUpperCase() : 'P'}
          </div>
          <div>
            <h3 class="font-bold text-slate-800 text-lg">${escapeHtml(d.full_name)}</h3>
            <p class="text-xs text-slate-500">UID: <span class="font-mono font-semibold">${escapeHtml(d.patient_uid || patient.id)}</span> | ${escapeHtml(d.gender)}, ${escapeHtml(d.age)} years</p>
            <p class="text-xs text-slate-500">Phone: ${escapeHtml(d.phone)} | Blood: <span class="font-bold text-teal-700">${escapeHtml(d.blood_group || 'N/A')}</span></p>
          </div>
        </div>
        <div class="text-right">
          <span class="text-xs text-slate-400 block">Total Lifetime Paid</span>
          <span class="text-lg font-bold text-emerald-700">${formatINR(totalPaid)}</span>
          ${totalPending > 0 ? `<p class="text-xs text-amber-600 font-semibold">Balance Due: ${formatINR(totalPending)}</p>` : ''}
        </div>
      </div>

      <!-- Medical Alerts Banner -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div class="p-3 bg-rose-50 border border-rose-200 rounded-lg">
          <span class="font-bold text-rose-700 block uppercase text-[10px]">Allergies</span>
          <p class="text-rose-900 mt-0.5">${escapeHtml(d.allergies || 'No known drug or food allergies')}</p>
        </div>
        <div class="p-3 bg-sky-50 border border-sky-200 rounded-lg">
          <span class="font-bold text-sky-700 block uppercase text-[10px]">Pre-Existing Conditions</span>
          <p class="text-sky-900 mt-0.5">${escapeHtml(d.existing_conditions || 'None reported')}</p>
        </div>
      </div>

      <!-- History Accordion / Tabs -->
      <div class="space-y-4">
        <!-- Prescriptions -->
        <div class="border border-slate-200 rounded-xl p-4">
          <div class="flex items-center justify-between mb-2">
            <h4 class="font-bold text-slate-800 text-xs uppercase tracking-wide">Prescription History (${pPrescriptions.length})</h4>
          </div>
          ${
            pPrescriptions.length === 0
              ? '<p class="text-xs text-slate-400">No prescriptions recorded yet.</p>'
              : `<div class="space-y-2">
                ${pPrescriptions
                  .map(
                    (rx) => `
                  <div class="p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <p class="font-bold text-slate-800">${escapeHtml(rx.data.diagnosis || 'General Prescription')}</p>
                      <p class="text-[10px] text-slate-500">Date: ${formatDate(rx.data.prescription_date)}</p>
                    </div>
                    <button onclick="window.ClinicApp.printPrescription('${rx.id}')" class="px-2.5 py-1 bg-white border border-slate-300 rounded font-medium text-slate-700 hover:bg-slate-100">Print / PDF</button>
                  </div>
                `
                  )
                  .join('')}
              </div>`
          }
        </div>

        <!-- Consultations History -->
        <div class="border border-slate-200 rounded-xl p-4">
          <h4 class="font-bold text-slate-800 text-xs uppercase tracking-wide mb-2">Consultation Notes (${pConsultations.length})</h4>
          ${
            pConsultations.length === 0
              ? '<p class="text-xs text-slate-400">No clinical notes recorded yet.</p>'
              : `<div class="space-y-2">
                ${pConsultations
                  .map(
                    (c) => `
                  <div class="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                    <div class="flex items-center justify-between mb-1">
                      <span class="font-bold text-slate-800">${escapeHtml(c.data.diagnosis)}</span>
                      <span class="text-[10px] text-slate-500">${formatDate(c.data.consultation_date)}</span>
                    </div>
                    <p class="text-slate-600"><strong>Complaints:</strong> ${escapeHtml(c.data.complaints)}</p>
                    ${c.data.treatment_notes ? `<p class="text-slate-600 mt-0.5"><strong>Plan:</strong> ${escapeHtml(c.data.treatment_notes)}</p>` : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>`
          }
        </div>

        <!-- Documents / Lab Vault -->
        <div class="border border-slate-200 rounded-xl p-4">
          <h4 class="font-bold text-slate-800 text-xs uppercase tracking-wide mb-2">Uploaded Lab Reports & Scans (${pDocuments.length})</h4>
          <div id="profile-docs-grid" class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            ${
              pDocuments.length === 0
                ? '<p class="text-xs text-slate-400 col-span-3">No uploaded files for this patient.</p>'
                : ''
            }
          </div>
        </div>
      </div>
    `;

    // Async load patient avatar
    if (d.photo_image_id) {
      fetchPrivateImageBlobUrl(d.photo_image_id).then((url) => {
        if (url) {
          const av = document.getElementById('view-profile-avatar');
          if (av) av.innerHTML = `<img src="${url}" class="w-full h-full object-cover">`;
        }
      });
    }

    // Async load profile documents
    if (pDocuments.length > 0) {
      const docGrid = document.getElementById('profile-docs-grid');
      docGrid.innerHTML = '';
      pDocuments.forEach((doc) => {
        const item = document.createElement('div');
        item.className = 'p-2 bg-slate-50 rounded-lg border border-slate-200 text-xs flex flex-col items-center justify-between';
        item.innerHTML = `
          <div id="prof-doc-img-${doc.id}" class="w-full h-24 bg-slate-200 rounded flex items-center justify-center text-slate-400 overflow-hidden mb-2">
            <span>Doc</span>
          </div>
          <p class="font-bold text-slate-800 text-center truncate w-full text-[11px]">${escapeHtml(doc.data.title)}</p>
          <button onclick="window.ClinicApp.viewDocumentPreview('${doc.id}')" class="text-teal-600 hover:underline text-[10px] mt-1">Open File</button>
        `;
        docGrid.appendChild(item);

        if (doc.data.image_id) {
          fetchPrivateImageBlobUrl(doc.data.image_id).then((url) => {
            if (url) {
              const el = document.getElementById(`prof-doc-img-${doc.id}`);
              if (el) el.innerHTML = `<img src="${url}" class="w-full h-full object-cover">`;
            }
          });
        }
      });
    }

    modal.classList.remove('hidden');
  }

  // --- 3. Appointment Management ---
  function renderAppointments() {
    const tbody = document.getElementById('appointments-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const dateFilter = document.getElementById('apt-filter-date')?.value || '';
    const statusFilter = document.getElementById('apt-filter-status')?.value || '';

    const filtered = state.appointments.filter((a) => {
      const matchesDate = !dateFilter || a.data.appointment_date === dateFilter;
      const matchesStatus = !statusFilter || a.data.status === statusFilter;
      return matchesDate && matchesStatus;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-8 text-slate-400">
            No appointment bookings match current filters.
          </td>
        </tr>
      `;
      return;
    }

    filtered.sort((a, b) => {
      const dComp = (b.data.appointment_date || '').localeCompare(a.data.appointment_date || '');
      if (dComp !== 0) return dComp;
      return (a.data.appointment_time || '').localeCompare(b.data.appointment_time || '');
    });

    filtered.forEach((apt) => {
      const d = apt.data;
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-3 px-4 font-semibold text-slate-700">
          ${formatDate(d.appointment_date)} <span class="text-xs text-teal-600 ml-1">@ ${escapeHtml(d.appointment_time)}</span>
        </td>
        <td class="py-3 px-3 font-medium text-slate-800">${escapeHtml(d.patient_name)}</td>
        <td class="py-3 px-3 text-slate-600">${escapeHtml(d.patient_phone || '-')}</td>
        <td class="py-3 px-3 text-slate-600 max-w-xs truncate">${escapeHtml(d.reason || '-')}</td>
        <td class="py-3 px-3 text-slate-600">${escapeHtml(d.consultation_type || 'General')}</td>
        <td class="py-3 px-3">
          <select onchange="window.ClinicApp.updateAppointmentStatus('${apt.id}', this.value)" class="text-[10px] font-semibold py-1 px-2 rounded-full border border-slate-200 status-${(d.status || 'scheduled').toLowerCase().replace(' ', '')}">
            <option value="Scheduled" ${d.status === 'Scheduled' ? 'selected' : ''}>Scheduled</option>
            <option value="Confirmed" ${d.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
            <option value="Completed" ${d.status === 'Completed' ? 'selected' : ''}>Completed</option>
            <option value="Cancelled" ${d.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
            <option value="No Show" ${d.status === 'No Show' ? 'selected' : ''}>No Show</option>
          </select>
        </td>
        <td class="py-3 px-4 text-right space-x-2">
          <button onclick="window.ClinicApp.startConsultationForPatient('${d.patient_id}', '${apt.id}')" class="text-xs text-teal-600 hover:underline font-medium">Consult</button>
          <button onclick="window.ClinicApp.deleteAppointment('${apt.id}')" class="text-xs text-rose-600 hover:underline font-medium">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function switchAppointmentTab(tab) {
    document.getElementById('apt-subview-list').classList.toggle('hidden', tab !== 'list');
    document.getElementById('apt-subview-calendar').classList.toggle('hidden', tab !== 'calendar');

    document.getElementById('tab-apt-list').className = tab === 'list' ? 'px-4 py-2 text-xs font-semibold tab-active' : 'px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700';
    document.getElementById('tab-apt-calendar').className = tab === 'calendar' ? 'px-4 py-2 text-xs font-semibold tab-active' : 'px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700';

    if (tab === 'calendar') {
      renderCalendar();
    }
  }

  function renderCalendar() {
    const grid = document.getElementById('cal-grid');
    const title = document.getElementById('cal-month-title');
    if (!grid || !title) return;
    grid.innerHTML = '';

    const curr = state.calendarMonth;
    const year = curr.getFullYear();
    const month = curr.getMonth();

    title.textContent = curr.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    // Leading blanks
    for (let i = 0; i < firstDayIndex; i++) {
      const blank = document.createElement('div');
      blank.className = 'bg-slate-50/50 min-h-[70px] rounded p-1 border border-transparent';
      grid.appendChild(blank);
    }

    // Days
    for (let day = 1; day <= totalDays; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayApts = state.appointments.filter((a) => a.data.appointment_date === dateStr);

      const cell = document.createElement('div');
      cell.className = 'bg-white min-h-[70px] rounded p-1.5 border border-slate-100 flex flex-col justify-between hover:border-teal-400 transition cursor-pointer';
      cell.onclick = () => {
        document.getElementById('apt-filter-date').value = dateStr;
        switchAppointmentTab('list');
        renderAppointments();
      };

      const dayNum = document.createElement('span');
      dayNum.className = 'text-xs font-bold text-slate-700';
      dayNum.textContent = day;

      const badgeWrap = document.createElement('div');
      badgeWrap.className = 'space-y-1';

      if (dayApts.length > 0) {
        const b = document.createElement('div');
        b.className = 'text-[9px] bg-teal-50 text-teal-700 font-semibold px-1 py-0.5 rounded truncate text-center';
        b.textContent = `${dayApts.length} Visits`;
        badgeWrap.appendChild(b);
      }

      cell.appendChild(dayNum);
      cell.appendChild(badgeWrap);
      grid.appendChild(cell);
    }
  }

  function changeCalendarMonth(offset) {
    state.calendarMonth.setMonth(state.calendarMonth.getMonth() + offset);
    renderCalendar();
  }

  function resetAppointmentFilters() {
    document.getElementById('apt-filter-date').value = '';
    document.getElementById('apt-filter-status').value = '';
    renderAppointments();
  }

  function openAppointmentModal(patientId = null) {
    const modal = document.getElementById('modal-appointment');
    const form = document.getElementById('form-appointment');
    form.reset();
    document.getElementById('appointment-record-id').value = '';
    document.getElementById('apt-date').value = getTodayString();
    if (patientId) {
      document.getElementById('apt-patient-id').value = patientId;
    }
    modal.classList.remove('hidden');
  }

  async function saveAppointmentForm(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-appointment');
    btn.disabled = true;
    btn.textContent = 'Scheduling...';

    const patientId = document.getElementById('apt-patient-id').value;
    const aptDate = document.getElementById('apt-date').value;
    const aptTime = document.getElementById('apt-time').value;
    const reason = document.getElementById('apt-reason').value.trim();
    const consultationType = document.getElementById('apt-type').value;
    const status = document.getElementById('apt-status').value;

    const patient = state.patients.find((p) => p.id === patientId);
    if (!patient) {
      showToast('Please select a valid registered patient', 'error');
      btn.disabled = false;
      btn.textContent = 'Confirm Booking';
      return;
    }

    // Prevent duplicate time slot for the doctor on same date
    const duplicate = state.appointments.find(
      (a) =>
        a.data.appointment_date === aptDate &&
        a.data.appointment_time === aptTime &&
        a.data.status !== 'Cancelled'
    );
    if (duplicate) {
      showToast('Slot already booked! Please select a different time or date.', 'error');
      btn.disabled = false;
      btn.textContent = 'Confirm Booking';
      return;
    }

    try {
      const aptData = {
        patient_id: patientId,
        patient_name: patient.data.full_name,
        patient_phone: patient.data.phone,
        appointment_date: aptDate,
        appointment_time: aptTime,
        consultation_type: consultationType,
        reason,
        status,
        notes: '',
        source: 'Doctor Office'
      };

      const newRec = await dataCreate('appointments', aptData);
      state.appointments.unshift(newRec);
      showToast('Appointment booked successfully', 'success');

      closeModal('modal-appointment');
      renderAppointments();
      renderDashboard();
    } catch (err) {
      showToast('Error booking appointment: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirm Booking';
    }
  }

  async function updateAppointmentStatus(aptId, newStatus) {
    const apt = state.appointments.find((a) => a.id === aptId);
    if (!apt) return;
    try {
      await dataUpdate(aptId, { status: newStatus });
      apt.data.status = newStatus;
      showToast(`Appointment status updated to ${newStatus}`, 'success');
      renderAppointments();
      renderDashboard();
    } catch (err) {
      showToast('Error updating status: ' + err.message, 'error');
    }
  }

  async function deleteAppointment(aptId) {
    if (!confirm('Cancel and delete this appointment?')) return;
    try {
      await dataDelete(aptId);
      state.appointments = state.appointments.filter((a) => a.id !== aptId);
      showToast('Appointment removed', 'info');
      renderAppointments();
      renderDashboard();
    } catch (err) {
      showToast('Error deleting appointment: ' + err.message, 'error');
    }
  }

  // --- 4. Consultation Management Module ---
  function renderConsultations() {
    const tbody = document.getElementById('consultations-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (state.consultations.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-8 text-slate-400">
            No consultation records found.
          </td>
        </tr>
      `;
      return;
    }

    state.consultations.forEach((cons) => {
      const d = cons.data;
      const patient = state.patients.find((p) => p.id === d.patient_id);
      const patientName = patient ? patient.data.full_name : 'Patient';

      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-3 px-4 font-semibold text-slate-700">${formatDate(d.consultation_date)}</td>
        <td class="py-3 px-3 font-medium text-slate-800">${escapeHtml(patientName)}</td>
        <td class="py-3 px-3 text-slate-600 max-w-xs truncate">${escapeHtml(d.complaints)}</td>
        <td class="py-3 px-3 font-semibold text-teal-700">${escapeHtml(d.diagnosis)}</td>
        <td class="py-3 px-3 text-slate-600">${formatDate(d.follow_up_date)}</td>
        <td class="py-3 px-4 text-right space-x-2">
          <button onclick="window.ClinicApp.openPrescriptionForConsultation('${cons.id}', '${d.patient_id}')" class="text-xs text-teal-600 hover:underline font-semibold">+ Rx</button>
          <button onclick="window.ClinicApp.deleteConsultation('${cons.id}')" class="text-xs text-rose-600 hover:underline font-medium">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function openConsultationModal(patientId = null, appointmentId = '') {
    const modal = document.getElementById('modal-consultation');
    const form = document.getElementById('form-consultation');
    form.reset();
    document.getElementById('consultation-record-id').value = '';
    document.getElementById('cons-date').value = getTodayString();
    if (patientId) {
      document.getElementById('cons-patient-id').value = patientId;
    }
    modal.classList.remove('hidden');
  }

  function startConsultationForPatient(patientId, appointmentId = '') {
    openConsultationModal(patientId, appointmentId);
  }

  async function saveConsultationForm(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-consultation');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const patientId = document.getElementById('cons-patient-id').value;
    const consDate = document.getElementById('cons-date').value;
    const complaints = document.getElementById('cons-complaints').value.trim();
    const observations = document.getElementById('cons-observations').value.trim();
    const diagnosis = document.getElementById('cons-diagnosis').value.trim();
    const treatmentNotes = document.getElementById('cons-notes').value.trim();
    const followUpDate = document.getElementById('cons-followup').value;

    try {
      const consData = {
        patient_id: patientId,
        appointment_id: '',
        consultation_date: consDate,
        complaints,
        symptoms: complaints,
        observations,
        diagnosis,
        treatment_notes: treatmentNotes,
        instructions: treatmentNotes,
        follow_up_date: followUpDate
      };

      const newRec = await dataCreate('consultations', consData);
      state.consultations.unshift(newRec);
      showToast('Consultation saved successfully', 'success');

      closeModal('modal-consultation');
      renderConsultations();
      renderDashboard();
    } catch (err) {
      showToast('Error saving consultation: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Consultation';
    }
  }

  async function deleteConsultation(id) {
    if (!confirm('Delete this clinical consultation record?')) return;
    try {
      await dataDelete(id);
      state.consultations = state.consultations.filter((c) => c.id !== id);
      showToast('Consultation deleted', 'info');
      renderConsultations();
      renderDashboard();
    } catch (err) {
      showToast('Error deleting consultation: ' + err.message, 'error');
    }
  }

  // --- 5. Digital Prescription System ---
  function renderPrescriptions() {
    const tbody = document.getElementById('prescriptions-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (state.prescriptions.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-8 text-slate-400">
            No digital prescriptions generated yet.
          </td>
        </tr>
      `;
      return;
    }

    state.prescriptions.forEach((rx) => {
      const d = rx.data;
      const patient = state.patients.find((p) => p.id === d.patient_id);
      const patientName = patient ? patient.data.full_name : 'Patient';

      let medCount = 0;
      try {
        const meds = JSON.parse(d.medicines_json || '[]');
        medCount = meds.length;
      } catch {}

      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-3 px-4 font-semibold text-slate-700">${formatDate(d.prescription_date)}</td>
        <td class="py-3 px-3 font-medium text-slate-800">${escapeHtml(patientName)}</td>
        <td class="py-3 px-3 font-semibold text-teal-700">${escapeHtml(d.diagnosis)}</td>
        <td class="py-3 px-3 text-slate-600">${medCount} medication(s)</td>
        <td class="py-3 px-3 text-slate-600">${formatDate(d.follow_up_date)}</td>
        <td class="py-3 px-4 text-right space-x-2">
          <button onclick="window.ClinicApp.printPrescription('${rx.id}')" class="text-xs text-sky-600 hover:underline font-semibold">Print / PDF</button>
          <button onclick="window.ClinicApp.deletePrescription('${rx.id}')" class="text-xs text-rose-600 hover:underline font-medium">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function addMedicineRow(med = { name: '', dose: '', freq: '1-0-1', duration: '5 days', note: 'After food' }) {
    const container = document.getElementById('rx-medicines-container');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200 text-xs';
    row.innerHTML = `
      <div class="col-span-4">
        <input type="text" placeholder="Medicine Name & Strength" value="${escapeHtml(med.name)}" class="med-name w-full px-2 py-1 border border-slate-200 rounded">
      </div>
      <div class="col-span-2">
        <input type="text" placeholder="Dosage (500mg)" value="${escapeHtml(med.dose)}" class="med-dose w-full px-2 py-1 border border-slate-200 rounded">
      </div>
      <div class="col-span-2">
        <input type="text" placeholder="Freq (1-0-1)" value="${escapeHtml(med.freq)}" class="med-freq w-full px-2 py-1 border border-slate-200 rounded">
      </div>
      <div class="col-span-2">
        <input type="text" placeholder="Duration (5d)" value="${escapeHtml(med.duration)}" class="med-duration w-full px-2 py-1 border border-slate-200 rounded">
      </div>
      <div class="col-span-2 flex items-center justify-between">
        <input type="text" placeholder="Notes (After food)" value="${escapeHtml(med.note)}" class="med-note w-full px-2 py-1 border border-slate-200 rounded mr-1">
        <button type="button" onclick="this.closest('.grid').remove()" class="text-rose-500 hover:text-rose-700 text-sm font-bold">&times;</button>
      </div>
    `;
    container.appendChild(row);
  }

  function openPrescriptionModal(patientId = null, defaultDiagnosis = '') {
    const modal = document.getElementById('modal-prescription');
    const form = document.getElementById('form-prescription');
    form.reset();
    document.getElementById('prescription-record-id').value = '';
    document.getElementById('rx-date').value = getTodayString();
    document.getElementById('rx-medicines-container').innerHTML = '';

    if (patientId) {
      document.getElementById('rx-patient-id').value = patientId;
    }
    if (defaultDiagnosis) {
      document.getElementById('rx-diagnosis').value = defaultDiagnosis;
    }

    // Add initial default medicine rows
    addMedicineRow({ name: 'Paracetamol 650mg', dose: '1 Tab', freq: '1-0-1', duration: '3 days', note: 'After food' });
    modal.classList.remove('hidden');
  }

  function openPrescriptionForConsultation(consId, patientId) {
    const cons = state.consultations.find((c) => c.id === consId);
    openPrescriptionModal(patientId, cons ? cons.data.diagnosis : '');
  }

  async function savePrescriptionForm(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-rx');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const patientId = document.getElementById('rx-patient-id').value;
    const rxDate = document.getElementById('rx-date').value;
    const diagnosis = document.getElementById('rx-diagnosis').value.trim();
    const instructions = document.getElementById('rx-instructions').value.trim();
    const followUp = document.getElementById('rx-followup').value;

    const medRows = document.querySelectorAll('#rx-medicines-container .grid');
    const medicines = [];
    medRows.forEach((r) => {
      const name = r.querySelector('.med-name').value.trim();
      const dose = r.querySelector('.med-dose').value.trim();
      const freq = r.querySelector('.med-freq').value.trim();
      const duration = r.querySelector('.med-duration').value.trim();
      const note = r.querySelector('.med-note').value.trim();
      if (name) {
        medicines.push({ name, dose, freq, duration, note });
      }
    });

    try {
      const rxData = {
        patient_id: patientId,
        consultation_id: '',
        prescription_date: rxDate,
        diagnosis,
        medicines_json: JSON.stringify(medicines),
        instructions,
        follow_up_date: followUp
      };

      const newRec = await dataCreate('prescriptions', rxData);
      state.prescriptions.unshift(newRec);
      showToast('Digital prescription saved', 'success');

      closeModal('modal-prescription');
      renderPrescriptions();
      renderDashboard();

      // Automatically offer print preview
      printPrescription(newRec.id);
    } catch (err) {
      showToast('Error saving prescription: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Prescription';
    }
  }

  async function printPrescription(rxId) {
    const rx = state.prescriptions.find((r) => r.id === rxId);
    if (!rx) return;

    const patient = state.patients.find((p) => p.id === rx.data.patient_id);
    const s = state.clinicSettings ? state.clinicSettings.data : {};
    let meds = [];
    try {
      meds = JSON.parse(rx.data.medicines_json || '[]');
    } catch {}

    let logoSrc = '';
    if (s.clinic_logo_id) {
      logoSrc = await fetchPrivateImageBlobUrl(s.clinic_logo_id);
    }

    const printContainer = document.getElementById('print-container');
    printContainer.innerHTML = `
      <div style="font-family: system-ui, sans-serif; max-width: 800px; margin: auto; padding: 20px; color: #1e293b;">
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0d9488; padding-bottom: 15px;">
          <div>
            ${logoSrc ? `<img src="${logoSrc}" style="height: 55px; margin-bottom: 8px;">` : ''}
            <h1 style="font-size: 22px; margin: 0; color: #0f2b48; font-weight: bold;">${escapeHtml(s.clinic_name || 'Apex Multispeciality Clinic')}</h1>
            <p style="font-size: 11px; margin: 2px 0; color: #64748b;">${escapeHtml(s.clinic_address || 'MG Road, Healthcare District')}</p>
            <p style="font-size: 11px; margin: 0; color: #64748b;">Phone: ${escapeHtml(s.phone || '+91 98765 43210')} | Email: ${escapeHtml(s.email || '')}</p>
          </div>
          <div style="text-align: right;">
            <h2 style="font-size: 16px; margin: 0; color: #0f2b48; font-weight: bold;">${escapeHtml(s.doctor_name || 'Dr. Doctor')}</h2>
            <p style="font-size: 12px; margin: 2px 0; color: #0d9488; font-weight: 600;">${escapeHtml(s.qualification || 'MBBS, MD')}</p>
            <p style="font-size: 11px; margin: 0; color: #64748b;">${escapeHtml(s.specialization || 'General Practitioner')}</p>
          </div>
        </div>

        <!-- Patient Demographics Bar -->
        <div style="display: flex; justify-content: space-between; background: #f8fafc; padding: 10px 14px; border-radius: 6px; margin: 15px 0; font-size: 12px;">
          <div>
            <strong>Patient Name:</strong> ${escapeHtml(patient ? patient.data.full_name : 'Patient')} | 
            <strong>Age/Gender:</strong> ${escapeHtml(patient ? patient.data.age : '-')} Yrs / ${escapeHtml(patient ? patient.data.gender : '-')}
          </div>
          <div>
            <strong>Date:</strong> ${formatDate(rx.data.prescription_date)} | 
            <strong>ID:</strong> ${escapeHtml(patient ? patient.data.patient_uid : '-')}
          </div>
        </div>

        <!-- Diagnosis Banner -->
        <div style="margin: 15px 0; font-size: 13px;">
          <strong style="color: #0f2b48;">Clinical Diagnosis:</strong> ${escapeHtml(rx.data.diagnosis)}
        </div>

        <!-- Rx Symbol & Medicines Table -->
        <div style="margin: 20px 0;">
          <h3 style="font-size: 20px; font-weight: bold; color: #0d9488; margin-bottom: 8px;">℞</h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 12px; text-align: left;">
            <thead>
              <tr style="border-bottom: 1.5px solid #cbd5e1; color: #475569; text-transform: uppercase; font-size: 10px;">
                <th style="padding: 6px;">#</th>
                <th style="padding: 6px;">Medicine & Dosage</th>
                <th style="padding: 6px;">Frequency</th>
                <th style="padding: 6px;">Duration</th>
                <th style="padding: 6px;">Instructions</th>
              </tr>
            </thead>
            <tbody>
              ${meds
                .map(
                  (m, idx) => `
                <tr style="border-bottom: 1px solid #f1f5f9;">
                  <td style="padding: 8px 6px;">${idx + 1}</td>
                  <td style="padding: 8px 6px; font-weight: 600;">${escapeHtml(m.name)} <span style="font-size: 10px; color: #64748b;">(${escapeHtml(m.dose || '-')})</span></td>
                  <td style="padding: 8px 6px;">${escapeHtml(m.freq || '-')}</td>
                  <td style="padding: 8px 6px;">${escapeHtml(m.duration || '-')}</td>
                  <td style="padding: 8px 6px; color: #475569;">${escapeHtml(m.note || '-')}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <!-- General Advice & Follow-up -->
        <div style="margin-top: 25px; padding: 12px; background: #fafafa; border-left: 3px solid #0d9488; font-size: 11px;">
          <p style="margin: 0 0 4px 0;"><strong>Instructions / Advice:</strong> ${escapeHtml(rx.data.instructions || 'Continue prescribed courses; maintain proper hydration.')}</p>
          ${rx.data.follow_up_date ? `<p style="margin: 0;"><strong>Next Follow-up Review:</strong> ${formatDate(rx.data.follow_up_date)}</p>` : ''}
        </div>

        <!-- Doctor Signature Footer -->
        <div style="margin-top: 50px; display: flex; justify-content: flex-end; text-align: center;">
          <div style="border-top: 1px solid #94a3b8; width: 200px; padding-top: 6px; font-size: 11px;">
            <p style="margin: 0; font-weight: bold; color: #0f2b48;">${escapeHtml(s.doctor_name || 'Doctor Signature')}</p>
            <p style="margin: 0; font-size: 10px; color: #64748b;">Authorised Medical Practitioner</p>
          </div>
        </div>
      </div>
    `;

    printContainer.classList.remove('hidden');
    window.print();
    setTimeout(() => {
      printContainer.classList.add('hidden');
    }, 1000);
  }

  async function deletePrescription(rxId) {
    if (!confirm('Delete this prescription?')) return;
    try {
      await dataDelete(rxId);
      state.prescriptions = state.prescriptions.filter((r) => r.id !== rxId);
      showToast('Prescription removed', 'info');
      renderPrescriptions();
      renderDashboard();
    } catch (err) {
      showToast('Error deleting prescription: ' + err.message, 'error');
    }
  }

  // --- 6. Medical Documents / Reports Vault ---
  function renderDocumentsGrid() {
    const grid = document.getElementById('documents-grid');
    if (!grid) return;
    grid.innerHTML = '';

    if (state.documents.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full text-center py-12 bg-white rounded-xl border border-slate-200 p-6">
          <svg class="w-12 h-12 text-slate-300 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
          <p class="text-sm font-semibold text-slate-700">No Medical Documents Uploaded</p>
          <p class="text-xs text-slate-400 mt-1">Upload patient lab reports, X-rays and clinical scans for persistent cloud archival.</p>
        </div>
      `;
      return;
    }

    state.documents.forEach((doc) => {
      const d = doc.data;
      const patient = state.patients.find((p) => p.id === d.patient_id);
      const patientName = patient ? patient.data.full_name : 'Unknown Patient';

      const card = document.createElement('div');
      card.className = 'bg-white rounded-xl border border-slate-200 card-shadow p-3.5 flex flex-col justify-between';
      card.innerHTML = `
        <div>
          <div id="doc-thumb-${doc.id}" class="w-full h-36 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 overflow-hidden mb-3 border border-slate-100">
            <svg class="w-8 h-8 animate-pulse text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
          </div>
          <span class="text-[10px] uppercase font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full inline-block mb-1">${escapeHtml(d.doc_type || 'Report')}</span>
          <h4 class="font-bold text-slate-800 text-sm truncate" title="${escapeHtml(d.title)}">${escapeHtml(d.title)}</h4>
          <p class="text-xs text-slate-600 mt-0.5">Patient: <strong class="text-slate-800">${escapeHtml(patientName)}</strong></p>
          <p class="text-[10px] text-slate-400">Date: ${formatDate(d.upload_date)}</p>
        </div>
        <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <button onclick="window.ClinicApp.viewDocumentPreview('${doc.id}')" class="text-teal-600 font-semibold hover:underline">View File</button>
          <button onclick="window.ClinicApp.deleteMedicalDocument('${doc.id}')" class="text-rose-500 hover:text-rose-700">Delete</button>
        </div>
      `;
      grid.appendChild(card);

      if (d.image_id) {
        fetchPrivateImageBlobUrl(d.image_id).then((url) => {
          if (url) {
            const el = document.getElementById(`doc-thumb-${doc.id}`);
            if (el) el.innerHTML = `<img src="${url}" class="w-full h-full object-cover">`;
          }
        });
      }
    });
  }

  function openDocumentUploadModal(patientId = null) {
    const modal = document.getElementById('modal-document');
    const form = document.getElementById('form-document');
    form.reset();
    if (patientId) {
      document.getElementById('doc-patient-id').value = patientId;
    }
    modal.classList.remove('hidden');
  }

  async function saveDocumentForm(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-upload-doc');
    btn.disabled = true;
    btn.textContent = 'Uploading to Cloud...';

    const patientId = document.getElementById('doc-patient-id').value;
    const title = document.getElementById('doc-title').value.trim();
    const docType = document.getElementById('doc-type').value;
    const notes = document.getElementById('doc-notes').value.trim();
    const fileInput = document.getElementById('doc-file-input');

    if (!fileInput.files || !fileInput.files[0]) {
      showToast('Please select a file to upload', 'error');
      btn.disabled = false;
      btn.textContent = 'Upload & Save';
      return;
    }

    try {
      const imageId = await uploadImageToWorker(fileInput.files[0]);
      const docData = {
        patient_id: patientId,
        title,
        doc_type: docType,
        upload_date: getTodayString(),
        image_id: imageId,
        file_size: fileInput.files[0].size,
        notes
      };

      const newRec = await dataCreate('medical_documents', docData);
      state.documents.unshift(newRec);
      showToast('Medical document uploaded & linked to patient', 'success');

      closeModal('modal-document');
      renderDocumentsGrid();
    } catch (err) {
      showToast('Document upload failed: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Upload & Save';
    }
  }

  async function viewDocumentPreview(docId) {
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc || !doc.data.image_id) return;
    const url = await fetchPrivateImageBlobUrl(doc.data.image_id);
    if (url) {
      window.open(url, '_blank');
    } else {
      showToast('Unable to open private file', 'error');
    }
  }

  async function deleteMedicalDocument(docId) {
    if (!confirm('Permanently delete this medical report?')) return;
    try {
      await dataDelete(docId);
      state.documents = state.documents.filter((d) => d.id !== docId);
      showToast('Document removed', 'info');
      renderDocumentsGrid();
    } catch (err) {
      showToast('Error removing document: ' + err.message, 'error');
    }
  }

  // --- 7. Fees, Payments & Invoices Engine ---
  function renderPayments() {
    const tbody = document.getElementById('payments-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    let totalCollected = 0;
    let totalPending = 0;
    let totalInvoiced = 0;

    state.payments.forEach((p) => {
      const paid = Number(p.data.amount_paid) || 0;
      const fee = Number(p.data.total_fee) || 0;
      const pend = Number(p.data.pending_amount) || 0;
      totalCollected += paid;
      totalInvoiced += fee;
      totalPending += pend;
    });

    document.getElementById('billing-total-collected').textContent = formatINR(totalCollected);
    document.getElementById('billing-total-pending').textContent = formatINR(totalPending);
    document.getElementById('billing-total-invoiced').textContent = formatINR(totalInvoiced);

    if (state.payments.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9" class="text-center py-8 text-slate-400">
            No fee or billing transactions recorded yet.
          </td>
        </tr>
      `;
      return;
    }

    state.payments.forEach((p) => {
      const d = p.data;
      const patient = state.patients.find((pt) => pt.id === d.patient_id);
      const patientName = patient ? patient.data.full_name : 'Patient';

      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-3 px-4 font-mono font-semibold text-slate-700">${escapeHtml(d.receipt_number || p.id.slice(0, 6))}</td>
        <td class="py-3 px-3 text-slate-600">${formatDate(d.payment_date)}</td>
        <td class="py-3 px-3 font-medium text-slate-800">${escapeHtml(patientName)}</td>
        <td class="py-3 px-3 font-semibold text-slate-800">${formatINR(d.total_fee)}</td>
        <td class="py-3 px-3 font-semibold text-emerald-700">${formatINR(d.amount_paid)}</td>
        <td class="py-3 px-3 font-semibold ${Number(d.pending_amount) > 0 ? 'text-amber-600' : 'text-slate-400'}">${formatINR(d.pending_amount)}</td>
        <td class="py-3 px-3 text-slate-600">${escapeHtml(d.payment_method)}</td>
        <td class="py-3 px-3">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${d.payment_status === 'Paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">
            ${escapeHtml(d.payment_status || 'Partial')}
          </span>
        </td>
        <td class="py-3 px-4 text-right space-x-2">
          <button onclick="window.ClinicApp.printPaymentReceipt('${p.id}')" class="text-xs text-sky-600 hover:underline font-semibold">Receipt</button>
          <button onclick="window.ClinicApp.deletePayment('${p.id}')" class="text-xs text-rose-600 hover:underline font-medium">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function openPaymentModal(patientId = null, prefilledFee = null) {
    const modal = document.getElementById('modal-payment');
    const form = document.getElementById('form-payment');
    form.reset();
    document.getElementById('payment-record-id').value = '';
    document.getElementById('pay-date').value = getTodayString();

    const defFee = prefilledFee !== null ? prefilledFee : (state.clinicSettings ? state.clinicSettings.data.default_fee || 500 : 500);
    document.getElementById('pay-total-fee').value = defFee;
    document.getElementById('pay-amount-paid').value = defFee;
    updatePendingFeeCalculation();

    if (patientId) {
      document.getElementById('pay-patient-id').value = patientId;
    }
    modal.classList.remove('hidden');
  }

  function updatePendingFeeCalculation() {
    const total = Number(document.getElementById('pay-total-fee').value) || 0;
    const paid = Number(document.getElementById('pay-amount-paid').value) || 0;
    const pending = Math.max(0, total - paid);
    document.getElementById('pay-calculated-pending').textContent = formatINR(pending);
  }

  async function savePaymentForm(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-payment');
    btn.disabled = true;
    btn.textContent = 'Recording...';

    const patientId = document.getElementById('pay-patient-id').value;
    const totalFee = Number(document.getElementById('pay-total-fee').value) || 0;
    const amountPaid = Number(document.getElementById('pay-amount-paid').value) || 0;
    const pendingAmount = Math.max(0, totalFee - amountPaid);
    const method = document.getElementById('pay-method').value;
    const payDate = document.getElementById('pay-date').value;
    const notes = document.getElementById('pay-notes').value.trim();

    const paymentStatus = pendingAmount === 0 ? 'Paid' : amountPaid === 0 ? 'Unpaid' : 'Partial';
    const receiptNum = `RCP-${Date.now().toString().slice(-6)}`;

    try {
      const payData = {
        patient_id: patientId,
        consultation_id: '',
        total_fee: totalFee,
        amount_paid: amountPaid,
        pending_amount: pendingAmount,
        payment_method: method,
        payment_date: payDate,
        payment_status: paymentStatus,
        receipt_number: receiptNum,
        notes
      };

      const newRec = await dataCreate('payments', payData);
      state.payments.unshift(newRec);
      showToast('Payment recorded successfully', 'success');

      closeModal('modal-payment');
      renderPayments();
      renderDashboard();

      // Offer receipt print
      printPaymentReceipt(newRec.id);
    } catch (err) {
      showToast('Error recording payment: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save & Generate Receipt';
    }
  }

  async function printPaymentReceipt(payId) {
    const pay = state.payments.find((p) => p.id === payId);
    if (!pay) return;

    const patient = state.patients.find((pt) => pt.id === pay.data.patient_id);
    const s = state.clinicSettings ? state.clinicSettings.data : {};
    let logoSrc = '';
    if (s.clinic_logo_id) {
      logoSrc = await fetchPrivateImageBlobUrl(s.clinic_logo_id);
    }

    const printContainer = document.getElementById('print-container');
    printContainer.innerHTML = `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: auto; padding: 25px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 15px;">
          ${logoSrc ? `<img src="${logoSrc}" style="height: 50px; margin-bottom: 5px;">` : ''}
          <h2 style="margin: 0; color: #0f2b48; font-size: 18px;">${escapeHtml(s.clinic_name || 'ClinicCare Center')}</h2>
          <p style="margin: 2px 0; font-size: 11px; color: #64748b;">${escapeHtml(s.clinic_address || 'MG Road, City')}</p>
          <p style="margin: 0; font-size: 11px; color: #64748b;">Phone: ${escapeHtml(s.phone || '')}</p>
          <h3 style="margin: 12px 0 0; font-size: 14px; text-transform: uppercase; color: #0d9488;">Official Payment Receipt</h3>
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 11px; margin: 15px 0;">
          <div>
            <strong>Receipt No:</strong> ${escapeHtml(pay.data.receipt_number || pay.id)}<br>
            <strong>Date:</strong> ${formatDate(pay.data.payment_date)}
          </div>
          <div style="text-align: right;">
            <strong>Patient Name:</strong> ${escapeHtml(patient ? patient.data.full_name : 'Patient')}<br>
            <strong>Patient ID:</strong> ${escapeHtml(patient ? patient.data.patient_uid : '-')}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin: 15px 0;">
          <thead>
            <tr style="border-bottom: 1px solid #cbd5e1; text-align: left; background: #f8fafc;">
              <th style="padding: 8px;">Description</th>
              <th style="padding: 8px; text-align: right;">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding: 10px 8px;">Doctor Consultation & Clinical Service Fee</td>
              <td style="padding: 10px 8px; text-align: right; font-weight: bold;">${formatINR(pay.data.total_fee)}</td>
            </tr>
            <tr style="border-top: 1px solid #e2e8f0; font-weight: bold;">
              <td style="padding: 8px;">Amount Paid (${escapeHtml(pay.data.payment_method)})</td>
              <td style="padding: 8px; text-align: right; color: #059669;">${formatINR(pay.data.amount_paid)}</td>
            </tr>
            <tr style="font-weight: bold;">
              <td style="padding: 8px;">Outstanding Balance Due</td>
              <td style="padding: 8px; text-align: right; color: #d97706;">${formatINR(pay.data.pending_amount)}</td>
            </tr>
          </tbody>
        </table>

        <div style="font-size: 10px; color: #64748b; text-align: center; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 10px;">
          Thank you for choosing ${escapeHtml(s.clinic_name || 'ClinicCare')}. Get well soon!
        </div>
      </div>
    `;

    printContainer.classList.remove('hidden');
    window.print();
    setTimeout(() => {
      printContainer.classList.add('hidden');
    }, 1000);
  }

  async function deletePayment(payId) {
    if (!confirm('Delete this payment transaction record?')) return;
    try {
      await dataDelete(payId);
      state.payments = state.payments.filter((p) => p.id !== payId);
      showToast('Payment record removed', 'info');
      renderPayments();
      renderDashboard();
    } catch (err) {
      showToast('Error removing payment: ' + err.message, 'error');
    }
  }

  // --- 8. Follow-up Tracking & WhatsApp Reminders ---
  function renderFollowups() {
    const upcomingContainer = document.getElementById('followups-upcoming-list');
    const overdueContainer = document.getElementById('followups-overdue-list');
    if (!upcomingContainer || !overdueContainer) return;

    upcomingContainer.innerHTML = '';
    overdueContainer.innerHTML = '';

    const today = getTodayString();
    const upcoming = [];
    const overdue = [];

    state.consultations.forEach((c) => {
      const fDate = c.data.follow_up_date;
      if (!fDate) return;

      const patient = state.patients.find((p) => p.id === c.data.patient_id);
      const item = {
        consId: c.id,
        patientId: c.data.patient_id,
        patientName: patient ? patient.data.full_name : 'Patient',
        phone: patient ? patient.data.phone : '',
        followUpDate: fDate,
        diagnosis: c.data.diagnosis
      };

      if (fDate >= today) {
        upcoming.push(item);
      } else {
        overdue.push(item);
      }
    });

    if (upcoming.length === 0) {
      upcomingContainer.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">No upcoming follow-up reviews scheduled.</p>`;
    } else {
      upcoming.sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
      upcoming.forEach((item) => {
        upcomingContainer.appendChild(createFollowupItemCard(item, false));
      });
    }

    if (overdue.length === 0) {
      overdueContainer.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">No overdue follow-ups! Great patient adherence.</p>`;
    } else {
      overdue.sort((a, b) => b.followUpDate.localeCompare(a.followUpDate));
      overdue.forEach((item) => {
        overdueContainer.appendChild(createFollowupItemCard(item, true));
      });
    }
  }

  function createFollowupItemCard(item, isOverdue) {
    const card = document.createElement('div');
    card.className = `p-3.5 rounded-xl border ${isOverdue ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-50 border-slate-200'} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs`;

    const clinic = state.clinicSettings ? state.clinicSettings.data.clinic_name : 'ClinicCare';
    const cleanPhone = (item.phone || '').replace(/\D/g, '');
    const reminderMsg = encodeURIComponent(
      `Hello ${item.patientName}, this is a gentle reminder from ${clinic} regarding your scheduled clinical follow-up review on ${formatDate(item.followUpDate)}. Please contact us to confirm your time slot.`
    );
    const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${reminderMsg}` : `https://wa.me/?text=${reminderMsg}`;

    card.innerHTML = `
      <div>
        <h4 class="font-bold text-slate-800">${escapeHtml(item.patientName)}</h4>
        <p class="text-[11px] text-slate-500">Diagnosis: ${escapeHtml(item.diagnosis || 'Review')} | Phone: ${escapeHtml(item.phone || 'N/A')}</p>
        <span class="inline-block mt-1 font-semibold text-[10px] ${isOverdue ? 'text-rose-600' : 'text-teal-700'}">
          Scheduled: ${formatDate(item.followUpDate)} ${isOverdue ? '(Overdue)' : ''}
        </span>
      </div>
      <div class="flex items-center gap-2 self-end sm:self-center">
        <a href="${waUrl}" target="_blank" class="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium flex items-center gap-1 text-[11px] transition shadow-xs">
          <span>WhatsApp Reminder</span>
        </a>
        <button onclick="window.ClinicApp.openAppointmentModal('${item.patientId}')" class="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg font-medium text-[11px]">
          Book Slot
        </button>
      </div>
    `;
    return card;
  }

  // --- 9. Clinic Reports & CSV Export ---
  function renderReports() {
    const totalConsultations = state.consultations.length;
    const totalRx = state.prescriptions.length;
    const totalInvoices = state.payments.length;
    let lifetimeRev = 0;

    state.payments.forEach((p) => {
      lifetimeRev += Number(p.data.amount_paid) || 0;
    });

    document.getElementById('rep-total-consultations').textContent = totalConsultations;
    document.getElementById('rep-total-prescriptions').textContent = totalRx;
    document.getElementById('rep-total-invoices').textContent = totalInvoices;
    document.getElementById('rep-lifetime-revenue').textContent = formatINR(lifetimeRev);

    // Activity Table
    const tbody = document.getElementById('reports-activity-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const combinedActivity = [];

    state.appointments.forEach((a) => {
      combinedActivity.push({
        date: a.data.appointment_date,
        type: 'Appointment',
        patient: a.data.patient_name,
        details: `${a.data.consultation_type || 'Visit'} - ${a.data.status}`,
        amount: '-'
      });
    });

    state.payments.forEach((p) => {
      const pt = state.patients.find((x) => x.id === p.data.patient_id);
      combinedActivity.push({
        date: p.data.payment_date,
        type: 'Payment Fee',
        patient: pt ? pt.data.full_name : 'Patient',
        details: `Receipt #${p.data.receipt_number || p.id.slice(0, 5)} (${p.data.payment_method})`,
        amount: formatINR(p.data.amount_paid)
      });
    });

    combinedActivity.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    if (combinedActivity.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-400">No activity recorded yet.</td></tr>`;
      return;
    }

    combinedActivity.slice(0, 30).forEach((item) => {
      const tr = document.createElement('tr');
      tr.className = 'border-b border-slate-100 hover:bg-slate-50';
      tr.innerHTML = `
        <td class="py-2.5 px-3 text-slate-600">${formatDate(item.date)}</td>
        <td class="py-2.5 px-3 font-semibold text-slate-700">${escapeHtml(item.type)}</td>
        <td class="py-2.5 px-3 font-medium text-slate-800">${escapeHtml(item.patient)}</td>
        <td class="py-2.5 px-3 text-slate-600">${escapeHtml(item.details)}</td>
        <td class="py-2.5 px-3 text-right font-semibold text-emerald-700">${escapeHtml(item.amount)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function exportReportCSV() {
    let csv = 'Type,Date,Patient,Details,Amount_INR\n';
    state.payments.forEach((p) => {
      const pt = state.patients.find((x) => x.id === p.data.patient_id);
      const name = (pt ? pt.data.full_name : 'Patient').replace(/"/g, '""');
      const det = (p.data.notes || p.data.payment_method).replace(/"/g, '""');
      csv += `"Payment","${p.data.payment_date}","${name}","${det}","${p.data.amount_paid}"\n`;
    });

    state.appointments.forEach((a) => {
      const name = (a.data.patient_name || '').replace(/"/g, '""');
      const det = (a.data.reason || a.data.status).replace(/"/g, '""');
      csv += `"Appointment","${a.data.appointment_date}","${name}","${det}","0"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cliniccare_report_${getTodayString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Clinic report CSV downloaded', 'success');
  }

  // --- 10. Clinic Settings & Profile Management ---
  function populateSettingsForm() {
    const s = state.clinicSettings ? state.clinicSettings.data : null;
    if (!s) return;

    document.getElementById('settings-doctor-name').value = s.doctor_name || '';
    document.getElementById('settings-clinic-name').value = s.clinic_name || '';
    document.getElementById('settings-qualification').value = s.qualification || '';
    document.getElementById('settings-specialization').value = s.specialization || '';
    document.getElementById('settings-default-fee').value = s.default_fee || 500;
    document.getElementById('settings-phone').value = s.phone || '';
    document.getElementById('settings-email').value = s.email || '';
    document.getElementById('settings-address').value = s.clinic_address || '';

    if (s.clinic_logo_id) {
      fetchPrivateImageBlobUrl(s.clinic_logo_id).then((url) => {
        if (url) {
          const img = document.getElementById('img-clinic-logo-preview');
          img.src = url;
          img.classList.remove('hidden');
          document.getElementById('txt-no-logo').classList.add('hidden');
        }
      });
    }

    if (s.profile_image_id) {
      fetchPrivateImageBlobUrl(s.profile_image_id).then((url) => {
        if (url) {
          const img = document.getElementById('img-doc-avatar-preview');
          img.src = url;
          img.classList.remove('hidden');
          document.getElementById('txt-no-avatar').classList.add('hidden');
        }
      });
    }
  }

  async function saveClinicSettings(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-settings');
    btn.disabled = true;
    btn.textContent = 'Saving Settings...';

    const logoInput = document.getElementById('file-clinic-logo');
    const avatarInput = document.getElementById('file-doc-avatar');

    try {
      let logoId = state.clinicSettings ? state.clinicSettings.data.clinic_logo_id || '' : '';
      let avatarId = state.clinicSettings ? state.clinicSettings.data.profile_image_id || '' : '';

      if (logoInput.files && logoInput.files[0]) {
        logoId = await uploadImageToWorker(logoInput.files[0]);
      }
      if (avatarInput.files && avatarInput.files[0]) {
        avatarId = await uploadImageToWorker(avatarInput.files[0]);
      }

      const settingsData = {
        doctor_name: document.getElementById('settings-doctor-name').value.trim(),
        clinic_name: document.getElementById('settings-clinic-name').value.trim(),
        qualification: document.getElementById('settings-qualification').value.trim(),
        specialization: document.getElementById('settings-specialization').value.trim(),
        default_fee: Number(document.getElementById('settings-default-fee').value) || 500,
        phone: document.getElementById('settings-phone').value.trim(),
        email: document.getElementById('settings-email').value.trim(),
        clinic_address: document.getElementById('settings-address').value.trim(),
        clinic_logo_id: logoId,
        profile_image_id: avatarId
      };

      if (state.clinicSettings && state.clinicSettings.id) {
        await dataUpdate(state.clinicSettings.id, settingsData);
        state.clinicSettings.data = settingsData;
      } else {
        const created = await dataCreate('clinic_settings', settingsData);
        state.clinicSettings = created;
      }

      showToast('Clinic settings updated successfully!', 'success');
      updateSidebarAndBranding();
    } catch (err) {
      showToast('Error saving settings: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Clinic Settings';
    }
  }

  // --- 11. Public Patient Booking Portal Simulation ---
  function openPublicPortalModal() {
    const modal = document.getElementById('modal-public-booking');
    const clinicSlug = (state.clinicSettings ? state.clinicSettings.data.clinic_name : 'apex')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-');
    document.getElementById('public-portal-url-display').textContent = `${window.location.origin}/book/${clinicSlug}`;
    document.getElementById('public-apt-date').value = getTodayString();
    modal.classList.remove('hidden');
  }

  function copyPublicBookingLink() {
    const text = document.getElementById('public-portal-url-display').textContent;
    navigator.clipboard.writeText(text).then(() => {
      showToast('Public booking link copied to clipboard!', 'success');
    });
  }

  async function handlePublicBookingSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('public-patient-name').value.trim();
    const phone = document.getElementById('public-patient-phone').value.trim();
    const aptDate = document.getElementById('public-apt-date').value;
    const aptTime = document.getElementById('public-apt-time').value;
    const reason = document.getElementById('public-apt-reason').value.trim();

    // Check if patient exists or auto create temporary patient record
    let patient = state.patients.find((p) => p.data.phone === phone);
    try {
      if (!patient) {
        const pData = {
          full_name: name,
          phone,
          dob: '',
          age: 30,
          gender: 'Other',
          blood_group: '',
          emergency_contact: '',
          address: 'Online Booking Request',
          allergies: '',
          existing_conditions: '',
          notes: 'Registered via Public Portal',
          photo_image_id: '',
          patient_uid: `PT-${Math.floor(1000 + Math.random() * 9000)}`
        };
        patient = await dataCreate('patients', pData);
        state.patients.unshift(patient);
      }

      const aptData = {
        patient_id: patient.id,
        patient_name: name,
        patient_phone: phone,
        appointment_date: aptDate,
        appointment_time: aptTime,
        consultation_type: 'Online Request',
        reason,
        status: 'Scheduled',
        notes: 'Requested via public patient booking link',
        source: 'Public Portal'
      };

      const newApt = await dataCreate('appointments', aptData);
      state.appointments.unshift(newApt);
      showToast('Appointment request confirmed and saved to cloud!', 'success');

      closeModal('modal-public-booking');
      document.getElementById('form-public-booking').reset();
      renderAppointments();
      renderDashboard();
    } catch (err) {
      showToast('Booking failed: ' + err.message, 'error');
    }
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
  }

  // Global Binding
  window.ClinicApp = {
    switchView,
    closeModal,
    openPatientModal,
    editPatient: openPatientModal,
    deletePatient,
    viewPatientProfile,
    openAppointmentModal,
    deleteAppointment,
    updateAppointmentStatus,
    switchAppointmentTab,
    changeCalendarMonth,
    resetAppointmentFilters,
    openConsultationModal,
    startConsultationForPatient,
    deleteConsultation,
    openPrescriptionModal,
    openPrescriptionForConsultation,
    printPrescription,
    deletePrescription,
    openDocumentUploadModal,
    viewDocumentPreview,
    deleteMedicalDocument,
    openPaymentModal,
    printPaymentReceipt,
    deletePayment,
    exportReportCSV,
    openPublicPortalModal,
    copyPublicBookingLink
  };

  // --- Event Listeners Initialization ---
  document.addEventListener('DOMContentLoaded', async () => {
    // Read app id from app-meta.json dynamically
    try {
      const metaRes = await fetch('app-meta.json');
      const meta = await metaRes.json();
      if (meta && meta.app_name) {
        state.appId = meta.app_name;
      }
    } catch (e) {
      console.warn('app-meta read:', e);
    }

    // Navigation click bindings
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.getAttribute('data-view');
        switchView(v);
      });
    });

    // Mobile "More" action
    document.getElementById('mobile-menu-more-btn')?.addEventListener('click', () => {
      switchView('settings');
    });

    // Auth screen tab switchers
    document.getElementById('btn-show-register')?.addEventListener('click', () => showAuthSubView('register'));
    document.getElementById('btn-show-login')?.addEventListener('click', () => showAuthSubView('login'));
    document.getElementById('btn-show-forgot')?.addEventListener('click', () => showAuthSubView('forgot'));
    document.getElementById('btn-cancel-forgot')?.addEventListener('click', () => showAuthSubView('login'));

    // Auth Form Submits
    document.getElementById('form-login')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const pass = document.getElementById('login-password').value;
      const btn = document.getElementById('btn-login-submit');
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        await handleLogin(email, pass);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });

    document.getElementById('form-register')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-register-submit');
      btn.disabled = true;
      btn.textContent = 'Creating Clinic...';
      const doctorData = {
        doctor_name: document.getElementById('reg-name').value.trim(),
        email: document.getElementById('reg-email').value.trim(),
        phone: document.getElementById('reg-phone').value.trim(),
        clinic_name: document.getElementById('reg-clinic-name').value.trim(),
        qualification: document.getElementById('reg-qualification').value.trim(),
        specialization: document.getElementById('reg-specialization').value.trim(),
        clinic_address: document.getElementById('reg-address').value.trim(),
        password: document.getElementById('reg-password').value
      };

      try {
        await handleRegister(doctorData);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create Clinic Workspace';
      }
    });

    document.getElementById('form-forgot-request')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('forgot-email').value.trim();
      try {
        await handleRequestOTP(email);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('form-forgot-reset')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('forgot-email').value.trim();
      const otp = document.getElementById('reset-otp').value.trim();
      const newPass = document.getElementById('reset-new-password').value;
      try {
        await handleResetPassword(email, otp, newPass);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('btn-logout')?.addEventListener('click', handleLogout);

    // Header Quick Action Buttons
    document.getElementById('header-btn-quick-appointment')?.addEventListener('click', () => openAppointmentModal());
    document.getElementById('header-btn-quick-patient')?.addEventListener('click', () => openPatientModal());
    document.getElementById('btn-open-public-portal')?.addEventListener('click', openPublicPortalModal);

    // Modal Form Submissions
    document.getElementById('form-patient')?.addEventListener('submit', savePatientForm);
    document.getElementById('form-appointment')?.addEventListener('submit', saveAppointmentForm);
    document.getElementById('form-consultation')?.addEventListener('submit', saveConsultationForm);
    document.getElementById('form-prescription')?.addEventListener('submit', savePrescriptionForm);
    document.getElementById('form-document')?.addEventListener('submit', saveDocumentForm);
    document.getElementById('form-payment')?.addEventListener('submit', savePaymentForm);
    document.getElementById('form-clinic-settings')?.addEventListener('submit', saveClinicSettings);
    document.getElementById('form-public-booking')?.addEventListener('submit', handlePublicBookingSubmit);

    // Interactive Dynamic Calculations
    document.getElementById('pay-total-fee')?.addEventListener('input', updatePendingFeeCalculation);
    document.getElementById('pay-amount-paid')?.addEventListener('input', updatePendingFeeCalculation);
    document.getElementById('btn-add-medicine-row')?.addEventListener('click', () => addMedicineRow());

    // Search and Filters
    document.getElementById('patient-search-input')?.addEventListener('input', renderPatientsTable);
    document.getElementById('patient-filter-gender')?.addEventListener('change', renderPatientsTable);
    document.getElementById('apt-filter-date')?.addEventListener('change', renderAppointments);
    document.getElementById('apt-filter-status')?.addEventListener('change', renderAppointments);
    document.getElementById('global-patient-search')?.addEventListener('input', (e) => {
      const val = e.target.value;
      switchView('patients');
      const input = document.getElementById('patient-search-input');
      if (input) {
        input.value = val;
        renderPatientsTable();
      }
    });

    // Auto-calculate DOB from Age
    document.getElementById('p-age')?.addEventListener('input', (e) => {
      const age = parseInt(e.target.value, 10);
      if (!isNaN(age) && age > 0) {
        const year = new Date().getFullYear() - age;
        document.getElementById('p-dob').value = `${year}-01-01`;
      }
    });

    // Auto Session Re-Hydration
    const savedToken = localStorage.getItem('cliniccare_token');
    const savedUser = localStorage.getItem('cliniccare_user');
    if (savedToken) {
      state.token = savedToken;
      try {
        state.user = JSON.parse(savedUser || '{}');
      } catch {
        state.user = { email: 'Doctor' };
      }
      switchAuthToApp();
      await loadInitialData();
    } else {
      switchAppToAuth();
    }
  });
})();