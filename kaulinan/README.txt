KAULINAN BASA SUNDA — TEBAK KODE KECAK
Revisi 4

STRUKTUR
- index.html
- css/style.css
- js/app.js
- js/config.js
- Code.gs (salin ka Google Apps Script)

ATURAN BANK_TTS
1. Tambahkeun soal anyar dina tab BANK_TTS.
2. Eusian kolom ID_PAKET, KATEGORI, PANANYA, JAWABAN, jeung AKTIF.
3. Soal anu AKTIF-na YA bakal diasupkeun kana kumpulan soal.
4. Unggal ngamimitian sési, sistem milih sacara acak 30 soal unik tina sakabéh soal aktif.
5. Tilu babak tetep: Babak 1 = 10 soal, Babak 2 = 10 soal, Babak 3 = 10 soal.
6. Soal aktif bisa leuwih ti 30; soal tambahan otomatis boga kasempetan kapilih dina sési salajengna.
7. Lamun jumlah soal aktif kurang ti 30, kaulinan mintonkeun béwara yén bank can nyumponan kabutuhan.

SANDI ANGKA
- Unggal babak boga peta angka-hurup anu diacak mandiri.
- Angka anu sarua dina hiji babak salawasna ngawakilan hurup anu sarua.
- Peta sandi di-reset nalika asup ka babak salajengna.
- Jawaban diverifikasi ku server dumasar kana jawaban asli dina BANK_TTS.

HASIL
- Jawaban salah jeung kosong ditandaan beureum nalika babak dipariksa.
- Murid bisa neruskeun sanajan aya jawaban salah atawa kosong.
- Babak anu geus dipariksa dikonci; teu bisa dibuka deui.
- Skor maksimal 300 (10 poin pikeun unggal jawaban bener).
- Susunan kolom R_TTS tetep: WAKTU | ID_MURID | NGARAN | KELAS | SKOR | DURASI.

CATETAN DEPLOY
Lamun Code.gs dirobah, salin sakabéh eusina ka Apps Script tuluy Deploy > Manage deployments > Edit > New version > Deploy.
URL API dina js/config.js geus dieusian nurutkeun konfigurasi proyék saméméhna.
