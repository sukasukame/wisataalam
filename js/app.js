/**
 * Controller utama UI & sinkronisasi 3D scrolling Puncak Panorama.
 * Menggunakan pembuatan DOM aman (tanpa nested template literals, tanpa inline onclick)
 * dan failure handler untuk mencegah tombol macet.
 */

import {
  getDestinasiInfo,
  getStoryChapters,
  querySpots,
  getSpotById,
  invalidateCache
} from './dataService.js';
import { PanoramaDiorama } from './scene3d.js';

const PAGE_LIMIT = 4;

const state = {
  destinasi: null,
  chapters: [],
  search: '',
  category: 'Semua',
  offset: 0,
  loadedSpots: [],
  totalSpots: 0,
  hasMore: false,
  diorama: null,
  activeChapterIndex: -1
};

const els = {
  canvasStage: document.getElementById('canvas-stage'),
  webglFallback: document.getElementById('webgl-fallback'),
  navBrandName: document.getElementById('nav-brand-name'),
  heroSubjudul: document.getElementById('hero-subjudul'),
  heroTitle: document.getElementById('hero-title'),
  heroTagline: document.getElementById('hero-tagline'),
  heroDesc: document.getElementById('hero-desc'),
  metricTiket: document.getElementById('metric-tiket'),
  metricJam: document.getElementById('metric-jam'),
  metricTinggi: document.getElementById('metric-tinggi'),
  heroMapsBtn: document.getElementById('hero-maps-btn'),
  chaptersContainer: document.getElementById('chapters-container'),
  hudDots: document.getElementById('hud-dots'),
  hudFill: document.getElementById('hud-progress-fill'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  btnSearchSubmit: document.getElementById('btn-search-submit'),
  categoryFilters: document.getElementById('category-filters'),
  directoryMeta: document.getElementById('directory-meta'),
  spotsGrid: document.getElementById('spots-grid'),
  btnLoadMore: document.getElementById('btn-load-more'),
  btnDirectoryRefresh: document.getElementById('btn-directory-refresh'),
  footerTitle: document.getElementById('footer-title'),
  footerAddress: document.getElementById('footer-address'),
  footerWeather: document.getElementById('footer-weather'),
  footerMapsBtn: document.getElementById('footer-maps-btn'),
  footerWaBtn: document.getElementById('footer-wa-btn'),
  drawer: document.getElementById('mobile-drawer'),
  drawerBackdrop: document.getElementById('drawer-backdrop'),
  btnOpenDrawer: document.getElementById('btn-open-drawer'),
  btnCloseDrawer: document.getElementById('btn-close-drawer'),
  btnToggleLite: document.getElementById('btn-toggle-lite'),
  btnHeroLite: document.getElementById('btn-hero-lite'),
  heroLiteText: document.getElementById('hero-lite-text'),
  liteModeBadge: document.getElementById('lite-mode-badge'),
  btnRefreshData: document.getElementById('btn-refresh-data'),
  drawerMapsLink: document.getElementById('drawer-maps-link'),
  drawerWaLink: document.getElementById('drawer-wa-link'),
  modal: document.getElementById('spot-modal'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  modalSpotCode: document.getElementById('modal-spot-code'),
  modalSpotTitle: document.getElementById('modal-spot-title'),
  modalSpotDesc: document.getElementById('modal-spot-desc'),
  modalSpotCategory: document.getElementById('modal-spot-category'),
  modalSpotStatus: document.getElementById('modal-spot-status'),
  modalSpotPrice: document.getElementById('modal-spot-price'),
  modalSpotHours: document.getElementById('modal-spot-hours'),
  modalSpotAccess: document.getElementById('modal-spot-access'),
  modalSpotFacilities: document.getElementById('modal-spot-facilities'),
  modalMapsLink: document.getElementById('modal-maps-link'),
  modalWaLink: document.getElementById('modal-wa-link'),
  errorBanner: document.getElementById('error-banner'),
  errorMessage: document.getElementById('error-message'),
  btnRetryLoad: document.getElementById('btn-retry-load'),
  toastContainer: document.getElementById('toast-container')
};

function formatRupiah(amount) {
  if (!amount || amount <= 0) {
    return 'Termasuk Tiket Masuk';
  }
  return 'Rp ' + Number(amount).toLocaleString('id-ID');
}

function buildWhatsAppUrl(phone, text) {
  return 'https://wa.me/' + encodeURIComponent(phone) + '?text=' + encodeURIComponent(text);
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(function () {
    if (toast.parentNode) {
      toast.parentNode.removeChild(toast);
    }
  }, 3000);
}

function renderDestinasi(info) {
  state.destinasi = info;
  document.title = info.namaDestinasi + ' — Wisata Alam 3D Interaktif';
  els.navBrandName.textContent = info.namaDestinasi;
  els.heroSubjudul.textContent = info.subjudul;
  els.heroTitle.textContent = info.namaDestinasi;
  els.heroTagline.textContent = info.tagline;
  els.heroDesc.textContent = info.deskripsiSingkat;

  els.metricTiket.textContent = 'Rp ' + Number(info.hargaTiketUtama).toLocaleString('id-ID');
  els.metricJam.textContent = info.jamOperasional;
  els.metricTinggi.textContent = Number(info.ketinggianMdpl).toLocaleString('id-ID') + ' mdpl';

  const defaultWaUrl = buildWhatsAppUrl(
    info.nomorWhatsapp,
    'Halo Admin ' + info.namaDestinasi + ', saya ingin menanyakan info kunjungan wisata.'
  );

  els.heroMapsBtn.href = info.urlGoogleMaps;
  els.footerMapsBtn.href = info.urlGoogleMaps;
  els.drawerMapsLink.href = info.urlGoogleMaps;
  els.footerWaBtn.href = defaultWaUrl;
  els.drawerWaLink.href = defaultWaUrl;

  els.footerTitle.textContent = 'Lokasi & Info ' + info.namaDestinasi;
  els.footerAddress.textContent = info.alamatSingkat;
  els.footerWeather.textContent =
    'Suhu rata-rata ' + info.suhuRataRata + ' • Jam operasional ' + info.jamOperasional;
}

function renderChapters(chapters) {
  state.chapters = chapters;
  els.chaptersContainer.textContent = '';
  els.hudDots.textContent = '';

  chapters.forEach(function (spot, index) {
    const step = document.createElement('article');
    step.className = 'chapter-step' + (index % 2 === 1 ? ' align-right' : '');
    step.id = 'chapter-' + spot.urutanChapter;
    step.setAttribute('data-chapter-idx', String(index));

    const card = document.createElement('div');
    card.className = 'chapter-card';

    const meta = document.createElement('div');
    meta.className = 'chapter-meta';

    const num = document.createElement('span');
    num.className = 'chapter-number';
    num.textContent = 'Titik 0' + spot.urutanChapter;

    const cat = document.createElement('span');
    cat.className = 'chapter-category';
    cat.textContent = spot.kategori;

    meta.appendChild(num);
    meta.appendChild(cat);

    const title = document.createElement('h2');
    title.className = 'chapter-title';
    title.textContent = spot.namaSpot;

    const summary = document.createElement('p');
    summary.className = 'chapter-summary';
    summary.textContent = spot.ringkasan;

    const footer = document.createElement('div');
    footer.className = 'chapter-footer';

    const price = document.createElement('span');
    price.className = 'chapter-price';
    price.textContent = formatRupiah(spot.hargaTambahan);

    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.className = 'btn-secondary';
    detailBtn.textContent = 'Lihat Detail Spot';
    detailBtn.setAttribute('data-spot-id', spot.id);

    footer.appendChild(price);
    footer.appendChild(detailBtn);

    card.appendChild(meta);
    card.appendChild(title);
    card.appendChild(summary);
    card.appendChild(footer);
    step.appendChild(card);
    els.chaptersContainer.appendChild(step);

    // Tambah dot navigasi di HUD samping
    const li = document.createElement('li');
    const dotBtn = document.createElement('button');
    dotBtn.type = 'button';
    dotBtn.className = 'hud-dot-btn';
    dotBtn.title = spot.namaSpot;
    dotBtn.setAttribute('aria-label', 'Menuju ' + spot.namaSpot);
    dotBtn.setAttribute('data-target-chapter', step.id);
    li.appendChild(dotBtn);
    els.hudDots.appendChild(li);
  });
}

function renderCategories(categories) {
  els.categoryFilters.textContent = '';
  categories.forEach(function (cat) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-pill' + (cat === state.category ? ' active' : '');
    btn.textContent = cat;
    btn.setAttribute('data-category', cat);
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(cat === state.category));
    els.categoryFilters.appendChild(btn);
  });
}

function renderSpotsGrid(append) {
  if (!append) {
    els.spotsGrid.textContent = '';
  }

  if (state.loadedSpots.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'Tidak ada spot wisata yang cocok dengan kata kunci atau kategori tersebut.';
    els.spotsGrid.appendChild(empty);
  } else {
    const startIdx = append ? els.spotsGrid.children.length : 0;
    const sliceToRender = state.loadedSpots.slice(startIdx);

    sliceToRender.forEach(function (spot) {
      const card = document.createElement('article');
      card.className = 'spot-card';

      const top = document.createElement('div');
      top.className = 'spot-card-top';

      const code = document.createElement('span');
      code.className = 'spot-id-text';
      code.textContent = spot.id + ' • ' + spot.kategori;

      const status = document.createElement('span');
      status.className = 'spot-status-badge';
      status.textContent = spot.statusBuka;

      top.appendChild(code);
      top.appendChild(status);

      const title = document.createElement('h3');
      title.className = 'spot-card-title';
      title.textContent = spot.namaSpot;

      const desc = document.createElement('p');
      desc.className = 'spot-card-desc';
      desc.textContent = spot.ringkasan;

      const bodyWrap = document.createElement('div');
      bodyWrap.appendChild(top);
      bodyWrap.appendChild(title);
      bodyWrap.appendChild(desc);

      const bottom = document.createElement('div');
      bottom.className = 'spot-card-bottom';

      const info = document.createElement('span');
      info.className = 'spot-card-info';
      info.textContent = formatRupiah(spot.hargaTambahan);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-primary';
      btn.textContent = 'Detail & Rute';
      btn.setAttribute('data-spot-id', spot.id);

      bottom.appendChild(info);
      bottom.appendChild(btn);

      card.appendChild(bodyWrap);
      card.appendChild(bottom);
      els.spotsGrid.appendChild(card);
    });
  }

  els.directoryMeta.textContent =
    'Menampilkan ' + state.loadedSpots.length + ' dari ' + state.totalSpots + ' spot tersedia';

  if (state.hasMore) {
    els.btnLoadMore.classList.remove('hidden');
  } else {
    els.btnLoadMore.classList.add('hidden');
  }
}

async function runDirectoryQuery(options = {}) {
  const append = Boolean(options.append);
  const forceRefresh = Boolean(options.forceRefresh);
  const nextOffset = append ? state.offset + PAGE_LIMIT : 0;

  els.btnSearchSubmit.disabled = true;
  els.btnLoadMore.disabled = true;
  els.btnDirectoryRefresh.disabled = true;

  try {
    const result = await querySpots({
      search: state.search,
      category: state.category,
      limit: PAGE_LIMIT,
      offset: nextOffset,
      forceRefresh: forceRefresh
    });

    state.offset = nextOffset;
    state.totalSpots = result.total;
    state.hasMore = result.hasMore;
    state.loadedSpots = append ? state.loadedSpots.concat(result.items) : result.items;

    renderCategories(result.categories);
    renderSpotsGrid(append);

    if (forceRefresh) {
      showToast('Data wisata berhasil disinkronkan ulang.');
    }
  } catch (err) {
    showToast(err.message || 'Gagal memproses daftar spot.');
  } finally {
    els.btnSearchSubmit.disabled = false;
    els.btnLoadMore.disabled = false;
    els.btnDirectoryRefresh.disabled = false;
  }
}

async function openSpotModal(spotId) {
  try {
    const spot = await getSpotById(spotId);
    if (!spot) {
      showToast('Detail spot tidak ditemukan.');
      return;
    }

    els.modalSpotCode.textContent = spot.id + ' • Titik 0' + spot.urutanChapter;
    els.modalSpotTitle.textContent = spot.namaSpot;
    els.modalSpotDesc.textContent = spot.deskripsiLengkap;
    els.modalSpotCategory.textContent = spot.kategori;
    els.modalSpotStatus.textContent = spot.statusBuka;
    els.modalSpotPrice.textContent = formatRupiah(spot.hargaTambahan);
    els.modalSpotHours.textContent = spot.jamSpot;
    els.modalSpotAccess.textContent = spot.aksesibilitas;

    els.modalSpotFacilities.textContent = '';
    spot.fasilitas.forEach(function (fac) {
      const chip = document.createElement('span');
      chip.className = 'facility-chip';
      chip.textContent = fac;
      els.modalSpotFacilities.appendChild(chip);
    });

    if (state.destinasi) {
      els.modalMapsLink.href = state.destinasi.urlGoogleMaps;
      els.modalWaLink.href = buildWhatsAppUrl(
        state.destinasi.nomorWhatsapp,
        'Halo Admin ' +
          state.destinasi.namaDestinasi +
          ', saya ingin bertanya tentang spot "' +
          spot.namaSpot +
          '" (' +
          spot.id +
          ').'
      );
    }

    els.modal.classList.remove('hidden');
    els.modal.setAttribute('aria-hidden', 'false');
    els.btnCloseModal.focus();
  } catch (err) {
    showToast('Gagal membuka detail spot.');
  }
}

function closeSpotModal() {
  els.modal.classList.add('hidden');
  els.modal.setAttribute('aria-hidden', 'true');
}

function openDrawer() {
  els.drawer.classList.remove('hidden');
  els.drawer.setAttribute('aria-hidden', 'false');
  els.btnOpenDrawer.setAttribute('aria-expanded', 'true');
}

function closeDrawer() {
  els.drawer.classList.add('hidden');
  els.drawer.setAttribute('aria-hidden', 'true');
  els.btnOpenDrawer.setAttribute('aria-expanded', 'false');
}

function syncLiteModeUi(status) {
  const isLite = Boolean(status.liteMode);
  els.liteModeBadge.textContent = isLite ? 'Aktif' : 'Nonaktif';
  if (isLite) {
    els.liteModeBadge.classList.add('active');
    els.btnHeroLite.classList.add('active');
    els.heroLiteText.textContent = 'Mode Ringan: Aktif';
  } else {
    els.liteModeBadge.classList.remove('active');
    els.btnHeroLite.classList.remove('active');
    els.heroLiteText.textContent = 'Mode Ringan';
  }

  if (!status.webglAvailable) {
    els.canvasStage.classList.add('hidden');
    els.webglFallback.classList.remove('hidden');
  }
}

function handleScroll3D() {
  if (!state.chapters || state.chapters.length === 0) return;

  const storyEl = document.getElementById('story-chapters');
  const rect = storyEl.getBoundingClientRect();
  const viewportH = window.innerHeight || 800;

  // Hitung progres 0..1 dari Hero hingga akhir chapter story
  const totalTravel = storyEl.offsetHeight;
  const scrolledIntoStory = Math.max(0, viewportH * 0.45 - rect.top);
  const progress = Math.max(0, Math.min(1, scrolledIntoStory / Math.max(1, totalTravel - viewportH * 0.25)));

  els.hudFill.style.height = Math.round(progress * 100) + '%';

  if (state.diorama) {
    state.diorama.updateScrollState(progress, state.chapters);
  }

  // Sorot kartu chapter dan dot HUD terdekat
  const steps = els.chaptersContainer.querySelectorAll('.chapter-step');
  let closestIdx = -1;
  let minDistance = Infinity;
  const centerTarget = viewportH * 0.5;

  steps.forEach(function (step, idx) {
    const stepRect = step.getBoundingClientRect();
    const stepCenter = stepRect.top + stepRect.height / 2;
    const dist = Math.abs(stepCenter - centerTarget);
    if (dist < minDistance && stepRect.top < viewportH * 0.85 && stepRect.bottom > viewportH * 0.15) {
      minDistance = dist;
      closestIdx = idx;
    }
  });

  if (closestIdx !== state.activeChapterIndex) {
    state.activeChapterIndex = closestIdx;
    steps.forEach(function (step, idx) {
      const card = step.querySelector('.chapter-card');
      if (card) {
        card.classList.toggle('is-active', idx === closestIdx);
      }
    });
    const dotBtns = els.hudDots.querySelectorAll('.hud-dot-btn');
    dotBtns.forEach(function (dot, idx) {
      dot.classList.toggle('active', idx === closestIdx);
    });
  }
}

async function initApp(forceRefresh = false) {
  els.errorBanner.classList.add('hidden');
  els.btnRetryLoad.disabled = true;

  try {
    const [destinasi, chapters] = await Promise.all([
      getDestinasiInfo(forceRefresh),
      getStoryChapters(forceRefresh)
    ]);

    renderDestinasi(destinasi);
    renderChapters(chapters);

    if (!state.diorama) {
      state.diorama = new PanoramaDiorama(els.canvasStage, {
        onSelectSpot: function (spotId) {
          openSpotModal(spotId);
        },
        onStatusChange: function (status) {
          syncLiteModeUi(status);
        }
      });
    }

    // Ambil seluruh spot dari layer data untuk pin marker 3D
    const allSpotsResult = await querySpots({ limit: 50, offset: 0, forceRefresh: forceRefresh });
    state.diorama.setSpots(allSpotsResult.items);

    await runDirectoryQuery({ append: false, forceRefresh: false });
    handleScroll3D();
  } catch (err) {
    const isFileProtocol = window.location.protocol === 'file:';
    els.errorMessage.textContent = isFileProtocol
      ? 'Website ini perlu dibuka melalui server web (misal: Vercel, GitHub Pages, atau "npx serve wisata-3d") karena browser memblokir pembacaan file data jika dibuka langsung via file://.'
      : err.message || 'Terjadi kendala saat memuat data wisata.';
    els.errorBanner.classList.remove('hidden');
  } finally {
    els.btnRetryLoad.disabled = false;
  }
}

function bindEvents() {
  // Event delegation untuk semua tombol detail spot (aman dari karakter kutip pada nama)
  document.addEventListener('click', function (e) {
    const spotTrigger = e.target.closest('[data-spot-id]');
    if (spotTrigger) {
      const spotId = spotTrigger.getAttribute('data-spot-id');
      if (spotId) {
        openSpotModal(spotId);
      }
      return;
    }

    const hudTrigger = e.target.closest('[data-target-chapter]');
    if (hudTrigger) {
      const targetId = hudTrigger.getAttribute('data-target-chapter');
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  });

  // Form pencarian (Wajib preventDefault)
  els.searchForm.addEventListener('submit', function (e) {
    e.preventDefault();
    state.search = els.searchInput.value;
    runDirectoryQuery({ append: false });
  });

  let searchTimer = null;
  els.searchInput.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.search = els.searchInput.value;
      runDirectoryQuery({ append: false });
    }, 240);
  });

  // Filter kategori
  els.categoryFilters.addEventListener('click', function (e) {
    const pill = e.target.closest('[data-category]');
    if (!pill) return;
    state.category = pill.getAttribute('data-category');
    runDirectoryQuery({ append: false });
  });

  // Pagination Muat Lebih Banyak
  els.btnLoadMore.addEventListener('click', function () {
    runDirectoryQuery({ append: true });
  });

  // Tombol Refresh Data (invalidate cache & muat ulang)
  function triggerRefresh() {
    invalidateCache();
    runDirectoryQuery({ append: false, forceRefresh: true });
  }
  els.btnDirectoryRefresh.addEventListener('click', triggerRefresh);
  els.btnRefreshData.addEventListener('click', function () {
    closeDrawer();
    triggerRefresh();
  });

  // Toggle Mode Ringan 3D
  function toggleLiteMode() {
    if (!state.diorama) return;
    const next = !state.diorama.liteMode;
    state.diorama.setLiteMode(next);
    showToast(next ? 'Mode Ringan 3D diaktifkan.' : 'Mode 3D Penuh diaktifkan.');
  }
  els.btnToggleLite.addEventListener('click', toggleLiteMode);
  els.btnHeroLite.addEventListener('click', toggleLiteMode);

  // Drawer & Modal Controls
  els.btnOpenDrawer.addEventListener('click', openDrawer);
  els.btnCloseDrawer.addEventListener('click', closeDrawer);
  els.drawerBackdrop.addEventListener('click', closeDrawer);
  els.drawer.querySelectorAll('.drawer-link').forEach(function (link) {
    link.addEventListener('click', closeDrawer);
  });

  els.btnCloseModal.addEventListener('click', closeSpotModal);
  els.modalBackdrop.addEventListener('click', closeSpotModal);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeSpotModal();
      closeDrawer();
    }
  });

  els.btnRetryLoad.addEventListener('click', function () {
    initApp(true);
  });

  let scrollTicking = false;
  window.addEventListener(
    'scroll',
    function () {
      if (!scrollTicking) {
        scrollTicking = true;
        requestAnimationFrame(function () {
          handleScroll3D();
          scrollTicking = false;
        });
      }
    },
    { passive: true }
  );
}

bindEvents();
initApp(false);
