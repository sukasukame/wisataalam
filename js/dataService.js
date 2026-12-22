/**
 * Layer layanan data untuk website Puncak Panorama.
 * Menyediakan fetch terisolasi, search, filter, pagination (limit & offset),
 * in-memory caching, dan generator ID sekuensial anti-duplikasi.
 */

const COL = {
  ID: 0,
  URUTAN_CHAPTER: 1,
  NAMA_SPOT: 2,
  KATEGORI: 3,
  RINGKASAN: 4,
  DESKRIPSI_LENGKAP: 5,
  HARGA_TAMBAHAN: 6,
  JAM_SPOT: 7,
  AKSESIBILITAS: 8,
  STATUS_BUKA: 9,
  KOORDINAT_3D: 10,
  WARNA_AKSEN: 11
};

const DATA_ENDPOINT = './data/wisataData.json';
const queryCache = new Map();
let rawDatasetCache = null;

/**
 * Mengambil seluruh dataset dari sumber JSON eksternal dengan cache memori.
 * @param {boolean} forceRefresh - Paksa muat ulang dari sumber data.
 * @returns {Promise<{destinasi: Object, spots: Array}>}
 */
export async function fetchDataset(forceRefresh = false) {
  if (rawDatasetCache && !forceRefresh) {
    return rawDatasetCache;
  }

  if (forceRefresh) {
    queryCache.clear();
    rawDatasetCache = null;
  }

  const response = await fetch(DATA_ENDPOINT, {
    cache: forceRefresh ? 'no-cache' : 'default'
  });

  if (!response.ok) {
    throw new Error('Gagal memuat data wisata (HTTP ' + response.status + ').');
  }

  const payload = await response.json();
  if (!payload || !payload.destinasi || !Array.isArray(payload.spots)) {
    throw new Error('Format data wisata tidak valid.');
  }

  // Normalisasi ke struktur terindeks & terpetakan sesuai standar integritas data
  const normalizedSpots = payload.spots.map(function (item) {
    const row = [
      String(item.id || ''),
      Number(item.urutanChapter || 0),
      String(item.namaSpot || ''),
      String(item.kategori || 'Alam'),
      String(item.ringkasan || ''),
      String(item.deskripsiLengkap || ''),
      Number(item.hargaTambahan || 0),
      String(item.jamSpot || ''),
      String(item.aksesibilitas || ''),
      String(item.statusBuka || 'Buka'),
      item.koordinat3D || null,
      String(item.warnaAksen || '#059669')
    ];

    return {
      id: row[COL.ID],
      urutanChapter: row[COL.URUTAN_CHAPTER],
      namaSpot: row[COL.NAMA_SPOT],
      kategori: row[COL.KATEGORI],
      ringkasan: row[COL.RINGKASAN],
      deskripsiLengkap: row[COL.DESKRIPSI_LENGKAP],
      hargaTambahan: row[COL.HARGA_TAMBAHAN],
      jamSpot: row[COL.JAM_SPOT],
      aksesibilitas: row[COL.AKSESIBILITAS],
      statusBuka: row[COL.STATUS_BUKA],
      koordinat3D: row[COL.KOORDINAT_3D],
      warnaAksen: row[COL.WARNA_AKSEN],
      fasilitas: Array.isArray(item.fasilitas) ? item.fasilitas.map(String) : []
    };
  });

  normalizedSpots.sort(function (a, b) {
    return a.urutanChapter - b.urutanChapter;
  });

  rawDatasetCache = {
    destinasi: payload.destinasi,
    spots: normalizedSpots
  };

  return rawDatasetCache;
}

/**
 * Mengambil profil utama destinasi.
 * @param {boolean} forceRefresh
 * @returns {Promise<Object>}
 */
export async function getDestinasiInfo(forceRefresh = false) {
  const dataset = await fetchDataset(forceRefresh);
  return dataset.destinasi;
}

/**
 * Mengambil daftar chapter 3D scrolling (maksimal 5 chapter utama berurutan).
 * @param {boolean} forceRefresh
 * @returns {Promise<Array>}
 */
export async function getStoryChapters(forceRefresh = false) {
  const cacheKey = 'chapters:story';
  if (!forceRefresh && queryCache.has(cacheKey)) {
    return queryCache.get(cacheKey);
  }

  const dataset = await fetchDataset(forceRefresh);
  const chapters = dataset.spots.slice(0, 5);
  queryCache.set(cacheKey, chapters);
  return chapters;
}

/**
 * Menjalankan pencarian, filter kategori, dan pagination (Limit & Offset)
 * dengan in-memory caching.
 * @param {{search?: string, category?: string, limit?: number, offset?: number, forceRefresh?: boolean}} params
 * @returns {Promise<{items: Array, total: number, categories: Array<string>, hasMore: boolean, fromCache: boolean}>}
 */
export async function querySpots(params = {}) {
  const search = String(params.search || '').trim().toLowerCase();
  const category = String(params.category || 'Semua').trim();
  const limit = Math.max(1, Number(params.limit || 4));
  const offset = Math.max(0, Number(params.offset || 0));
  const forceRefresh = Boolean(params.forceRefresh);

  const cacheKey = 'query|' + search + '|' + category + '|' + limit + '|' + offset;
  if (!forceRefresh && queryCache.has(cacheKey)) {
    return Object.assign({}, queryCache.get(cacheKey), { fromCache: true });
  }

  const dataset = await fetchDataset(forceRefresh);
  const categorySet = new Set(['Semua']);
  dataset.spots.forEach(function (spot) {
    categorySet.add(spot.kategori);
  });

  const filtered = dataset.spots.filter(function (spot) {
    const matchCategory = category === 'Semua' || spot.kategori === category;
    if (!matchCategory) {
      return false;
    }
    if (!search) {
      return true;
    }
    const haystack = (
      spot.namaSpot + ' ' +
      spot.kategori + ' ' +
      spot.ringkasan + ' ' +
      spot.fasilitas.join(' ')
    ).toLowerCase();
    return haystack.indexOf(search) !== -1;
  });

  const items = filtered.slice(offset, offset + limit);
  const result = {
    items: items,
    total: filtered.length,
    categories: Array.from(categorySet),
    hasMore: offset + items.length < filtered.length,
    fromCache: false
  };

  queryCache.set(cacheKey, result);
  return result;
}

/**
 * Mengambil detail spot berdasarkan ID unik.
 * @param {string} spotId
 * @returns {Promise<Object|null>}
 */
export async function getSpotById(spotId) {
  const dataset = await fetchDataset(false);
  const found = dataset.spots.find(function (spot) {
    return spot.id === spotId;
  });
  return found || null;
}

/**
 * Menghasilkan ID unik sekuensial berikutnya (SPOT-YYYYMM-XXX)
 * dengan memindai nilai maksimum pada periode berjalan.
 * @returns {Promise<string>}
 */
export async function generateNextSpotId() {
  const dataset = await fetchDataset(false);
  const now = new Date();
  const ym = String(now.getFullYear()) + String(now.getMonth() + 1).padStart(2, '0');
  const prefix = 'SPOT-' + ym + '-';

  let maxNumber = 0;
  dataset.spots.forEach(function (spot) {
    if (spot.id.indexOf(prefix) === 0) {
      const suffix = parseInt(spot.id.slice(prefix.length), 10);
      if (!Number.isNaN(suffix) && suffix > maxNumber) {
        maxNumber = suffix;
      }
    }
  });

  return prefix + String(maxNumber + 1).padStart(3, '0');
}

/**
 * Membersihkan seluruh cache memori agar data diambil ulang saat permintaan berikutnya.
 */
export function invalidateCache() {
  queryCache.clear();
  rawDatasetCache = null;
}
