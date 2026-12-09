# Administrasi Kelas (PWA)

## Pemasangan Kode Akses (SATU KALI, oleh pemilik)
1. Buka script.google.com → Proyek baru → hapus isi → tempel isi `server-pusat.gs`.
2. Ganti `ADMIN_KEY = 'GANTI-KUNCI-INI'` dengan kunci rahasia Anda (min. 8 karakter). Simpan.
3. Terapkan → Deployment baru → Aplikasi web → Jalankan sebagai: Saya, Akses: Siapa saja → Terapkan → izinkan → salin URL (berakhiran /exec).
4. Di GitHub, edit `config.js`: isi `window.AK_CENTRAL = "URL-TADI";` lalu Commit.
5. Buka aplikasi → login → Panel Pemilik → masukkan kunci → buat Kode Akses per guru.

Jika kode server diubah: Terapkan → Kelola deployment → Edit → Versi baru.
