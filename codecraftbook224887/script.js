/**
 * CodeCraft Pro eBook Landing Page
 * Interactive Logic: Sample Reader, Price & Discount Calculations,
 * Currency Switching, Curriculum Accordion, Live Code Switcher, Checkout Simulator.
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Currency rates & logic based on api_schema.json
  const currencyRates = {
    USD: { symbol: '$', rate: 1.0 },
    EUR: { symbol: '€', rate: 0.92 },
    GBP: { symbol: '£', rate: 0.79 },
    INR: { symbol: '₹', rate: 86.5 }
  };

  let activeDiscount = 0; // percentage: e.g., 20
  let activeCurrency = 'USD';
  let selectedTier = {
    id: 'bundle',
    name: 'Architect Bundle',
    basePriceUsd: 49
  };

  // 2. Offline deterministic calculation functions
  function calculateDiscountedPrice(basePrice, discountPercent) {
    if (!discountPercent || discountPercent <= 0) return basePrice;
    const discountAmount = basePrice * (discountPercent / 100);
    return Math.max(0, basePrice - discountAmount);
  }

  function convertCurrency(priceUsd, targetCurrency) {
    const rateInfo = currencyRates[targetCurrency] || currencyRates.USD;
    return priceUsd * rateInfo.rate;
  }

  function formatPriceDisplay(amount, currencyCode) {
    const info = currencyRates[currencyCode] || currencyRates.USD;
    if (currencyCode === 'INR') {
      return `${info.symbol}${Math.round(amount).toLocaleString('en-IN')}`;
    }
    return `${info.symbol}${amount.toFixed(0)}`;
  }

  // 3. UI Updates for Pricing & Currency
  function refreshPricingUI() {
    const priceElements = document.querySelectorAll('.tier-price');
    priceElements.forEach(el => {
      const baseUsd = parseFloat(el.getAttribute('data-base-usd'));
      const originalContainer = el.parentElement.parentElement.querySelector('.tier-original');

      let finalPriceUsd = baseUsd;
      if (activeDiscount > 0) {
        finalPriceUsd = calculateDiscountedPrice(baseUsd, activeDiscount);
        if (originalContainer) {
          const unconverted = convertCurrency(baseUsd, activeCurrency);
          originalContainer.textContent = formatPriceDisplay(unconverted, activeCurrency);
          originalContainer.classList.remove('hidden');
        }
      } else {
        if (originalContainer) {
          originalContainer.classList.add('hidden');
        }
      }

      const converted = convertCurrency(finalPriceUsd, activeCurrency);
      el.textContent = formatPriceDisplay(converted, activeCurrency);
    });
  }

  // 4. Promo Code Handler
  const promoInput = document.getElementById('promoInput');
  const applyPromoBtn = document.getElementById('applyPromoBtn');
  const promoNotice = document.getElementById('promoNotice');

  if (applyPromoBtn && promoInput) {
    applyPromoBtn.addEventListener('click', () => {
      const code = promoInput.value.trim().toUpperCase();
      if (code === 'DEV20' || code === 'SAVE20') {
        activeDiscount = 20;
        if (promoNotice) {
          promoNotice.textContent = 'Coupon DEV20 applied! 20% discount activated.';
          promoNotice.classList.remove('hidden');
        }
        refreshPricingUI();
        showToast('Promo Code applied! 20% discount active.', 'success');
      } else if (code === '') {
        showToast('Please enter a promo code.', 'warning');
      } else {
        showToast('Invalid promo code. Try DEV20', 'error');
      }
    });
  }

  // 5. Currency Selector Handler
  const currencySelector = document.getElementById('currencySelector');
  if (currencySelector) {
    currencySelector.addEventListener('change', (e) => {
      activeCurrency = e.target.value;
      refreshPricingUI();
    });
  }

  // 6. Interactive Curriculum Accordion
  const accordionItems = document.querySelectorAll('.curriculum-item');
  accordionItems.forEach(item => {
    const btn = item.querySelector('button');
    const content = item.querySelector('.chapter-content');
    const chevron = item.querySelector('.chevron-icon');

    if (btn && content) {
      btn.addEventListener('click', () => {
        const isOpen = !content.classList.contains('hidden');
        // Close others
        accordionItems.forEach(other => {
          const otherContent = other.querySelector('.chapter-content');
          const otherChevron = other.querySelector('.chevron-icon');
          if (otherContent) otherContent.classList.add('hidden');
          if (otherChevron) otherChevron.classList.remove('rotate-180');
        });

        if (!isOpen) {
          content.classList.remove('hidden');
          if (chevron) chevron.classList.add('rotate-180');
        }
      });
    }
  });

  // 7. Interactive FAQ Accordion
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const btn = item.querySelector('button');
    const answer = item.querySelector('.faq-answer');
    const chevron = item.querySelector('.chevron-icon');

    if (btn && answer) {
      btn.addEventListener('click', () => {
        const isAnswerOpen = !answer.classList.contains('hidden');
        faqItems.forEach(other => {
          const otherAns = other.querySelector('.faq-answer');
          const otherChev = other.querySelector('.chevron-icon');
          if (otherAns) otherAns.classList.add('hidden');
          if (otherChev) otherChev.classList.remove('rotate-180');
        });

        if (!isAnswerOpen) {
          answer.classList.remove('hidden');
          if (chevron) chevron.classList.add('rotate-180');
        }
      });
    }
  });

  // 8. Code Playground Switcher
  const codeSnippets = {
    'code-resilience': {
      fileName: 'circuit-breaker.ts',
      code: `// Excerpt from Chapter 4: Enterprise Fault Tolerance
export class CircuitBreaker {
  private failureThreshold = 5;
  private cooldownTime = 10_000;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private failureCount = 0;
  private lastFailureTime = 0;

  async execute<T>(action: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.cooldownTime) {
        this.state = 'HALF_OPEN';
      } else {
        throw new Error('Circuit is OPEN. Fast failing request.');
      }
    }

    try {
      const result = await action();
      this.reset();
      return result;
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  private recordFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
    }
  }

  private reset() {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }
}`
    },
    'code-ai': {
      fileName: 'streaming-agent.ts',
      code: `// Excerpt from Chapter 9: AI Agents & Edge Streaming
import { createOpenAI } from '@ai-sdk/openai';
import { streamText, tool } from 'ai';
import { z } from 'zod';

export async function handleAgentQuery(prompt: string) {
  const openai = createOpenAI({ apiKey: process.env.AI_SECRET });
  
  return streamText({
    model: openai('gpt-4o'),
    system: 'You are an autonomous engineering diagnostic agent.',
    prompt,
    tools: {
      inspectContainerMetrics: tool({
        description: 'Fetch real-time CPU & p99 latency from cluster',
        parameters: z.object({ serviceName: z.string() }),
        execute: async ({ serviceName }) => {
          return await fetchMetricsFromPrometheus(serviceName);
        }
      })
    }
  });
}`
    },
    'code-cache': {
      fileName: 'stampede-guard.ts',
      code: `// Excerpt from Chapter 7: Cache Stampede Mitigation
import Redis from 'ioredis';

export class CacheStampedeGuard {
  constructor(private redis: Redis) {}

  async getOrCompute<T>(key: string, ttlSeconds: number, computeFn: () => Promise<T>): Promise<T> {
    const cached = await this.redis.get(key);
    if (cached) return JSON.parse(cached);

    const lockKey = \`lock:\${key}\`;
    const acquired = await this.redis.set(lockKey, '1', 'PX', 5000, 'NX');

    if (!acquired) {
      // Wait for parallel worker to hydrate
      await new Promise(res => setTimeout(res, 150));
      return this.getOrCompute(key, ttlSeconds, computeFn);
    }

    try {
      const freshData = await computeFn();
      await this.redis.set(key, JSON.stringify(freshData), 'EX', ttlSeconds);
      return freshData;
    } finally {
      await this.redis.del(lockKey);
    }
  }
}`
    }
  };

  const codeTabButtons = document.querySelectorAll('.code-tab-btn');
  const codeDisplayArea = document.getElementById('codeDisplayArea');
  const activeCodeFileName = document.getElementById('activeCodeFileName');

  codeTabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      codeTabButtons.forEach(b => {
        b.classList.remove('border-cyan-500/40', 'bg-cyan-950/30', 'text-white');
        b.classList.add('border-slate-800', 'bg-slate-900', 'text-slate-300');
        const indicator = b.querySelector('.w-2\\.5');
        if (indicator) indicator.className = 'w-2.5 h-2.5 rounded-full bg-slate-600';
      });

      btn.classList.remove('border-slate-800', 'bg-slate-900', 'text-slate-300');
      btn.classList.add('border-cyan-500/40', 'bg-cyan-950/30', 'text-white');
      const activeIndicator = btn.querySelector('.w-2\\.5');
      if (activeIndicator) activeIndicator.className = 'w-2.5 h-2.5 rounded-full bg-cyan-400';

      const targetKey = btn.getAttribute('data-target');
      const snippet = codeSnippets[targetKey];
      if (snippet && codeDisplayArea && activeCodeFileName) {
        codeDisplayArea.textContent = snippet.code;
        activeCodeFileName.textContent = snippet.fileName;
      }
    });
  });

  // Copy Snippet functionality
  const copyCodeBtn = document.getElementById('copyCodeBtn');
  const copyCodeText = document.getElementById('copyCodeText');
  if (copyCodeBtn && codeDisplayArea) {
    copyCodeBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(codeDisplayArea.textContent);
        if (copyCodeText) copyCodeText.textContent = 'Copied!';
        setTimeout(() => {
          if (copyCodeText) copyCodeText.textContent = 'Copy Snippet';
        }, 2000);
        showToast('Code copied to clipboard!', 'info');
      } catch (err) {
        showToast('Unable to copy to clipboard', 'warning');
      }
    });
  }

  // 9. Free Sample Reader Modal
  const sampleReaderModal = document.getElementById('sampleReaderModal');
  const closeSampleModalBtn = document.getElementById('closeSampleModalBtn');
  const openSampleButtons = [
    document.getElementById('navReadSampleBtn'),
    document.getElementById('heroSampleBtn'),
    document.getElementById('syllabusSampleTrigger')
  ];

  function openSampleModal() {
    if (sampleReaderModal) {
      sampleReaderModal.classList.remove('hidden');
      setTimeout(() => sampleReaderModal.classList.add('modal-open'), 10);
    }
  }

  function closeSampleModal() {
    if (sampleReaderModal) {
      sampleReaderModal.classList.remove('modal-open');
      setTimeout(() => sampleReaderModal.classList.add('hidden'), 300);
    }
  }

  openSampleButtons.forEach(btn => {
    if (btn) btn.addEventListener('click', openSampleModal);
  });

  if (closeSampleModalBtn) closeSampleModalBtn.addEventListener('click', closeSampleModal);
  if (sampleReaderModal) {
    sampleReaderModal.addEventListener('click', (e) => {
      if (e.target === sampleReaderModal) closeSampleModal();
    });
  }

  const modalBuyCta = document.getElementById('modalBuyCta');
  if (modalBuyCta) {
    modalBuyCta.addEventListener('click', () => {
      closeSampleModal();
    });
  }

  // 10. Checkout Flow Modal Simulator
  const checkoutModal = document.getElementById('checkoutModal');
  const closeCheckoutModalBtn = document.getElementById('closeCheckoutModalBtn');
  const checkoutForm = document.getElementById('checkoutForm');
  const checkoutTierTitle = document.getElementById('checkoutTierTitle');
  const modalTotalDue = document.getElementById('modalTotalDue');
  const buyTierButtons = document.querySelectorAll('.buy-tier-btn');

  function openCheckoutModal(tierId, tierName, basePriceUsd) {
    selectedTier = { id: tierId, name: tierName, basePriceUsd };
    if (checkoutTierTitle) {
      checkoutTierTitle.textContent = `Checkout: ${tierName}`;
    }

    // Compute price using schema logic
    let finalUsd = selectedTier.basePriceUsd;
    if (activeDiscount > 0) {
      finalUsd = calculateDiscountedPrice(finalUsd, activeDiscount);
    }
    const finalAmount = convertCurrency(finalUsd, activeCurrency);
    if (modalTotalDue) {
      modalTotalDue.textContent = formatPriceDisplay(finalAmount, activeCurrency);
    }

    if (checkoutModal) {
      checkoutModal.classList.remove('hidden');
      setTimeout(() => checkoutModal.classList.add('modal-open'), 10);
    }
  }

  function closeCheckoutModal() {
    if (checkoutModal) {
      checkoutModal.classList.remove('modal-open');
      setTimeout(() => checkoutModal.classList.add('hidden'), 300);
    }
  }

  buyTierButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tierId = btn.getAttribute('data-tier');
      const tierName = btn.getAttribute('data-name');
      const priceSpan = btn.closest('.pricing-card').querySelector('.tier-price');
      const basePriceUsd = parseFloat(priceSpan.getAttribute('data-base-usd')) || 49;
      openCheckoutModal(tierId, tierName, basePriceUsd);
    });
  });

  if (closeCheckoutModalBtn) closeCheckoutModalBtn.addEventListener('click', closeCheckoutModal);
  if (checkoutModal) {
    checkoutModal.addEventListener('click', (e) => {
      if (e.target === checkoutModal) closeCheckoutModal();
    });
  }

  if (checkoutForm) {
    checkoutForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const buyerName = document.getElementById('buyerName').value;
      const buyerEmail = document.getElementById('buyerEmail').value;

      const submitBtn = document.getElementById('submitOrderBtn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verifying & Generating Bundle...';

      setTimeout(() => {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Authorize & Download Instantly';
        closeCheckoutModal();
        checkoutForm.reset();

        showToast(`Success! Your eBook bundle link has been sent to ${buyerEmail}`, 'success');

        // Simulate instant browser download trigger
        const dummyFile = `data:text/plain;charset=utf-8,Thank you ${buyerName} for purchasing ${selectedTier.name}!\n\nYour download bundle:\n1. The_Full_Stack_Playbook_v2025.pdf\n2. The_Full_Stack_Playbook.epub\n3. GitHub Repo Access: https://github.com/codecraft-pro/fullstack-playbook-bonus\n4. Community Discord Invite: https://discord.gg/codecraft-community`;
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute('href', encodeURI(dummyFile));
        downloadAnchor.setAttribute('download', 'CodeCraft_Playbook_Welcome.txt');
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
      }, 1200);
    });
  }

  // 11. Toast Notifications Helper
  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `p-3.5 rounded-xl border text-xs font-semibold shadow-2xl flex items-center gap-2 transform translate-y-3 opacity-0 transition-all duration-300 pointer-events-auto ${
      type === 'success'
        ? 'bg-slate-900 border-emerald-500/80 text-emerald-300'
        : type === 'warning'
        ? 'bg-slate-900 border-amber-500/80 text-amber-300'
        : type === 'error'
        ? 'bg-slate-900 border-rose-500/80 text-rose-300'
        : 'bg-slate-900 border-cyan-500/80 text-cyan-300'
    }`;

    toast.innerHTML = `
      <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
      <span>${message}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.remove('translate-y-3', 'opacity-0');
    }, 10);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }

  // Initial pricing refresh
  refreshPricingUI();
});