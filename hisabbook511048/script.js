/**
 * HisabBook - Modern Daily Expense Tracker
 * Features:
 * - Auth (Register, Login, Logout, Forgot Password OTP)
 * - Offline Deterministic Financial Calculations (Indian Rupee formatting)
 * - Strict Available Balance Validation for Expenses (blocks expenses > available balance)
 * - Private Image Worker (Canvas local compression <200KB, Auth Bearer retrieval)
 * - Generic Cloud Backend CRUD (POST/GET/PUT/DELETE /data)
 */

(function () {
  'use strict';

  // --- CONFIGURATION CONSTANTS ---
  const API_BASE_URL = 'https://trumpledroid-api.cloudbeta28624.workers.dev';
  const IMAGE_WORKER_URL = 'https://trumpledroid-image.cloudbeta28624.workers.dev';
  const APP_ID = 'hisabbook';
  const COLLECTION_NAME = 'transactions';
  const MAX_IMAGE_SIZE_BYTES = 200 * 1024; // 200 KB limit for private image worker

  // --- STATE ---
  let appState = {
    token: localStorage.getItem('hisabbook_auth_token') || null,
    userEmail: localStorage.getItem('hisabbook_user_email') || null,
    transactions: [],
    currentPeriod: 'monthly',
    activeTab: 'dashboard',
    selectedDeleteId: null,
    compressedReceiptBlob: null,
    isSubmitting: false
  };

  // --- INDIAN RUPEE FORMATTER ---
  function formatINR(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  }

  // --- UI TOAST NOTIFICATION ---
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    const colorClasses = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      info: 'bg-slate-900 text-white'
    }[type] || 'bg-slate-900 text-white';

    toast.className = `pointer-events-auto p-3.5 rounded-xl shadow-lg flex items-center justify-between text-xs font-semibold ${colorClasses} toast-slide`;
    toast.innerHTML = `
      <div class="flex items-center gap-2">
        <span>${message}</span>
      </div>
      <button class="ml-3 text-white/80 hover:text-white" onclick="this.parentElement.remove()">&times;</button>
    `;

    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.remove('toast-slide');
      toast.classList.add('toast-fade');
      setTimeout(() => toast.remove(), 250);
    }, 4500);
  }

  // --- GENERIC CLOUD BACKEND API CLIENT ---
  const API = {
    async register(email, password) {
      const res = await fetch(`${API_BASE_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: APP_ID, email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || 'Registration failed');
      }
      return data;
    },

    async login(email, password) {
      const res = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: APP_ID, email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.token) {
        throw new Error(data.message || data.error || 'Login failed. Invalid credentials.');
      }
      return data;
    },

    async logout(token) {
      if (!token) return;
      try {
        await fetch(`${API_BASE_URL}/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        });
      } catch (err) {
        console.warn('Logout API error:', err);
      }
    },

    async requestOtp(email) {
      const res = await fetch(`${API_BASE_URL}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: APP_ID, email })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || 'Could not send OTP');
      }
      return data;
    },

    async resetPassword(email, otp, newPassword) {
      const res = await fetch(`${API_BASE_URL}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: APP_ID, email, otp, new_password: newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || 'Could not reset password');
      }
      return data;
    },

    async fetchTransactions(token) {
      const res = await fetch(`${API_BASE_URL}/data?collection=${COLLECTION_NAME}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !Array.isArray(data.records)) {
        throw new Error(data.message || data.error || 'Failed to fetch transactions');
      }
      return data.records.map(record => ({
        id: record.id,
        user_id: record.user_id,
        created_at: record.created_at,
        ...(record.data || {})
      }));
    },

    async createTransaction(token, txData) {
      const res = await fetch(`${API_BASE_URL}/data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          collection: COLLECTION_NAME,
          data: txData
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.record) {
        throw new Error(json.message || json.error || 'Failed to create transaction');
      }
      return {
        id: json.record.id,
        user_id: json.record.user_id,
        created_at: json.record.created_at,
        ...(json.record.data || {})
      };
    },

    async updateTransaction(token, id, txData) {
      const res = await fetch(`${API_BASE_URL}/data`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          id: id,
          data: txData
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.id) {
        throw new Error(json.message || json.error || 'Failed to update transaction');
      }
      return json;
    },

    async deleteTransaction(token, id) {
      const res = await fetch(`${API_BASE_URL}/data?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.id) {
        throw new Error(json.message || json.error || 'Failed to delete transaction');
      }
      return json;
    }
  };

  // --- PRIVATE IMAGE WORKER CLIENT ---
  const ImageWorker = {
    async compressImage(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;

            const maxDimension = 1200;
            if (width > maxDimension || height > maxDimension) {
              if (width > height) {
                height = Math.round((height * maxDimension) / width);
                width = maxDimension;
              } else {
                width = Math.round((width * maxDimension) / height);
                height = maxDimension;
              }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            let quality = 0.85;
            function attemptCompression() {
              canvas.toBlob(
                (blob) => {
                  if (!blob) {
                    return reject(new Error('Canvas image conversion failed'));
                  }
                  if (blob.size <= MAX_IMAGE_SIZE_BYTES || quality <= 0.3) {
                    resolve(blob);
                  } else {
                    quality -= 0.15;
                    attemptCompression();
                  }
                },
                'image/jpeg',
                quality
              );
            }
            attemptCompression();
          };
          img.onerror = () => reject(new Error('Invalid image file'));
          img.src = e.target.result;
        };
        reader.onerror = () => reject(new Error('Could not read image file'));
        reader.readAsDataURL(file);
      });
    },

    async uploadReceipt(token, blob, filename = 'receipt.jpg') {
      const formData = new FormData();
      formData.append('image', blob, filename);

      const res = await fetch(`${IMAGE_WORKER_URL}/upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.image || !data.image.id) {
        throw new Error(data.message || data.error || 'Receipt image upload failed');
      }
      return data.image.id;
    },

    async fetchReceiptBlobUrl(token, imageId) {
      const res = await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!res.ok) {
        throw new Error('Failed to load private receipt image');
      }
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },

    async deleteReceipt(token, imageId) {
      if (!imageId) return;
      try {
        await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
      } catch (err) {
        console.warn('Failed to delete image worker receipt:', err);
      }
    }
  };

  // --- LOCAL BUSINESS LOGIC & DETERMINISTIC CALCULATIONS ---
  const Calculations = {
    calculateTotals(transactions) {
      let totalIncome = 0;
      let totalExpenses = 0;

      for (const tx of transactions) {
        const amt = parseFloat(tx.amount) || 0;
        if (tx.type === 'income') {
          totalIncome += amt;
        } else if (tx.type === 'expense') {
          totalExpenses += amt;
        }
      }

      const balance = totalIncome - totalExpenses;
      return { totalIncome, totalExpenses, balance };
    },

    calculateCurrentMonthExpenses(transactions) {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth();

      let monthTotal = 0;
      for (const tx of transactions) {
        if (tx.type === 'expense' && tx.date) {
          const parts = tx.date.split('-');
          if (parts.length === 3) {
            const yr = parseInt(parts[0], 10);
            const mo = parseInt(parts[1], 10) - 1;
            if (yr === currentYear && mo === currentMonth) {
              monthTotal += parseFloat(tx.amount) || 0;
            }
          }
        }
      }
      return monthTotal;
    },

    calculateCategoryBreakdown(transactions, filterType = 'expense') {
      const categoryMap = {};
      let overallTotal = 0;

      for (const tx of transactions) {
        if (tx.type === filterType) {
          const amt = parseFloat(tx.amount) || 0;
          const cat = tx.category || 'Other';
          categoryMap[cat] = (categoryMap[cat] || 0) + amt;
          overallTotal += amt;
        }
      }

      const results = Object.keys(categoryMap).map(category => {
        const amount = categoryMap[category];
        const percentage = overallTotal > 0 ? (amount / overallTotal) * 100 : 0;
        return { category, amount, percentage };
      });

      results.sort((a, b) => b.amount - a.amount);
      return { categories: results, total: overallTotal };
    },

    calculateMonthlyTrend(transactions, numMonths = 6) {
      const monthsData = [];
      const now = new Date();

      for (let i = numMonths - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const y = d.getFullYear();
        const m = d.getMonth();
        const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-IN', { month: 'short' });

        let expenseSum = 0;
        let incomeSum = 0;

        for (const tx of transactions) {
          if (tx.date && tx.date.startsWith(monthKey)) {
            const val = parseFloat(tx.amount) || 0;
            if (tx.type === 'expense') expenseSum += val;
            if (tx.type === 'income') incomeSum += val;
          }
        }

        monthsData.push({
          label,
          monthKey,
          expense: expenseSum,
          income: incomeSum
        });
      }

      return monthsData;
    },

    filterByPeriod(transactions, period = 'monthly') {
      const now = new Date();
      return transactions.filter(tx => {
        if (!tx.date) return false;
        const txDate = new Date(tx.date + 'T00:00:00');
        if (isNaN(txDate.getTime())) return false;

        if (period === 'daily') {
          return (
            txDate.getDate() === now.getDate() &&
            txDate.getMonth() === now.getMonth() &&
            txDate.getFullYear() === now.getFullYear()
          );
        } else if (period === 'weekly') {
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(now.getDate() - 7);
          return txDate >= sevenDaysAgo && txDate <= now;
        } else if (period === 'monthly') {
          return (
            txDate.getMonth() === now.getMonth() &&
            txDate.getFullYear() === now.getFullYear()
          );
        } else if (period === 'yearly') {
          return txDate.getFullYear() === now.getFullYear();
        }
        return true;
      });
    }
  };

  // --- UI RENDERERS ---

  function renderDashboard() {
    const { totalIncome, totalExpenses, balance } = Calculations.calculateTotals(appState.transactions);
    const monthExpenses = Calculations.calculateCurrentMonthExpenses(appState.transactions);

    document.getElementById('stat-total-income').textContent = formatINR(totalIncome);
    document.getElementById('stat-total-expenses').textContent = formatINR(totalExpenses);
    document.getElementById('stat-balance').textContent = formatINR(balance);
    document.getElementById('stat-month-expenses').textContent = formatINR(monthExpenses);

    const now = new Date();
    document.getElementById('stat-month-label').textContent = `${now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} spend`;

    renderMonthlyChart();
    renderCategoryBars();
    renderRecentList();
  }

  function renderMonthlyChart() {
    const container = document.getElementById('chart-monthly-container');
    if (!container) return;
    container.innerHTML = '';

    const trend = Calculations.calculateMonthlyTrend(appState.transactions, 6);
    const maxVal = Math.max(...trend.map(t => Math.max(t.expense, t.income)), 1000);

    trend.forEach(item => {
      const expPercent = Math.min(100, Math.max(4, Math.round((item.expense / maxVal) * 100)));
      const incPercent = Math.min(100, Math.max(4, Math.round((item.income / maxVal) * 100)));

      const col = document.createElement('div');
      col.className = 'flex-1 flex flex-col items-center gap-1.5 h-full justify-end px-1';
      col.innerHTML = `
        <div class="text-[10px] font-semibold text-slate-500 mb-1 truncate w-full text-center" title="Spent: ${formatINR(item.expense)}">
          ${item.expense > 0 ? '₹' + Math.round(item.expense).toLocaleString('en-IN') : '-'}
        </div>
        <div class="w-full max-w-[28px] flex items-end justify-center gap-1 h-36 bg-slate-50 rounded-t-lg p-0.5">
          <div class="chart-bar w-1/2 bg-rose-500 rounded-t" style="height: ${item.expense > 0 ? expPercent : 4}%" title="Expense: ${formatINR(item.expense)}"></div>
          <div class="chart-bar w-1/2 bg-emerald-500 rounded-t" style="height: ${item.income > 0 ? incPercent : 4}%" title="Income: ${formatINR(item.income)}"></div>
        </div>
        <span class="text-[11px] font-semibold text-slate-600 mt-1">${item.label}</span>
      `;
      container.appendChild(col);
    });
  }

  function renderCategoryBars() {
    const container = document.getElementById('category-bars-container');
    if (!container) return;
    container.innerHTML = '';

    const breakdown = Calculations.calculateCategoryBreakdown(appState.transactions, 'expense');
    if (breakdown.categories.length === 0) {
      container.innerHTML = `
        <div class="text-center py-8 text-xs text-slate-400">
          No expense transactions recorded yet.
        </div>
      `;
      return;
    }

    const catColors = {
      Food: 'bg-amber-500',
      Travel: 'bg-blue-500',
      Shopping: 'bg-purple-500',
      Rent: 'bg-indigo-600',
      Bills: 'bg-cyan-500',
      Health: 'bg-rose-500',
      Salary: 'bg-emerald-500',
      Business: 'bg-teal-500',
      Other: 'bg-slate-500'
    };

    breakdown.categories.slice(0, 5).forEach(item => {
      const color = catColors[item.category] || 'bg-blue-600';
      const row = document.createElement('div');
      row.className = 'space-y-1';
      row.innerHTML = `
        <div class="flex items-center justify-between text-xs">
          <span class="font-semibold text-slate-700">${item.category}</span>
          <span class="font-bold text-slate-900">${formatINR(item.amount)} <span class="text-[10px] text-slate-400 font-normal">(${item.percentage.toFixed(1)}%)</span></span>
        </div>
        <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
          <div class="${color} h-2 rounded-full transition-all duration-500" style="width: ${item.percentage}%"></div>
        </div>
      `;
      container.appendChild(row);
    });
  }

  function renderRecentList() {
    const container = document.getElementById('dashboard-recent-list');
    if (!container) return;
    container.innerHTML = '';

    const sorted = [...appState.transactions].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    const recent = sorted.slice(0, 5);

    if (recent.length === 0) {
      container.innerHTML = `
        <div class="p-8 text-center text-xs text-slate-400">
          No transactions yet. Click "+ New Entry" to record your first transaction!
        </div>
      `;
      return;
    }

    recent.forEach(tx => {
      const isIncome = tx.type === 'income';
      const row = document.createElement('div');
      row.className = 'p-4 flex items-center justify-between hover:bg-slate-50 transition';
      row.innerHTML = `
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isIncome ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}">
            ${isIncome ? `
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 11l5-5m0 0l5 5m-5-5v12" />
              </svg>
            ` : `
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 13l-5 5m0 0l-5-5m5 5V6" />
              </svg>
            `}
          </div>
          <div>
            <div class="flex items-center gap-2">
              <p class="text-sm font-semibold text-slate-900">${escapeHtml(tx.description || tx.category)}</p>
              ${tx.image_id ? `
                <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-800 cursor-pointer btn-view-receipt" data-image-id="${tx.image_id}">
                  <svg class="w-3 h-3 mr-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                  Receipt
                </span>
              ` : ''}
            </div>
            <p class="text-xs text-slate-400 mt-0.5">${tx.category} • ${formatShortDate(tx.date)}</p>
          </div>
        </div>
        <div class="text-right">
          <p class="text-sm font-bold ${isIncome ? 'text-emerald-600' : 'text-rose-600'}">
            ${isIncome ? '+' : '-'}${formatINR(tx.amount)}
          </p>
        </div>
      `;
      container.appendChild(row);
    });
  }

  function renderTransactionsView() {
    const container = document.getElementById('full-transactions-list');
    const searchVal = (document.getElementById('filter-search').value || '').trim().toLowerCase();
    const typeVal = document.getElementById('filter-type').value;
    const catVal = document.getElementById('filter-category').value;
    const monthVal = document.getElementById('filter-month').value;

    let filtered = appState.transactions.filter(tx => {
      if (typeVal !== 'all' && tx.type !== typeVal) return false;
      if (catVal !== 'all' && tx.category !== catVal) return false;
      if (monthVal && tx.date && !tx.date.startsWith(monthVal)) return false;
      if (searchVal) {
        const desc = (tx.description || '').toLowerCase();
        const cat = (tx.category || '').toLowerCase();
        if (!desc.includes(searchVal) && !cat.includes(searchVal)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    document.getElementById('filtered-count-label').textContent = `Showing ${filtered.length} of ${appState.transactions.length} records`;

    container.innerHTML = '';
    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="p-12 text-center text-xs text-slate-400">
          No transactions match your current filters.
        </div>
      `;
      return;
    }

    filtered.forEach(tx => {
      const isIncome = tx.type === 'income';
      const item = document.createElement('div');
      item.className = 'p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition';
      item.innerHTML = `
        <div class="flex items-start sm:items-center gap-3">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${isIncome ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}">
            ${isIncome ? `
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 11l5-5m0 0l5 5m-5-5v12" /></svg>
            ` : `
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 13l-5 5m0 0l-5-5m5 5V6" /></svg>
            `}
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-bold text-slate-900">${escapeHtml(tx.description || tx.category)}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">${tx.category}</span>
              ${tx.image_id ? `
                <button type="button" class="btn-view-receipt inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-900 hover:bg-blue-100 transition cursor-pointer" data-image-id="${tx.image_id}">
                  <svg class="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                  Receipt
                </button>
              ` : ''}
            </div>
            <p class="text-xs text-slate-400 mt-1">${formatShortDate(tx.date)}</p>
          </div>
        </div>

        <div class="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
          <span class="text-base font-extrabold ${isIncome ? 'text-emerald-600' : 'text-rose-600'}">
            ${isIncome ? '+' : '-'}${formatINR(tx.amount)}
          </span>
          <div class="flex items-center gap-1.5">
            <button class="btn-edit-tx p-1.5 rounded-lg text-slate-400 hover:text-blue-900 hover:bg-blue-50 transition cursor-pointer" data-id="${tx.id}" title="Edit Transaction">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
            </button>
            <button class="btn-delete-tx p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer" data-id="${tx.id}" title="Delete Transaction">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
          </div>
        </div>
      `;
      container.appendChild(item);
    });
  }

  function renderReportsView() {
    const period = appState.currentPeriod;
    const periodRecords = Calculations.filterByPeriod(appState.transactions, period);
    const { totalIncome, totalExpenses, balance } = Calculations.calculateTotals(periodRecords);

    document.getElementById('report-income').textContent = formatINR(totalIncome);
    document.getElementById('report-expense').textContent = formatINR(totalExpenses);
    document.getElementById('report-net').textContent = formatINR(balance);

    const catContainer = document.getElementById('report-category-list');
    catContainer.innerHTML = '';
    const breakdown = Calculations.calculateCategoryBreakdown(periodRecords, 'expense');

    if (breakdown.categories.length === 0) {
      catContainer.innerHTML = `<p class="text-xs text-slate-400 py-4">No expense transactions found for this period.</p>`;
    } else {
      breakdown.categories.forEach(item => {
        const row = document.createElement('div');
        row.className = 'space-y-1';
        row.innerHTML = `
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-slate-700">${item.category}</span>
            <span class="font-bold text-slate-900">${formatINR(item.amount)} (${item.percentage.toFixed(1)}%)</span>
          </div>
          <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div class="bg-blue-900 h-2 rounded-full" style="width: ${item.percentage}%"></div>
          </div>
        `;
        catContainer.appendChild(row);
      });
    }

    const recContainer = document.getElementById('report-period-records');
    recContainer.innerHTML = '';
    if (periodRecords.length === 0) {
      recContainer.innerHTML = `<p class="text-xs text-slate-400 py-4">No records in this time frame.</p>`;
    } else {
      periodRecords.forEach(tx => {
        const isIncome = tx.type === 'income';
        const item = document.createElement('div');
        item.className = 'py-2 flex items-center justify-between text-xs';
        item.innerHTML = `
          <div>
            <p class="font-semibold text-slate-800">${escapeHtml(tx.description || tx.category)}</p>
            <p class="text-[10px] text-slate-400">${tx.category} • ${formatShortDate(tx.date)}</p>
          </div>
          <span class="font-bold ${isIncome ? 'text-emerald-600' : 'text-rose-600'}">
            ${isIncome ? '+' : '-'}${formatINR(tx.amount)}
          </span>
        `;
        recContainer.appendChild(item);
      });
    }
  }

  function exportCSV() {
    if (appState.transactions.length === 0) {
      showToast('No transactions to export.', 'info');
      return;
    }

    const headers = ['ID', 'Date', 'Type', 'Category', 'Description', 'Amount (INR)', 'Receipt_ID'];
    const rows = appState.transactions.map(t => [
      `"${t.id || ''}"`,
      `"${t.date || ''}"`,
      `"${t.type || ''}"`,
      `"${t.category || ''}"`,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      parseFloat(t.amount) || 0,
      `"${t.image_id || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `HisabBook_Transactions_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('CSV downloaded successfully!', 'success');
  }

  // --- VIEW SWITCHING ---
  function switchTab(tabId) {
    appState.activeTab = tabId;

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    document.querySelectorAll('.mobile-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });

    document.querySelectorAll('.view-panel').forEach(p => p.classList.add('hidden'));
    const activePanel = document.getElementById(`view-${tabId}`);
    if (activePanel) {
      activePanel.classList.remove('hidden');
    }

    if (tabId === 'dashboard') {
      renderDashboard();
    } else if (tabId === 'transactions') {
      renderTransactionsView();
    } else if (tabId === 'reports') {
      renderReportsView();
    }
  }

  // --- DATA REFRESH ---
  async function refreshData(silent = false) {
    if (!appState.token) return;
    const syncIcon = document.getElementById('sync-icon');
    if (syncIcon) syncIcon.classList.add('animate-spin');

    try {
      const records = await API.fetchTransactions(appState.token);
      appState.transactions = records;
      if (!silent) showToast('Data synced with cloud', 'success');

      if (appState.activeTab === 'dashboard') renderDashboard();
      else if (appState.activeTab === 'transactions') renderTransactionsView();
      else if (appState.activeTab === 'reports') renderReportsView();
    } catch (err) {
      console.error(err);
      if (!silent) showToast(err.message, 'error');
    } finally {
      if (syncIcon) syncIcon.classList.remove('animate-spin');
    }
  }

  // --- MODAL CONTROLLERS ---

  function openTransactionModal(editId = null) {
    const modal = document.getElementById('modal-transaction');
    const form = document.getElementById('form-transaction');
    form.reset();

    appState.compressedReceiptBlob = null;
    document.getElementById('receipt-preview-container').classList.add('hidden');
    document.getElementById('receipt-upload-prompt').classList.remove('hidden');

    if (editId) {
      const tx = appState.transactions.find(t => t.id === editId);
      if (!tx) return;
      document.getElementById('modal-transaction-title').textContent = 'Edit Transaction';
      document.getElementById('btn-save-tx-label').textContent = 'Update Transaction';
      document.getElementById('tx-id').value = tx.id;
      document.getElementById('tx-type').value = tx.type || 'expense';
      setTxTypeUI(tx.type || 'expense');
      document.getElementById('tx-amount').value = tx.amount || '';
      document.getElementById('tx-category').value = tx.category || 'Food';
      document.getElementById('tx-description').value = tx.description || '';
      document.getElementById('tx-date').value = tx.date || '';
      document.getElementById('tx-image-id').value = tx.image_id || '';

      if (tx.image_id) {
        document.getElementById('receipt-filename').textContent = 'Saved Receipt';
        document.getElementById('receipt-size').textContent = 'Uploaded';
        document.getElementById('receipt-upload-prompt').classList.add('hidden');
        document.getElementById('receipt-preview-container').classList.remove('hidden');
        ImageWorker.fetchReceiptBlobUrl(appState.token, tx.image_id)
          .then(url => {
            document.getElementById('receipt-preview-img').src = url;
          })
          .catch(() => {
            document.getElementById('receipt-preview-img').src = '';
          });
      }
    } else {
      document.getElementById('modal-transaction-title').textContent = 'Add Transaction';
      document.getElementById('btn-save-tx-label').textContent = 'Save Transaction';
      document.getElementById('tx-id').value = '';
      document.getElementById('tx-image-id').value = '';
      document.getElementById('tx-date').value = new Date().toISOString().slice(0, 10);
      setTxTypeUI('expense');
    }

    modal.classList.remove('hidden');
  }

  function closeTransactionModal() {
    document.getElementById('modal-transaction').classList.add('hidden');
    appState.compressedReceiptBlob = null;
  }

  function setTxTypeUI(type) {
    document.getElementById('tx-type').value = type;
    const btnExp = document.getElementById('btn-type-expense');
    const btnInc = document.getElementById('btn-type-income');

    if (type === 'income') {
      btnInc.className = 'tx-type-btn py-2 text-xs font-bold rounded-lg text-emerald-700 bg-white shadow-sm transition';
      btnExp.className = 'tx-type-btn py-2 text-xs font-bold rounded-lg text-slate-600 hover:text-rose-700 transition';
    } else {
      btnExp.className = 'tx-type-btn py-2 text-xs font-bold rounded-lg text-rose-700 bg-white shadow-sm transition';
      btnInc.className = 'tx-type-btn py-2 text-xs font-bold rounded-lg text-slate-600 hover:text-emerald-700 transition';
    }
  }

  // --- AUTH STATE MANAGER ---
  function updateAuthState() {
    const authScreen = document.getElementById('auth-screen');
    const appShell = document.getElementById('app-shell');

    if (appState.token) {
      authScreen.classList.add('hidden');
      appShell.classList.remove('hidden');

      const email = appState.userEmail || 'user@hisabbook.app';
      document.getElementById('user-display-email').textContent = email;
      document.getElementById('mobile-user-email').textContent = email.split('@')[0];
      document.getElementById('user-avatar-initial').textContent = email.charAt(0).toUpperCase();

      refreshData(true);
    } else {
      authScreen.classList.remove('hidden');
      appShell.classList.add('hidden');
      appState.transactions = [];
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // --- EVENT ATTACHMENTS & INITIALIZATION ---
  function bindEvents() {
    // Auth Forms Switching
    document.getElementById('btn-show-signup')?.addEventListener('click', () => {
      document.getElementById('form-login').classList.add('hidden');
      document.getElementById('forgot-password-panel').classList.add('hidden');
      document.getElementById('form-signup').classList.remove('hidden');
    });

    document.getElementById('btn-show-login')?.addEventListener('click', () => {
      document.getElementById('form-signup').classList.add('hidden');
      document.getElementById('forgot-password-panel').classList.add('hidden');
      document.getElementById('form-login').classList.remove('hidden');
    });

    document.getElementById('btn-show-forgot')?.addEventListener('click', () => {
      document.getElementById('form-login').classList.add('hidden');
      document.getElementById('form-signup').classList.add('hidden');
      document.getElementById('forgot-password-panel').classList.remove('hidden');
      document.getElementById('form-request-otp').classList.remove('hidden');
      document.getElementById('form-reset-password').classList.add('hidden');
    });

    document.getElementById('btn-back-to-login')?.addEventListener('click', () => {
      document.getElementById('forgot-password-panel').classList.add('hidden');
      document.getElementById('form-login').classList.remove('hidden');
    });

    // Login Submission
    document.getElementById('form-login')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const btn = document.getElementById('login-submit-btn');

      try {
        btn.disabled = true;
        btn.innerHTML = `<span>Signing In...</span>`;
        const res = await API.login(email, password);
        appState.token = res.token;
        appState.userEmail = email;
        localStorage.setItem('hisabbook_auth_token', res.token);
        localStorage.setItem('hisabbook_user_email', email);
        showToast('Login successful! Welcome back.', 'success');
        updateAuthState();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<span>Log In</span>`;
      }
    });

    // Signup Submission (Calls register, then automatic login)
    document.getElementById('form-signup')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('signup-name').value.trim();
      const email = document.getElementById('signup-email').value.trim();
      const password = document.getElementById('signup-password').value;
      const btn = document.getElementById('signup-submit-btn');

      try {
        btn.disabled = true;
        btn.innerHTML = `<span>Creating Account...</span>`;

        await API.register(email, password);

        const loginRes = await API.login(email, password);
        appState.token = loginRes.token;
        appState.userEmail = email;
        localStorage.setItem('hisabbook_auth_token', loginRes.token);
        localStorage.setItem('hisabbook_user_email', email);
        showToast(`Welcome to HisabBook, ${name || 'User'}!`, 'success');
        updateAuthState();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<span>Sign Up Free</span>`;
      }
    });

    // Forgot Password OTP Request
    document.getElementById('form-request-otp')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('forgot-email').value.trim();
      const btn = document.getElementById('btn-send-otp');
      try {
        btn.disabled = true;
        btn.textContent = 'Sending...';
        await API.requestOtp(email);
        showToast('OTP sent! Please check your Gmail.', 'success');
        document.getElementById('form-request-otp').classList.add('hidden');
        document.getElementById('form-reset-password').classList.remove('hidden');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send OTP';
      }
    });

    // Reset Password Submission
    document.getElementById('form-reset-password')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('forgot-email').value.trim();
      const otp = document.getElementById('reset-otp').value.trim();
      const newPassword = document.getElementById('reset-new-password').value;
      const btn = document.getElementById('btn-submit-reset');

      try {
        btn.disabled = true;
        btn.textContent = 'Updating...';
        await API.resetPassword(email, otp, newPassword);
        showToast('Password updated! Please log in.', 'success');
        document.getElementById('forgot-password-panel').classList.add('hidden');
        document.getElementById('form-login').classList.remove('hidden');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Update Password';
      }
    });

    // Logout
    const handleLogout = async () => {
      if (appState.token) {
        await API.logout(appState.token);
      }
      appState.token = null;
      appState.userEmail = null;
      localStorage.removeItem('hisabbook_auth_token');
      localStorage.removeItem('hisabbook_user_email');
      showToast('Logged out securely.', 'info');
      updateAuthState();
    };

    document.getElementById('btn-logout')?.addEventListener('click', handleLogout);
    document.getElementById('mobile-btn-logout')?.addEventListener('click', handleLogout);

    // Navigation Switchers
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Quick Action Buttons
    document.getElementById('sidebar-add-btn')?.addEventListener('click', () => openTransactionModal());
    document.getElementById('btn-quick-add')?.addEventListener('click', () => openTransactionModal());
    document.getElementById('btn-add-transaction-page')?.addEventListener('click', () => openTransactionModal());
    document.getElementById('mobile-add-btn')?.addEventListener('click', () => openTransactionModal());
    document.getElementById('btn-sync-data')?.addEventListener('click', () => refreshData(false));

    // Transaction Modal Toggle buttons
    document.getElementById('btn-type-expense')?.addEventListener('click', () => setTxTypeUI('expense'));
    document.getElementById('btn-type-income')?.addEventListener('click', () => setTxTypeUI('income'));

    // Modal Close
    document.getElementById('btn-close-modal')?.addEventListener('click', closeTransactionModal);
    document.getElementById('btn-cancel-modal')?.addEventListener('click', closeTransactionModal);

    // Receipt Image File Selection & Compression
    const fileInput = document.getElementById('tx-file-input');
    const uploadPrompt = document.getElementById('receipt-upload-prompt');

    uploadPrompt?.addEventListener('click', () => fileInput.click());
    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        showToast('Compressing receipt photo...', 'info');
        const compressedBlob = await ImageWorker.compressImage(file);
        appState.compressedReceiptBlob = compressedBlob;

        const previewUrl = URL.createObjectURL(compressedBlob);
        document.getElementById('receipt-preview-img').src = previewUrl;
        document.getElementById('receipt-filename').textContent = file.name;
        document.getElementById('receipt-size').textContent = `${(compressedBlob.size / 1024).toFixed(1)} KB (Ready)`;
        uploadPrompt.classList.add('hidden');
        document.getElementById('receipt-preview-container').classList.remove('hidden');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('btn-remove-receipt')?.addEventListener('click', () => {
      appState.compressedReceiptBlob = null;
      document.getElementById('tx-image-id').value = '';
      document.getElementById('receipt-preview-container').classList.add('hidden');
      uploadPrompt.classList.remove('hidden');
      fileInput.value = '';
    });

    // Save Transaction Form (Create or Update with Available Balance Check)
    document.getElementById('form-transaction')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (appState.isSubmitting) return;

      const editId = document.getElementById('tx-id').value;
      const type = document.getElementById('tx-type').value;
      const amount = parseFloat(document.getElementById('tx-amount').value);
      const category = document.getElementById('tx-category').value;
      const description = document.getElementById('tx-description').value.trim();
      const date = document.getElementById('tx-date').value;
      let imageId = document.getElementById('tx-image-id').value;

      if (!amount || amount <= 0) {
        showToast('Please enter a valid amount greater than 0', 'error');
        return;
      }
      if (!description) {
        showToast('Please provide a description', 'error');
        return;
      }

      const saveBtn = document.getElementById('btn-save-transaction');

      try {
        appState.isSubmitting = true;
        saveBtn.disabled = true;

        // Validation: Prevent Expenses Exceeding Available Balance
        // Available Balance = Total Income - Total Expenses
        if (type === 'expense') {
          saveBtn.innerHTML = `<span>Checking Balance...</span>`;

          // Recalculate balance using the latest saved transactions directly from the cloud database
          // to prevent concurrent requests or stale local state from bypassing the check
          const latestRecords = await API.fetchTransactions(appState.token);
          appState.transactions = latestRecords;

          let totalIncome = 0;
          let totalExpenses = 0;

          for (const tx of latestRecords) {
            // When editing an existing transaction, exclude its previous version from recalculation
            if (editId && tx.id === editId) continue;

            const amt = parseFloat(tx.amount) || 0;
            if (tx.type === 'income') {
              totalIncome += amt;
            } else if (tx.type === 'expense') {
              totalExpenses += amt;
            }
          }

          const availableBalance = totalIncome - totalExpenses;

          // Block if expense amount is strictly greater than available balance
          if (amount > availableBalance) {
            const formattedBalance = Number.isInteger(availableBalance)
              ? availableBalance
              : Number(availableBalance.toFixed(2));

            showToast(`Insufficient Balance! Your available balance is ₹${formattedBalance}. You cannot add an expense greater than your available balance.`, 'error');

            // Abort save: do not create transaction and do not upload receipt
            appState.isSubmitting = false;
            saveBtn.disabled = false;
            saveBtn.innerHTML = `<span id="btn-save-tx-label">${editId ? 'Update Transaction' : 'Save Transaction'}</span>`;
            return;
          }
        }

        saveBtn.innerHTML = `<span>Saving...</span>`;

        // If validation passed and a receipt photo was picked, upload it to the image worker now
        if (appState.compressedReceiptBlob) {
          saveBtn.innerHTML = `<span>Uploading Receipt...</span>`;
          imageId = await ImageWorker.uploadReceipt(appState.token, appState.compressedReceiptBlob, 'receipt.jpg');
        }

        const payload = {
          type,
          amount,
          category,
          description,
          date,
          image_id: imageId || ''
        };

        if (editId) {
          // UPDATE
          await API.updateTransaction(appState.token, editId, payload);
          showToast('Transaction updated successfully!', 'success');
        } else {
          // CREATE
          await API.createTransaction(appState.token, payload);
          showToast('Transaction recorded successfully!', 'success');
        }

        closeTransactionModal();
        await refreshData(true);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        appState.isSubmitting = false;
        saveBtn.disabled = false;
        saveBtn.innerHTML = `<span id="btn-save-tx-label">${editId ? 'Update Transaction' : 'Save Transaction'}</span>`;
      }
    });

    // Transaction Actions Delegation (Edit / Delete / Receipt View)
    document.addEventListener('click', (e) => {
      // Edit
      const editBtn = e.target.closest('.btn-edit-tx');
      if (editBtn) {
        const id = editBtn.dataset.id;
        openTransactionModal(id);
        return;
      }

      // Delete request
      const deleteBtn = e.target.closest('.btn-delete-tx');
      if (deleteBtn) {
        appState.selectedDeleteId = deleteBtn.dataset.id;
        document.getElementById('modal-delete-confirm').classList.remove('hidden');
        return;
      }

      // View Receipt
      const receiptBtn = e.target.closest('.btn-view-receipt');
      if (receiptBtn) {
        const imgId = receiptBtn.dataset.imageId;
        if (imgId) {
          openReceiptViewer(imgId);
        }
      }
    });

    // Delete Confirmation Handlers
    document.getElementById('btn-cancel-delete')?.addEventListener('click', () => {
      appState.selectedDeleteId = null;
      document.getElementById('modal-delete-confirm').classList.add('hidden');
    });

    document.getElementById('btn-confirm-delete')?.addEventListener('click', async () => {
      if (!appState.selectedDeleteId) return;
      const id = appState.selectedDeleteId;
      const btn = document.getElementById('btn-confirm-delete');

      try {
        btn.disabled = true;
        btn.textContent = 'Deleting...';

        const tx = appState.transactions.find(t => t.id === id);
        if (tx && tx.image_id) {
          ImageWorker.deleteReceipt(appState.token, tx.image_id);
        }

        await API.deleteTransaction(appState.token, id);
        showToast('Transaction deleted successfully.', 'success');
        document.getElementById('modal-delete-confirm').classList.add('hidden');
        appState.selectedDeleteId = null;
        await refreshData(true);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Delete';
      }
    });

    // Receipt Viewer Close
    document.getElementById('btn-close-viewer')?.addEventListener('click', () => {
      document.getElementById('modal-receipt-viewer').classList.add('hidden');
    });

    // Filter Listeners
    ['filter-search', 'filter-type', 'filter-category', 'filter-month'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', renderTransactionsView);
      document.getElementById(id)?.addEventListener('change', renderTransactionsView);
    });

    document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
      document.getElementById('filter-search').value = '';
      document.getElementById('filter-type').value = 'all';
      document.getElementById('filter-category').value = 'all';
      document.getElementById('filter-month').value = '';
      renderTransactionsView();
    });

    // Report Period Buttons
    document.querySelectorAll('.report-period-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.report-period-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        appState.currentPeriod = btn.dataset.period;
        renderReportsView();
      });
    });

    // CSV Export
    document.getElementById('btn-export-csv')?.addEventListener('click', exportCSV);
  }

  // --- OPEN RECEIPT VIEWER ---
  async function openReceiptViewer(imageId) {
    const viewerModal = document.getElementById('modal-receipt-viewer');
    const fullImg = document.getElementById('viewer-full-img');
    const downloadLink = document.getElementById('viewer-download-link');

    try {
      showToast('Loading receipt photo...', 'info');
      const blobUrl = await ImageWorker.fetchReceiptBlobUrl(appState.token, imageId);
      fullImg.src = blobUrl;
      downloadLink.href = blobUrl;
      viewerModal.classList.remove('hidden');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // --- STARTUP ---
  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    updateAuthState();
  });

})();