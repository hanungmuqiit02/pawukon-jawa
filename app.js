(() => {
  'use strict';

  /* ========================================================================
     Constants & Reference Date (17 Desember 2023 = Hari ke-0, Minggu Sinta)
     ======================================================================== */
  const REFERENCE_UTC_MS = Date.UTC(2023, 11, 17);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const CYCLE_DAYS = 210;

  const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const SYMBOL_CONFIG = [
    { key: 'dewa', label: 'Dewa' },
    { key: 'pohon', label: 'Pohon' },
    { key: 'burung', label: 'Burung' },
    { key: 'bangunan', label: 'Bangunan' },
    { key: 'umbul_umbul', label: 'Umbul-umbul' },
    { key: 'jembangan', label: 'Jembangan' },
    { key: 'khusus', label: 'Simbol Khusus' }
  ];

  const VIEW_MODE_STORAGE_KEY = 'pawukon_view_mode';

  /* ========================================================================
     State
     ======================================================================== */
  let wukuList = [];
  let currentCalcWuku = null;
  let activeModalIndex = 0;
  let lastFocusedBeforeModal = null;
  let viewMode = loadSavedViewMode();

  function loadSavedViewMode() {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      return saved === 'split' ? 'split' : 'flip';
    } catch {
      return 'flip';
    }
  }

  function saveViewMode(mode) {
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }

  /* ========================================================================
     DOM References
     ======================================================================== */
  const tabButtons = document.querySelectorAll('.tab-btn');
  const panelCalc = document.getElementById('panel-calc');
  const panelExplore = document.getElementById('panel-explore');
  const appError = document.getElementById('app-error');

  const form = document.getElementById('wuku-form');
  const birthdateInput = document.getElementById('birthdate');
  const afterMaghribInput = document.getElementById('after-maghrib');
  const birthdateError = document.getElementById('birthdate-error');

  const emptyIntro = document.getElementById('empty-intro');
  const resultSection = document.getElementById('result-section');
  const resultMeta = document.getElementById('result-meta');
  const calcCardMount = document.getElementById('calc-card-mount');
  const exploreShortcutBtn = document.getElementById('explore-shortcut-btn');

  const wukuGrid = document.getElementById('wuku-grid');
  const wukuSearch = document.getElementById('wuku-search');
  const searchEmpty = document.getElementById('search-empty');

  const modalBackdrop = document.getElementById('wuku-modal');
  const modalShell = modalBackdrop.querySelector('.modal-shell');
  const modalWukuIndex = document.getElementById('modal-wuku-index');
  const modalWukuTitle = document.getElementById('modal-wuku-title');
  const modalCardMount = document.getElementById('modal-card-mount');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalPrevBtn = document.getElementById('modal-prev-btn');
  const modalNextBtn = document.getElementById('modal-next-btn');
  const modalPrevLabel = document.getElementById('modal-prev-label');
  const modalNextLabel = document.getElementById('modal-next-label');

  /* ========================================================================
     Utilities
     ======================================================================== */
  function resolveAssetPath(path) {
    if (!path) return '';
    if (path.startsWith('./') || path.startsWith('../') || /^https?:\/\//i.test(path)) {
      return path;
    }
    return './' + path.replace(/^\/+/, '');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  /**
   * Menghitung wuku menggunakan Date.UTC agar bebas dari bug zona waktu.
   * Patokan: 17 Desember 2023 = hari ke-0 (Minggu Wuku Sinta).
   */
  function calculateWukuFromDateString(dateStr, afterMaghrib) {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) {
      return null;
    }

    const [year, month, day] = parts;
    const birthUtcMs = Date.UTC(year, month - 1, day);
    const birthDateObj = new Date(birthUtcMs);

    // Validasi agar tanggal seperti 2023-02-30 tidak lolos diam-diam
    if (
      birthDateObj.getUTCFullYear() !== year ||
      birthDateObj.getUTCMonth() !== month - 1 ||
      birthDateObj.getUTCDate() !== day
    ) {
      return null;
    }

    let selisihHari = Math.round((birthUtcMs - REFERENCE_UTC_MS) / MS_PER_DAY);
    if (afterMaghrib) {
      selisihHari += 1;
    }

    const hariDalamSiklus = ((selisihHari % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS;
    const wukuIndex = Math.floor(hariDalamSiklus / 7);
    const hariJawaIndex = hariDalamSiklus % 7;

    const hariMasehi = HARI_ID[birthDateObj.getUTCDay()];
    const hariJawa = HARI_ID[hariJawaIndex];
    const tanggalFormatted = `${day} ${BULAN_ID[month - 1]} ${year}`;

    return {
      wukuIndex,
      hariMasehi,
      hariJawa,
      tanggalFormatted,
      afterMaghrib: Boolean(afterMaghrib)
    };
  }

  /* ========================================================================
     3D Flip Card Component Factory
     ======================================================================== */
  function buildSymbolsHtml(simbol) {
    if (!simbol || typeof simbol !== 'object') return '';

    const items = [];
    for (const cfg of SYMBOL_CONFIG) {
      const entry = simbol[cfg.key];
      if (!entry) continue;

      items.push(`
        <li class="symbol-item">
          <div class="symbol-head">
            <span class="symbol-tag">${escapeHtml(cfg.label)}</span>
            <span class="symbol-name">${escapeHtml(entry.nama)}</span>
          </div>
          <p class="symbol-meaning">${escapeHtml(entry.makna)}</p>
        </li>
      `);
    }

    return items.join('');
  }

  function buildCatatanPraktisHtml(catatan) {
    if (!catatan) return '';
    return `
      <section class="catatan-box" aria-label="Catatan Praktis">
        <p class="catatan-kicker">Catatan Praktis</p>
        <h4 class="catatan-field">${escapeHtml(catatan.bidang)}</h4>
        <p class="catatan-body">${escapeHtml(catatan.isi)}</p>
      </section>
    `;
  }

  function buildDetailSectionsHtml(wuku) {
    const symbolsHtml = buildSymbolsHtml(wuku.simbol);
    const catatanHtml = buildCatatanPraktisHtml(wuku.catatan_praktis);

    return `
      <section aria-label="Makna Simbol">
        <p class="back-section-label">Makna Simbol</p>
        <ul class="symbol-list">
          ${symbolsHtml}
        </ul>
      </section>

      <section class="sengkala-box" aria-label="Sengkala">
        <p class="sengkala-kicker">Sengkala</p>
        <h4 class="sengkala-title">${escapeHtml(wuku.sengkala.utama)}</h4>
        <p class="sengkala-meaning">${escapeHtml(wuku.sengkala.makna)}</p>
      </section>

      ${catatanHtml}
    `;
  }

  function buildViewModeBarHtml() {
    const isFlip = viewMode === 'flip';
    return `
      <div class="view-mode-bar">
        <div class="view-mode-switch" role="group" aria-label="Pilihan tampilan kartu">
          <button
            type="button"
            class="view-mode-btn${isFlip ? ' is-active' : ''}"
            data-view-mode="flip"
            aria-pressed="${isFlip}"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="5" y="3" width="14" height="18" rx="2"></rect>
              <path d="M9 9h6"></path>
              <path d="M9 13h4"></path>
            </svg>
            <span>Kartu 3D</span>
          </button>
          <button
            type="button"
            class="view-mode-btn${!isFlip ? ' is-active' : ''}"
            data-view-mode="split"
            aria-pressed="${!isFlip}"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="7.5" height="16" rx="1.5"></rect>
              <rect x="13.5" y="4" width="7.5" height="16" rx="1.5"></rect>
            </svg>
            <span>Bersebelahan</span>
          </button>
        </div>
      </div>
    `;
  }

  function setViewMode(nextMode) {
    if (nextMode !== 'flip' && nextMode !== 'split') return;
    if (viewMode === nextMode) return;
    viewMode = nextMode;
    saveViewMode(nextMode);

    if (currentCalcWuku && !resultSection.hidden) {
      renderWukuViewer(calcCardMount, currentCalcWuku, { isModal: false });
    }
    if (!modalBackdrop.hidden && wukuList[activeModalIndex]) {
      renderWukuViewer(modalCardMount, wukuList[activeModalIndex], { isModal: true });
    }
  }

  function bindViewModeSwitch(mountEl) {
    const modeButtons = mountEl.querySelectorAll('.view-mode-btn');
    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        setViewMode(btn.dataset.viewMode);
      });
    });
  }

  function renderWukuViewer(mountEl, wuku, { isModal = false } = {}) {
    const isSplit = viewMode === 'split';
    mountEl.classList.toggle('is-split', isSplit);
    if (isModal && modalShell) {
      modalShell.classList.toggle('is-split', isSplit);
    }

    const imgSrc = resolveAssetPath(wuku.gambar);
    const detailSectionsHtml = buildDetailSectionsHtml(wuku);
    const viewBarHtml = buildViewModeBarHtml();

    if (isSplit) {
      mountEl.innerHTML = `
        ${viewBarHtml}
        <div class="split-view">
          <div class="split-art-col">
            <div class="split-art-card">
              <img
                src="${escapeHtml(imgSrc)}"
                alt="Ilustrasi kartu Wuku ${escapeHtml(wuku.nama)}"
                class="wuku-artwork"
                width="466"
                height="659"
                decoding="async"
              >
            </div>
          </div>

          <article class="split-detail-panel" aria-label="Makna Wuku ${escapeHtml(wuku.nama)}">
            <header class="split-detail-header">
              <span class="card-back-number">Wuku ${pad2(wuku.id)} dari 30</span>
              <h3 class="card-back-title">${escapeHtml(wuku.nama)}</h3>
            </header>
            <div class="split-detail-body">
              ${detailSectionsHtml}
            </div>
          </article>
        </div>
      `;

      bindViewModeSwitch(mountEl);
      const splitBody = mountEl.querySelector('.split-detail-body');
      if (splitBody) splitBody.scrollTop = 0;
      return;
    }

    mountEl.innerHTML = `
      ${viewBarHtml}
      <div
        class="flip-scene"
        tabindex="0"
        role="button"
        aria-pressed="false"
        aria-label="Kartu Wuku ${escapeHtml(wuku.nama)}. Tekan Enter atau Spasi untuk membalik kartu."
      >
        <div class="flip-card-inner">
          <!-- Sisi Depan -->
          <div class="flip-face flip-face--front">
            <img
              src="${escapeHtml(imgSrc)}"
              alt="Ilustrasi kartu Wuku ${escapeHtml(wuku.nama)}"
              class="wuku-artwork"
              width="466"
              height="659"
              decoding="async"
            >
          </div>

          <!-- Sisi Belakang -->
          <div class="flip-face flip-face--back" aria-hidden="true">
            <div class="card-back-header" data-flip-trigger="true" title="Ketuk untuk kembali ke sisi depan">
              <div class="card-back-title-wrap">
                <span class="card-back-number">Wuku ${pad2(wuku.id)} dari 30</span>
                <h3 class="card-back-title">${escapeHtml(wuku.nama)}</h3>
              </div>
              <button type="button" class="card-back-flip-btn" data-flip-trigger="true" aria-label="Lihat ilustrasi depan">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path>
                  <path d="M3 3v5h5"></path>
                </svg>
                <span>Ilustrasi</span>
              </button>
            </div>

            <div class="card-back-scroll">
              ${detailSectionsHtml}
            </div>
          </div>
        </div>
      </div>

      <button type="button" class="flip-hint-btn" aria-label="Balik kartu wuku">
        <svg class="flip-hint-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
          <path d="M3 3v5h5"></path>
          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
          <path d="M16 16h5v5"></path>
        </svg>
        <span class="flip-hint-text">Ketuk kartu untuk melihat makna simbol</span>
      </button>
    `;

    bindViewModeSwitch(mountEl);

    const scene = mountEl.querySelector('.flip-scene');
    const frontFace = mountEl.querySelector('.flip-face--front');
    const backFace = mountEl.querySelector('.flip-face--back');
    const backScroll = mountEl.querySelector('.card-back-scroll');
    const hintBtn = mountEl.querySelector('.flip-hint-btn');
    const hintText = mountEl.querySelector('.flip-hint-text');

    let isFlipped = false;

    function setFlipped(nextState) {
      isFlipped = Boolean(nextState);
      scene.classList.toggle('is-flipped', isFlipped);
      scene.setAttribute('aria-pressed', String(isFlipped));
      frontFace.setAttribute('aria-hidden', String(isFlipped));
      backFace.setAttribute('aria-hidden', String(!isFlipped));
      hintText.textContent = isFlipped
        ? 'Ketuk untuk kembali melihat ilustrasi kartu'
        : 'Ketuk kartu untuk melihat makna simbol';
    }

    function toggleFlip() {
      setFlipped(!isFlipped);
    }

    // Track pointer movement so scrolling inside back face does not accidentally flip
    let pointerStartX = 0;
    let pointerStartY = 0;
    let wasDragging = false;

    scene.addEventListener('pointerdown', (e) => {
      pointerStartX = e.clientX;
      pointerStartY = e.clientY;
      wasDragging = false;
    });

    scene.addEventListener('pointermove', (e) => {
      if (
        Math.abs(e.clientX - pointerStartX) > 8 ||
        Math.abs(e.clientY - pointerStartY) > 8
      ) {
        wasDragging = true;
      }
    });

    scene.addEventListener('click', (e) => {
      if (wasDragging) return;

      // Jangan flip jika user sedang menyeleksi teks di sisi belakang
      const selection = window.getSelection ? window.getSelection().toString() : '';
      if (isFlipped && selection.length > 0) return;

      // Jika di sisi belakang: klik tombol header / header selalu flip,
      // sedangkan klik di area scroll tetap bisa flip bila bukan drag/seleksi
      if (isFlipped) {
        const trigger = e.target.closest('[data-flip-trigger="true"]');
        if (trigger) {
          toggleFlip();
          return;
        }
        // Klik ringan di area teks sisi belakang: izinkan flip kembali
        toggleFlip();
      } else {
        toggleFlip();
      }
    });

    scene.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        // Biarkan tombol anak menangani aksinya sendiri bila sedang fokus di sana
        if (e.target !== scene && e.target.closest('button')) return;
        e.preventDefault();
        toggleFlip();
      }
    });

    hintBtn.addEventListener('click', toggleFlip);

    // Pastikan selalu mulai dari sisi depan & scroll teratas
    setFlipped(false);
    if (backScroll) backScroll.scrollTop = 0;
  }

  /* ========================================================================
     Tab Navigation
     ======================================================================== */
  function switchTab(tabName) {
    const isCalc = tabName === 'calc';

    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    panelCalc.hidden = !isCalc;
    panelCalc.classList.toggle('is-active', isCalc);

    panelExplore.hidden = isCalc;
    panelExplore.classList.toggle('is-active', !isCalc);
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
    });
  });

  if (exploreShortcutBtn) {
    exploreShortcutBtn.addEventListener('click', () => {
      switchTab('explore');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ========================================================================
     Calculator Form Handler
     ======================================================================== */
  function showFieldError(msg) {
    birthdateError.textContent = msg;
    birthdateError.hidden = !msg;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    if (!wukuList.length) {
      showFieldError('Data wuku belum siap dimuat. Silakan muat ulang halaman.');
      return;
    }

    const dateStr = birthdateInput.value.trim();
    if (!dateStr) {
      showFieldError('Silakan pilih tanggal lahir terlebih dahulu.');
      birthdateInput.focus();
      return;
    }

    const calc = calculateWukuFromDateString(dateStr, afterMaghribInput.checked);
    if (!calc) {
      showFieldError('Format tanggal lahir tidak valid.');
      birthdateInput.focus();
      return;
    }

    showFieldError('');

    const wuku = wukuList[calc.wukuIndex];
    if (!wuku) return;

    const maghribBadge = calc.afterMaghrib
      ? `<div class="result-maghrib-note">Setelah Magrib &rarr; dihitung hari Jawa ${escapeHtml(calc.hariJawa)}</div>`
      : '';

    resultMeta.innerHTML = `
      <span class="result-kicker">Wuku ke-${wuku.id} dari 30</span>
      <h2 class="result-wuku-heading">Wuku ${escapeHtml(wuku.nama)}</h2>
      <p class="result-date-line">Lahir pada <strong>${escapeHtml(calc.hariMasehi)}, ${escapeHtml(calc.tanggalFormatted)}</strong></p>
      ${maghribBadge}
    `;

    // Render ulang kartu (otomatis kembali ke sisi depan bila mode Kartu 3D)
    currentCalcWuku = wuku;
    renderWukuViewer(calcCardMount, wuku, { isModal: false });

    emptyIntro.hidden = true;
    resultSection.hidden = false;

    // Gulir halus ke area hasil di layar kecil
    requestAnimationFrame(() => {
      resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  birthdateInput.addEventListener('input', () => {
    if (!birthdateError.hidden) {
      showFieldError('');
    }
  });

  /* ========================================================================
     Explore All 30 Wuku Grid & Modal
     ======================================================================== */
  function buildExploreGrid() {
    wukuGrid.innerHTML = wukuList
      .map((w) => {
        const idx = w.id - 1;
        const imgSrc = resolveAssetPath(w.gambar);
        const dewaName = w.simbol && w.simbol.dewa ? w.simbol.dewa.nama : '';
        const searchIndex = `${w.id} ${w.nama} ${dewaName}`.toLowerCase();
        return `
          <button
            type="button"
            class="wuku-tile"
            data-wuku-index="${idx}"
            data-search="${escapeHtml(searchIndex)}"
            aria-label="Buka kartu Wuku ${escapeHtml(w.nama)}"
          >
            <div class="wuku-tile-thumb">
              <img
                src="${escapeHtml(imgSrc)}"
                alt="Wuku ${escapeHtml(w.nama)}"
                width="466"
                height="659"
                loading="lazy"
                decoding="async"
              >
            </div>
            <div class="wuku-tile-meta">
              <span class="wuku-tile-name">${escapeHtml(w.nama)}</span>
              <span class="wuku-tile-num">${pad2(w.id)}</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function filterExploreGrid(filterQuery = '') {
    const q = filterQuery.trim().toLowerCase();
    const tiles = wukuGrid.querySelectorAll('.wuku-tile');
    let visibleCount = 0;

    tiles.forEach((tile) => {
      const matches = !q || tile.dataset.search.includes(q);
      tile.hidden = !matches;
      if (matches) visibleCount += 1;
    });

    searchEmpty.hidden = visibleCount > 0;
  }

  function updateModalCard(index) {
    if (!wukuList.length) return;
    const total = wukuList.length;
    activeModalIndex = ((index % total) + total) % total;

    const current = wukuList[activeModalIndex];
    const prevWuku = wukuList[(activeModalIndex - 1 + total) % total];
    const nextWuku = wukuList[(activeModalIndex + 1) % total];

    modalWukuIndex.textContent = `Wuku ${pad2(current.id)} / ${total}`;
    modalWukuTitle.textContent = current.nama;
    modalPrevLabel.textContent = prevWuku.nama;
    modalNextLabel.textContent = nextWuku.nama;

    renderWukuViewer(modalCardMount, current, { isModal: true });
  }

  function openWukuModal(index) {
    lastFocusedBeforeModal = document.activeElement;
    updateModalCard(index);
    modalBackdrop.hidden = false;
    document.body.classList.add('modal-open');
    modalCloseBtn.focus();
  }

  function closeWukuModal() {
    if (modalBackdrop.hidden) return;
    modalBackdrop.hidden = true;
    document.body.classList.remove('modal-open');
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus();
    }
  }

  wukuGrid.addEventListener('click', (e) => {
    const tile = e.target.closest('.wuku-tile');
    if (!tile) return;
    const idx = Number(tile.dataset.wukuIndex);
    if (!Number.isNaN(idx)) {
      openWukuModal(idx);
    }
  });

  wukuSearch.addEventListener('input', (e) => {
    filterExploreGrid(e.target.value);
  });

  modalCloseBtn.addEventListener('click', closeWukuModal);
  modalPrevBtn.addEventListener('click', () => updateModalCard(activeModalIndex - 1));
  modalNextBtn.addEventListener('click', () => updateModalCard(activeModalIndex + 1));

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) {
      closeWukuModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (modalBackdrop.hidden) return;
    if (e.key === 'Escape') {
      closeWukuModal();
    } else if (e.key === 'ArrowLeft') {
      updateModalCard(activeModalIndex - 1);
    } else if (e.key === 'ArrowRight') {
      updateModalCard(activeModalIndex + 1);
    }
  });

  /* ========================================================================
     Initialization & Service Worker Registration
     ======================================================================== */
  async function init() {
    try {
      const response = await fetch('./wuku.json');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!Array.isArray(data) || data.length !== 30) {
        throw new Error('Struktur data wuku.json tidak sesuai.');
      }
      wukuList = data;
      buildExploreGrid();
      filterExploreGrid('');
    } catch (err) {
      appError.textContent = 'Gagal memuat data Pawukon (./wuku.json). Pastikan aplikasi dijalankan melalui web server.';
      appError.hidden = false;
      console.error('Error loading wuku.json:', err);
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Service worker registration failed:', err);
        });
      });
    }
  }

  init();
})();
