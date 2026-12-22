# Puncak Panorama — Website Wisata Alam 3D Scrolling

Website promosi dan panduan wisata alam pegunungan dengan diorama 3D prosedural (Three.js) yang bergerak mengikuti scroll pengunjung.

## Fitur Utama
- **Diorama 3D Prosedural (Three.js):** Kontur pegunungan, telaga, hutan pinus, awan, landmark, serta pin hotspot interaktif.
- **Scroll Storytelling (5 Chapter):** Kamera 3D dan sudut diorama berpindah halus mengikuti posisi scroll.
- **Mode Ringan 3D:** Menghemat GPU & baterai pada perangkat seluler.
- **Direktori Spot:** Pencarian kata kunci, filter kategori, dan pagination dengan cache memori klien (`dataService.js`).
- **Integrasi Langsung:** Rute Google Maps dan kontak WhatsApp admin dari file data terpisah (`data/wisataData.json`).

## Menjalankan Secara Lokal
```bash
npx serve .
```
