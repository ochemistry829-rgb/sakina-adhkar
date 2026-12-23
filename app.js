(function () {
  'use strict';

  const DATA = window.ADHKAR_DATA;
  if (!DATA || !Array.isArray(DATA.categories)) return;

  const PREFS_KEY = 'sakina_prefs_v1';
  const SEBHA_KEY_PREFIX = 'sakina_sebha_';
  const PROGRESS_KEY_PREFIX = 'sakina_progress_';
  const AUTHOR_NAME = 'عبدالرحمن حمدي';

  const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const FONT_STEPS = [1.36, 1.48, 1.62, 1.78, 1.94, 2.08];
  const RING_CIRCUMFERENCE = 2 * Math.PI * 16; // r = 16
  const SEBHA_CIRCUMFERENCE = 2 * Math.PI * 100; // r = 100

  function toArabicDigits(value) {
    return String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);
  }

  function normalizeArabic(text) {
    if (!text) return '';
    return String(text)
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .toLowerCase()
      .trim();
  }

  function getTodayKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getRecommendedTab() {
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    // 03:30 to 15:00 -> morning, otherwise evening
    return minutes >= 210 && minutes < 900 ? 'morning' : 'evening';
  }

  function safeReadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function safeWriteJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore quota or storage restriction errors silently
    }
  }

  const todayKey = getTodayKey();
  const recommendedTab = getRecommendedTab();

  const defaultPrefs = {
    theme: 'day',
    fontIndex: 2,
    soundEnabled: true,
    autoAdvance: true,
  };

  const state = {
    prefs: Object.assign({}, defaultPrefs, safeReadJSON(PREFS_KEY, {})),
    progress: safeReadJSON(PROGRESS_KEY_PREFIX + todayKey, {}),
    sebha: Object.assign(
      {
        presetId: DATA.sebhaPresets[0].id,
        customText: '',
        target: 100,
        currentCount: 0,
        cycles: 0,
        totalToday: 0,
      },
      safeReadJSON(SEBHA_KEY_PREFIX + todayKey, {})
    ),
    activeTab: recommendedTab,
    searchQuery: '',
    hideCompleted: false,
    audioCtx: null,
  };

  // DOM References
  const htmlEl = document.documentElement;
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const soundToggleBtn = document.getElementById('sound-toggle-btn');
  const autoScrollToggleBtn = document.getElementById('autoscroll-toggle-btn');
  const fontDecreaseBtn = document.getElementById('font-decrease-btn');
  const fontIncreaseBtn = document.getElementById('font-increase-btn');
  const heroGreetingEl = document.getElementById('hero-greeting');
  const hijriDateEl = document.getElementById('hijri-date');
  const gregorianDateEl = document.getElementById('gregorian-date');
  const timeSuggestionTextEl = document.getElementById('time-suggestion-text');
  const jumpRecommendedBtn = document.getElementById('jump-recommended-btn');
  const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));

  const adhkarView = document.getElementById('adhkar-view');
  const sebhaView = document.getElementById('sebha-view');
  const sectionHeadingEl = document.getElementById('section-heading');
  const sectionDescEl = document.getElementById('section-desc');
  const sectionProgressTextEl = document.getElementById('section-progress-text');
  const sectionProgressFillEl = document.getElementById('section-progress-fill');
  const sectionProgressWrapEl = document.getElementById('section-progress-bar-wrap');
  const searchInputEl = document.getElementById('adhkar-search-input');
  const hideCompletedBtn = document.getElementById('hide-completed-btn');
  const resetSectionBtn = document.getElementById('reset-section-btn');
  const adhkarListEl = document.getElementById('adhkar-list');
  const emptySearchStateEl = document.getElementById('empty-search-state');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const completionCardEl = document.getElementById('completion-card');
  const completionShareBtn = document.getElementById('completion-share-btn');
  const completionResetBtn = document.getElementById('completion-reset-btn');

  // Sebha DOM
  const sebhaPresetsEl = document.getElementById('sebha-presets');
  const sebhaCustomInputEl = document.getElementById('sebha-custom-input');
  const sebhaPhraseEl = document.getElementById('sebha-phrase');
  const sebhaVirtueEl = document.getElementById('sebha-virtue');
  const sebhaTargetBtns = Array.from(document.querySelectorAll('.target-btn'));
  const sebhaTapBtn = document.getElementById('sebha-tap-btn');
  const sebhaRingFgEl = document.getElementById('sebha-ring-fg');
  const sebhaCountNumEl = document.getElementById('sebha-count-num');
  const sebhaCountTargetEl = document.getElementById('sebha-count-target');
  const sebhaCyclesValueEl = document.getElementById('sebha-cycles-value');
  const sebhaTotalValueEl = document.getElementById('sebha-total-value');
  const sebhaResetCycleBtn = document.getElementById('sebha-reset-cycle-btn');
  const sebhaResetAllBtn = document.getElementById('sebha-reset-all-btn');

  // Footer & Toast
  const shareSiteBtn = document.getElementById('share-site-btn');
  const footerYearEl = document.getElementById('footer-year');
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('visible');
    }, 2400);
  }

  function playGentleClick(isCompletion) {
    if (!state.prefs.soundEnabled) return;

    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(isCompletion ? [18, 45, 22] : 12);
      } catch {
        // Ignore vibration failures
      }
    }

    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!state.audioCtx) state.audioCtx = new AudioContextCtor();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();

      const ctx = state.audioCtx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      if (isCompletion) {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.075, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      } else {
        osc.frequency.setValueAtTime(310, now);
        osc.frequency.exponentialRampToValueAtTime(165, now + 0.055);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.048, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
      }
    } catch {
      // Ignore Web Audio errors silently
    }
  }

  function applyPrefs() {
    const theme = state.prefs.theme === 'night' ? 'night' : 'day';
    htmlEl.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'night' ? '#131D1A' : '#286752');
    }

    const idx = Math.min(Math.max(Number(state.prefs.fontIndex) || 0, 0), FONT_STEPS.length - 1);
    state.prefs.fontIndex = idx;
    htmlEl.style.setProperty('--adhkar-font-size', `${FONT_STEPS[idx]}rem`);

    soundToggleBtn.setAttribute('aria-pressed', String(Boolean(state.prefs.soundEnabled)));
    autoScrollToggleBtn.setAttribute('aria-pressed', String(Boolean(state.prefs.autoAdvance)));
  }

  function savePrefs() {
    safeWriteJSON(PREFS_KEY, state.prefs);
  }

  function saveProgress() {
    safeWriteJSON(PROGRESS_KEY_PREFIX + todayKey, state.progress);
  }

  function saveSebha() {
    safeWriteJSON(SEBHA_KEY_PREFIX + todayKey, state.sebha);
  }

  function initDates() {
    const now = new Date();
    let hijriStr = '';
    try {
      hijriStr = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      try {
        hijriStr = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(now);
      } catch {
        hijriStr = '';
      }
    }

    const gregStr = new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);

    hijriDateEl.textContent = hijriStr || '';
    gregorianDateEl.textContent = gregStr;
    if (!hijriStr) {
      const sep = document.querySelector('.date-sep');
      if (sep) sep.classList.add('hidden');
    }
    if (footerYearEl) {
      footerYearEl.textContent = toArabicDigits(now.getFullYear());
    }

    const recLabel = recommendedTab === 'morning' ? 'أذكار الصباح' : 'أذكار المساء';
    timeSuggestionTextEl.textContent = `الموصى به الآن حسب التوقيت المحلي: ${recLabel}`;
  }

  function getCategory(id) {
    return DATA.categories.find((c) => c.id === id) || DATA.categories[0];
  }

  function updateSectionProgress(category) {
    const total = category.items.length;
    const completed = category.items.filter((item) => (state.progress[item.id] || 0) >= item.count).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    sectionProgressTextEl.textContent = `${toArabicDigits(completed)} / ${toArabicDigits(total)}`;
    sectionProgressFillEl.style.width = `${pct}%`;
    sectionProgressWrapEl.setAttribute('aria-valuenow', String(pct));

    if (total > 0 && completed === total) {
      completionCardEl.classList.remove('hidden');
    } else {
      completionCardEl.classList.add('hidden');
    }
  }

  function createIconSVG(pathMarkup) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = pathMarkup;
    return svg;
  }

  function copyText(text, successMessage) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(successMessage))
        .catch(() => fallbackCopyText(text, successMessage));
    } else {
      fallbackCopyText(text, successMessage);
    }
  }

  function fallbackCopyText(text, successMessage) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMessage);
    } catch {
      showToast('تعذّر النسخ تلقائياً');
    }
    document.body.removeChild(ta);
  }

  function shareContent(title, text, url) {
    if (navigator.share) {
      navigator
        .share({ title, text, url })
        .catch((err) => {
          if (err && err.name === 'AbortError') return;
          copyText(`${text}\n${url || ''}`.trim(), 'تم نسخ النص للمشاركة');
        });
    } else {
      copyText(`${text}\n${url || ''}`.trim(), 'تم نسخ الرابط والنص للمشاركة');
    }
  }

  function formatDhikrShareText(item, categoryLabel) {
    const lines = [];
    lines.push(`${categoryLabel} — ${item.title}`);
    if (item.prefix) lines.push(item.prefix);
    lines.push(item.matn);
    lines.push(`التكرار: ${item.countLabel}`);
    if (item.virtue) lines.push(`الفضل: ${item.virtue}`);
    lines.push(`المصدر: ${item.source}`);
    lines.push(`من موقع سكينة للأذكار الصحيحة — إعداد: ${AUTHOR_NAME}`);
    return lines.join('\n');
  }

  function updateCounterButtonUI(cardEl, item, currentCount) {
    const isDone = currentCount >= item.count;
    const remaining = Math.max(item.count - currentCount, 0);
    const ratio = item.count > 0 ? Math.min(currentCount / item.count, 1) : 1;
    const offset = RING_CIRCUMFERENCE * (1 - ratio);

    cardEl.classList.toggle('completed', isDone);

    const counterBtn = cardEl.querySelector('.counter-btn');
    if (counterBtn) {
      counterBtn.classList.toggle('done', isDone);
      counterBtn.setAttribute('aria-label', isDone ? `${item.title} مكتمل` : `عدّاد ${item.title}: ${currentCount} من ${item.count}`);
    }

    const ringBar = cardEl.querySelector('.counter-ring-bar');
    if (ringBar) {
      ringBar.style.strokeDasharray = String(RING_CIRCUMFERENCE);
      ringBar.style.strokeDashoffset = String(offset);
    }

    const ringValue = cardEl.querySelector('.counter-ring-value');
    if (ringValue) {
      ringValue.textContent = isDone ? '✓' : toArabicDigits(currentCount);
    }

    const labelText = cardEl.querySelector('.counter-label-text');
    if (labelText) {
      if (isDone) {
        labelText.textContent = 'اكتمل بحمد الله';
      } else if (item.count === 1) {
        labelText.textContent = 'اضغط لإتمام الذكر';
      } else {
        labelText.textContent = `متبقٍ ${toArabicDigits(remaining)} من ${toArabicDigits(item.count)}`;
      }
    }
  }

  function scrollToNextIncomplete(currentItemId) {
    if (!state.prefs.autoAdvance) return;
    const cards = Array.from(adhkarListEl.querySelectorAll('.dhikr-card'));
    const currentIdx = cards.findIndex((el) => el.dataset.itemId === currentItemId);
    if (currentIdx === -1) return;

    for (let i = currentIdx + 1; i < cards.length; i += 1) {
      if (!cards[i].classList.contains('completed')) {
        setTimeout(() => {
          cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 280);
        return;
      }
    }
  }

  function renderCategory() {
    if (state.activeTab === 'sebha') {
      adhkarView.classList.add('hidden');
      sebhaView.classList.remove('hidden');
      heroGreetingEl.textContent = 'أكثروا من ذكر الله تطمئن قلوبكم';
      renderSebha();
      return;
    }

    sebhaView.classList.add('hidden');
    adhkarView.classList.remove('hidden');

    const category = getCategory(state.activeTab);
    sectionHeadingEl.textContent = category.label;
    sectionDescEl.textContent = category.subtitle;
    heroGreetingEl.textContent = category.greeting;

    const normQuery = normalizeArabic(state.searchQuery);
    const filteredItems = category.items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        const isDone = (state.progress[item.id] || 0) >= item.count;
        if (state.hideCompleted && isDone) return false;
        if (!normQuery) return true;
        const haystack = normalizeArabic(`${item.title} ${item.prefix || ''} ${item.matn} ${item.virtue || ''} ${item.source || ''}`);
        return haystack.includes(normQuery);
      });

    adhkarListEl.innerHTML = '';

    if (filteredItems.length === 0) {
      emptySearchStateEl.classList.remove('hidden');
      const emptyTitle = emptySearchStateEl.querySelector('.empty-title');
      const emptyDesc = emptySearchStateEl.querySelector('.empty-desc');
      if (state.hideCompleted && !normQuery) {
        emptyTitle.textContent = 'أتممتم جميع أذكار هذا القسم';
        emptyDesc.textContent = 'ألغِ تفعيل خيار «إخفاء المكتمل» لعرض جميع الأذكار مجدداً.';
        clearSearchBtn.textContent = 'إظهار الأذكار المكتملة';
      } else {
        emptyTitle.textContent = 'لم يتم العثور على ذكر مطابق لبحثك';
        emptyDesc.textContent = 'جرّب كتابة كلمة أخرى أو امسح مربع البحث لإظهار جميع الأذكار.';
        clearSearchBtn.textContent = 'إظهار جميع الأذكار';
      }
    } else {
      emptySearchStateEl.classList.add('hidden');

      filteredItems.forEach(({ item, idx }) => {
        const currentCount = state.progress[item.id] || 0;
        const card = document.createElement('article');
        card.className = 'dhikr-card';
        card.dataset.itemId = item.id;
        card.id = `card-${item.id}`;

        const head = document.createElement('div');
        head.className = 'dhikr-card-head';

        const titleGroup = document.createElement('div');
        titleGroup.className = 'dhikr-title-group';

        const indexBadge = document.createElement('span');
        indexBadge.className = 'dhikr-index';
        indexBadge.textContent = toArabicDigits(idx + 1);

        const titleEl = document.createElement('h3');
        titleEl.className = 'dhikr-title';
        titleEl.textContent = item.title;

        titleGroup.append(indexBadge, titleEl);

        const headActions = document.createElement('div');
        headActions.className = 'dhikr-head-actions';

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'mini-action-btn';
        resetBtn.title = 'إعادة عداد هذا الذكر';
        resetBtn.setAttribute('aria-label', `إعادة عداد ${item.title}`);
        resetBtn.appendChild(createIconSVG('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'));
        resetBtn.addEventListener('click', () => {
          delete state.progress[item.id];
          saveProgress();
          updateCounterButtonUI(card, item, 0);
          updateSectionProgress(category);
          showToast('تمت إعادة عداد الذكر');
        });

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'mini-action-btn';
        copyBtn.title = 'نسخ الذكر';
        copyBtn.setAttribute('aria-label', `نسخ ${item.title}`);
        copyBtn.appendChild(createIconSVG('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'));
        copyBtn.addEventListener('click', () => {
          copyText(formatDhikrShareText(item, category.label), 'تم نسخ الذكر بنجاح');
        });

        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'mini-action-btn';
        shareBtn.title = 'مشاركة الذكر';
        shareBtn.setAttribute('aria-label', `مشاركة ${item.title}`);
        shareBtn.appendChild(createIconSVG('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>'));
        shareBtn.addEventListener('click', () => {
          shareContent(item.title, formatDhikrShareText(item, category.label), window.location.href);
        });

        headActions.append(resetBtn, copyBtn, shareBtn);
        head.append(titleGroup, headActions);
        card.appendChild(head);

        if (item.prefix) {
          const prefixEl = document.createElement('p');
          prefixEl.className = 'dhikr-prefix';
          prefixEl.textContent = item.prefix;
          card.appendChild(prefixEl);
        }

        const matnEl = document.createElement('p');
        matnEl.className = 'dhikr-matn';
        matnEl.textContent = item.matn;
        card.appendChild(matnEl);

        const infoEl = document.createElement('div');
        infoEl.className = 'dhikr-info';
        if (item.virtue) {
          const virtueEl = document.createElement('p');
          virtueEl.className = 'dhikr-virtue';
          virtueEl.textContent = item.virtue;
          infoEl.appendChild(virtueEl);
        }
        if (item.source) {
          const sourceEl = document.createElement('p');
          sourceEl.className = 'dhikr-source';
          sourceEl.textContent = `المصدر: ${item.source}`;
          infoEl.appendChild(sourceEl);
        }
        card.appendChild(infoEl);

        const footer = document.createElement('div');
        footer.className = 'dhikr-footer';

        const repeatMeta = document.createElement('span');
        repeatMeta.className = 'dhikr-repeat-meta';
        repeatMeta.textContent = `التكرار المشروع: ${item.countLabel}`;

        const counterBtn = document.createElement('button');
        counterBtn.type = 'button';
        counterBtn.className = 'counter-btn';
        counterBtn.id = `counter-${item.id}`;

        const ringWrap = document.createElement('span');
        ringWrap.className = 'counter-ring-wrap';
        ringWrap.innerHTML = `<svg class="counter-ring-svg" viewBox="0 0 38 38" aria-hidden="true">
          <circle class="counter-ring-track" cx="19" cy="19" r="16"></circle>
          <circle class="counter-ring-bar" cx="19" cy="19" r="16"></circle>
        </svg><span class="counter-ring-value"></span>`;

        const labelText = document.createElement('span');
        labelText.className = 'counter-label-text';

        counterBtn.append(ringWrap, labelText);

        counterBtn.addEventListener('click', () => {
          const current = state.progress[item.id] || 0;
          if (current >= item.count) {
            showToast('تم إتمام هذا الذكر بالفعل');
            return;
          }
          const next = current + 1;
          state.progress[item.id] = next;
          saveProgress();
          const justFinished = next >= item.count;
          playGentleClick(justFinished);
          updateCounterButtonUI(card, item, next);
          updateSectionProgress(category);

          if (justFinished) {
            if (state.hideCompleted) {
              setTimeout(() => renderCategory(), 320);
            } else {
              scrollToNextIncomplete(item.id);
            }
          }
        });

        footer.append(repeatMeta, counterBtn);
        card.appendChild(footer);

        updateCounterButtonUI(card, item, currentCount);
        adhkarListEl.appendChild(card);
      });
    }

    updateSectionProgress(category);
  }

  function setActiveTab(tabId, shouldScroll) {
    state.activeTab = tabId;
    tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === tabId;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      if (isActive && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
    renderCategory();
    if (shouldScroll) {
      const navEl = document.querySelector('.category-nav');
      if (navEl) {
        navEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  // Sebha Functions
  function renderSebhaPresets() {
    sebhaPresetsEl.innerHTML = '';
    DATA.sebhaPresets.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip';
      btn.id = `preset-${preset.id}`;
      btn.textContent = preset.text.length > 36 ? `${preset.text.slice(0, 34)}…` : preset.text;
      if (!state.sebha.customText && state.sebha.presetId === preset.id) {
        btn.classList.add('active');
      }
      btn.addEventListener('click', () => {
        state.sebha.presetId = preset.id;
        state.sebha.customText = '';
        state.sebha.target = preset.defaultTarget;
        state.sebha.currentCount = 0;
        sebhaCustomInputEl.value = '';
        saveSebha();
        renderSebha();
      });
      sebhaPresetsEl.appendChild(btn);
    });
  }

  function renderSebha() {
    renderSebhaPresets();
    const activePreset = DATA.sebhaPresets.find((p) => p.id === state.sebha.presetId) || DATA.sebhaPresets[0];
    const displayPhrase = state.sebha.customText.trim() || activePreset.text;
    sebhaPhraseEl.textContent = displayPhrase;
    sebhaVirtueEl.textContent = state.sebha.customText.trim()
      ? 'الذكر المخصّص — تقبّل الله منكم.'
      : activePreset.virtue;

    const target = Number(state.sebha.target) || 0;
    sebhaTargetBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.target) === target);
    });

    sebhaCountNumEl.textContent = toArabicDigits(state.sebha.currentCount);
    sebhaCountTargetEl.textContent = target > 0 ? `من ${toArabicDigits(target)}` : 'تسبيح مفتوح';
    sebhaCyclesValueEl.textContent = toArabicDigits(state.sebha.cycles);
    sebhaTotalValueEl.textContent = toArabicDigits(state.sebha.totalToday);

    const ratio = target > 0 ? Math.min(state.sebha.currentCount / target, 1) : ((state.sebha.currentCount % 33) / 33);
    sebhaRingFgEl.style.strokeDasharray = String(SEBHA_CIRCUMFERENCE);
    sebhaRingFgEl.style.strokeDashoffset = String(SEBHA_CIRCUMFERENCE * (1 - ratio));
  }

  function incrementSebha() {
    const target = Number(state.sebha.target) || 0;
    state.sebha.totalToday += 1;
    state.sebha.currentCount += 1;

    let completedCycle = false;
    if (target > 0 && state.sebha.currentCount >= target) {
      state.sebha.cycles += 1;
      state.sebha.currentCount = 0;
      completedCycle = true;
      showToast(`أتممت دورة من ${toArabicDigits(target)} تسبيحة — تقبّل الله`);
    }

    playGentleClick(completedCycle);
    saveSebha();
    renderSebha();
  }

  // Wire Event Listeners
  themeToggleBtn.addEventListener('click', () => {
    state.prefs.theme = state.prefs.theme === 'night' ? 'day' : 'night';
    applyPrefs();
    savePrefs();
  });

  soundToggleBtn.addEventListener('click', () => {
    state.prefs.soundEnabled = !state.prefs.soundEnabled;
    applyPrefs();
    savePrefs();
    showToast(state.prefs.soundEnabled ? 'تم تفعيل صوت العداد الخفيف' : 'تم كتم صوت العداد');
  });

  autoScrollToggleBtn.addEventListener('click', () => {
    state.prefs.autoAdvance = !state.prefs.autoAdvance;
    applyPrefs();
    savePrefs();
    showToast(state.prefs.autoAdvance ? 'تم تفعيل الانتقال التلقائي' : 'تم إيقاف الانتقال التلقائي');
  });

  fontDecreaseBtn.addEventListener('click', () => {
    if (state.prefs.fontIndex > 0) {
      state.prefs.fontIndex -= 1;
      applyPrefs();
      savePrefs();
    }
  });

  fontIncreaseBtn.addEventListener('click', () => {
    if (state.prefs.fontIndex < FONT_STEPS.length - 1) {
      state.prefs.fontIndex += 1;
      applyPrefs();
      savePrefs();
    }
  });

  jumpRecommendedBtn.addEventListener('click', () => {
    setActiveTab(recommendedTab, true);
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.tab, false);
    });
  });

  searchInputEl.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderCategory();
  });

  hideCompletedBtn.addEventListener('click', () => {
    state.hideCompleted = !state.hideCompleted;
    hideCompletedBtn.setAttribute('aria-pressed', String(state.hideCompleted));
    renderCategory();
  });

  clearSearchBtn.addEventListener('click', () => {
    if (state.hideCompleted && !normalizeArabic(state.searchQuery)) {
      state.hideCompleted = false;
      hideCompletedBtn.setAttribute('aria-pressed', 'false');
    } else {
      state.searchQuery = '';
      searchInputEl.value = '';
    }
    renderCategory();
  });

  function resetCurrentCategory() {
    const category = getCategory(state.activeTab);
    category.items.forEach((item) => {
      delete state.progress[item.id];
    });
    saveProgress();
    renderCategory();
    showToast(`تمت إعادة ضبط ${category.label}`);
  }

  resetSectionBtn.addEventListener('click', resetCurrentCategory);
  completionResetBtn.addEventListener('click', resetCurrentCategory);

  function triggerSiteShare() {
    const shareText = `موقع سكينة — أذكار الصباح والمساء الصحيحة والسبحة الإلكترونية بتصميم هادئ ومريح للعين.\nإعداد وتطوير: ${AUTHOR_NAME}`;
    shareContent(`سكينة | الأذكار الصحيحة — ${AUTHOR_NAME}`, shareText, window.location.href);
  }

  shareSiteBtn.addEventListener('click', triggerSiteShare);
  completionShareBtn.addEventListener('click', triggerSiteShare);

  // Sebha Listeners
  sebhaCustomInputEl.addEventListener('input', (e) => {
    state.sebha.customText = e.target.value;
    saveSebha();
    renderSebha();
  });

  sebhaTargetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sebha.target = Number(btn.dataset.target) || 0;
      state.sebha.currentCount = 0;
      saveSebha();
      renderSebha();
    });
  });

  sebhaTapBtn.addEventListener('click', incrementSebha);

  sebhaResetCycleBtn.addEventListener('click', () => {
    state.sebha.currentCount = 0;
    saveSebha();
    renderSebha();
    showToast('تم تصفير العداد الحالي');
  });

  sebhaResetAllBtn.addEventListener('click', () => {
    state.sebha.currentCount = 0;
    state.sebha.cycles = 0;
    state.sebha.totalToday = 0;
    saveSebha();
    renderSebha();
    showToast('تم تصفير إحصائيات السبحة لليوم');
  });

  document.addEventListener('keydown', (e) => {
    if (
      state.activeTab === 'sebha' &&
      e.code === 'Space' &&
      document.activeElement !== sebhaCustomInputEl &&
      document.activeElement !== searchInputEl &&
      !(document.activeElement && document.activeElement.tagName === 'BUTTON')
    ) {
      e.preventDefault();
      incrementSebha();
    }
  });

  // PWA Install & Offline Mode
  const installOnlyEls = Array.from(document.querySelectorAll('.install-only'));
  const heroInstallBtn = document.getElementById('hero-install-btn');
  const footerInstallBtn = document.getElementById('footer-install-btn');
  const offlineStatusPill = document.getElementById('offline-status-pill');
  const installModal = document.getElementById('install-modal');
  const installModalClose = document.getElementById('install-modal-close');
  const installModalDoneBtn = document.getElementById('install-modal-done-btn');
  const installModalDesc = document.getElementById('install-modal-desc');
  const installStepsList = document.getElementById('install-steps-list');
  const installCopyLinkBtn = document.getElementById('install-copy-link-btn');

  let deferredInstallPrompt = null;

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function setInstallButtonsVisibility(hidden) {
    installOnlyEls.forEach((el) => {
      el.classList.toggle('hidden', Boolean(hidden));
    });
  }

  function updateOfflineStatus() {
    if (!offlineStatusPill) return;
    offlineStatusPill.classList.toggle('hidden', navigator.onLine !== false);
  }

  function closeInstallModal() {
    if (!installModal) return;
    installModal.classList.add('hidden');
  }

  function openInstallGuide() {
    if (!installModal || !installStepsList || !installModalDesc) return;
    const ua = navigator.userAgent || '';
    const isInApp = /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line|\bwv\b/i.test(ua);
    const isIOS = /iPad|iPhone|iPod/i.test(ua) && !window.MSStream;

    let descText = '';
    let steps = [];

    if (isInApp) {
      descText = 'أنت تتصفح الموقع حالياً من داخل تطبيق محادثة أو تواصل. لظهور زر التثبيت المباشر على شاشة هاتفك:';
      steps = [
        'اضغط على قائمة الخيارات (⋮) بالأعلى واختر «الفتح في متصفح Chrome» أو Safari، أو انسخ الرابط من الزر بالأسفل وافتحه في المتصفح.',
        'بعد فتح الموقع في المتصفح، اضغط مجدداً على «تثبيت التطبيق على هاتفك» ليُثبّت مباشرة ويعمل بدون إنترنت.',
      ];
    } else if (isIOS) {
      descText = 'لتثبيت تطبيق «أذكار سكينة» على شاشة الآيفون أو الآيباد في ثوانٍ:';
      steps = [
        'تأكد من فتح الموقع عبر متصفح Safari.',
        'اضغط على أيقونة المشاركة (Share) في شريط المتصفح بالأسفل.',
        'اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم اضغط «إضافة».',
      ];
    } else {
      descText = 'لتثبيت تطبيق «أذكار سكينة» على هاتفك أو جهازك ليفتح كتطبيق مستقل ويعمل بدون إنترنت:';
      steps = [
        'اضغط على قائمة المتصفح (⋮) أعلى شاشة Google Chrome.',
        'اختر «تثبيت التطبيق» (Install app) أو «الإضافة إلى الشاشة الرئيسية» ثم أكّد التثبيت.',
      ];
    }

    installModalDesc.textContent = descText;
    installStepsList.innerHTML = '';
    steps.forEach((stepText) => {
      const li = document.createElement('li');
      li.textContent = stepText;
      installStepsList.appendChild(li);
    });
    installModal.classList.remove('hidden');
  }

  async function handleInstallClick() {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice && choice.outcome === 'accepted') {
          setInstallButtonsVisibility(true);
          showToast('جارٍ تثبيت تطبيق أذكار سكينة على جهازك');
        }
      } catch {
        deferredInstallPrompt = null;
        openInstallGuide();
      }
      return;
    }
    openInstallGuide();
  }

  if (isStandaloneMode()) {
    setInstallButtonsVisibility(true);
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (!isStandaloneMode()) {
      setInstallButtonsVisibility(false);
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setInstallButtonsVisibility(true);
    closeInstallModal();
    showToast('تم تثبيت تطبيق أذكار سكينة بنجاح');
  });

  if (heroInstallBtn) heroInstallBtn.addEventListener('click', handleInstallClick);
  if (footerInstallBtn) footerInstallBtn.addEventListener('click', handleInstallClick);
  if (installModalClose) installModalClose.addEventListener('click', closeInstallModal);
  if (installModalDoneBtn) installModalDoneBtn.addEventListener('click', closeInstallModal);
  if (installCopyLinkBtn) {
    installCopyLinkBtn.addEventListener('click', () => {
      copyText(window.location.href, 'تم نسخ رابط الموقع بنجاح');
    });
  }
  if (installModal) {
    installModal.addEventListener('click', (e) => {
      if (e.target === installModal) closeInstallModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && installModal && !installModal.classList.contains('hidden')) {
      closeInstallModal();
    }
  });

  window.addEventListener('online', () => {
    updateOfflineStatus();
    showToast('عاد الاتصال بالإنترنت');
  });
  window.addEventListener('offline', () => {
    updateOfflineStatus();
    showToast('أنت الآن في وضع عدم الاتصال — الأذكار متاحة بالكامل');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    });
  }

  // Boot
  applyPrefs();
  initDates();
  updateOfflineStatus();
  if (state.sebha.customText) {
    sebhaCustomInputEl.value = state.sebha.customText;
  }
  setActiveTab(recommendedTab, false);
})();
