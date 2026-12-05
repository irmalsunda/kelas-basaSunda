/************************************************************
 * KAULINAN BASA SUNDA
 * API mandiri - Google Spreadsheet
 * JSONP via doGet
 *
 * Spreadsheet ID:
 * 17GdMg1lQt4F7PkxRnSe2r75NDmlEqfaci7fHrH_un6o
 *
 * Tab:
 * DATA_MURID
 * BANK_COCOK | BANK_SUSUN | BANK_TTS
 * R_COCOK | R_SUSUN | R_TTS
 *
 * API:
 * ?action=ping
 * ?action=login&nama=...&kelas=...
 * ?action=questions&game=COCOK|SUSUN|TTS&idMurid=...
 * ?action=submit&payload=JSON
 * ?action=leaderboard&game=COCOK|SUSUN|TTS
 ************************************************************/

const CONFIG = {
  SPREADSHEET_ID: '17GdMg1lQt4F7PkxRnSe2r75NDmlEqfaci7fHrH_un6o',

  SHEETS: {
    MURID: 'DATA_MURID',
    COCOK: 'BANK_COCOK',
    SUSUN: 'BANK_SUSUN',
    TTS: 'BANK_TTS',
    R_COCOK: 'R_COCOK',
    R_SUSUN: 'R_SUSUN',
    R_TTS: 'R_TTS'
  },

  // Kelas saluyu jeung eusi kolom KELAS dina DATA_MURID.
  KELAS_VALID: ['7A', '7B', '7C', '8A', '8B', '8C', '9A', '9B', '9C'],

  JUMLAH_SOAL: { COCOK: 20, SUSUN: 20, TTS: 30 },
  WAKTU_MAKS: { COCOK: 100, SUSUN: 400, TTS: 600 },

  SKOR_BENER: 10,
  SKOR_SALAH: 0,
  TOKEN_TTL_DETIK: 21600,

  HEADER_HASIL: [
    'ID_HASIL', 'TIMESTAMP', 'ID_MURID', 'NAMA_LENGKAP', 'KELAS',
    'SKOR', 'BENER', 'SALAH', 'KOSONG', 'DURASI_DETIK', 'DETAIL_JSON'
  ]
};


/* =========================================================
   1. WEB APP / ROUTING
   ========================================================= */

function doGet(e) {
  let output;
  try {
    const p = (e && e.parameter) ? e.parameter : {};
    const action = String(p.action || '').toLowerCase();

    switch (action) {
      case 'ping':
        output = {
          success: true,
          message: 'API Kaulinan Basa Sunda aktip.',
          timestamp: new Date().toISOString()
        };
        break;
      case 'login':
        output = apiLogin_(p);
        break;
      case 'questions':
        output = apiQuestions_(p);
        break;
      case 'check':
        output = apiCheck_(p);
        break;
      case 'checkbatch':
        output = apiCheckBatch_(p);
        break;
      case 'submit':
        output = apiSubmit_(p);
        break;
      case 'leaderboard':
        output = apiLeaderboard_(p);
        break;
      default:
        output = { success: false, message: 'Aksi API teu dipikawanoh.' };
    }
  } catch (err) {
    output = {
      success: false,
      message: err && err.message ? err.message : 'Aya kasalahan dina server.'
    };
  }
  return jsonpOutput_(output, e);
}


/* =========================================================
   2. DATABASE
   ========================================================= */

function getDatabase_() {
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

function getSheet_(name) {
  const sheet = getDatabase_().getSheetByName(name);
  if (!sheet) throw new Error('Tab "' + name + '" teu kapanggih.');
  return sheet;
}

function getData_(name) {
  const values = getSheet_(name).getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map(function(h) {
    return String(h).trim().toUpperCase();
  });

  return values.slice(1).map(function(row, index) {
    const item = { _ROW: index + 2 };
    headers.forEach(function(header, i) {
      if (header) item[header] = row[i];
    });
    return item;
  }).filter(function(item) {
    return Object.keys(item).some(function(key) {
      return key !== '_ROW' && item[key] !== '' && item[key] !== null;
    });
  });
}

function ensureResultSheet_(name) {
  const ss = getDatabase_();
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);

  // Jaga susunan kolom R_TTS anu geus dipaké dina spreadsheet.
  // WAKTU | ID_MURID | NGARAN | KELAS | SKOR | DURASI.
  if (name === CONFIG.SHEETS.R_TTS) {
    const ttsHeader = ['WAKTU', 'ID_MURID', 'NGARAN', 'KELAS', 'SKOR', 'DURASI'];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, ttsHeader.length).setValues([ttsHeader]);
      sheet.setFrozenRows(1);
      return sheet;
    }
    const actual = sheet.getRange(1, 1, 1, ttsHeader.length).getValues()[0]
      .map(function(v) { return String(v || '').trim().toUpperCase(); });
    const valid = ttsHeader.every(function(h, i) { return actual[i] === h; });
    if (!valid) throw new Error('Judul kolom R_TTS henteu luyu jeung susunan anu geus aya. Teu aya kolom anu dirobah.');
    return sheet;
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CONFIG.HEADER_HASIL.length).setValues([CONFIG.HEADER_HASIL]);
    sheet.setFrozenRows(1);
  } else {
    const existing = sheet.getRange(1, 1, 1, CONFIG.HEADER_HASIL.length).getValues()[0].map(String);
    const valid = CONFIG.HEADER_HASIL.every(function(h, i) { return String(existing[i] || '').trim() === h; });
    if (!valid) throw new Error('Judul kolom dina tab ' + name + ' henteu saluyu. Ulah ngarobah susunan kolom hasil.');
  }
  return sheet;
}


/* =========================================================
   3. OUTPUT JSON / JSONP
   ========================================================= */

function jsonpOutput_(data, e) {
  const callback = e && e.parameter ? String(e.parameter.callback || '') : '';
  const json = JSON.stringify(data);

  if (callback) {
    if (!/^[a-zA-Z_$][0-9a-zA-Z_$.[\]]*$/.test(callback)) {
      return ContentService.createTextOutput(JSON.stringify({
        success: false, message: 'Callback teu valid.'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}


/* =========================================================
   4. UTILITAS
   ========================================================= */

function normalizeCase_(value) {
  // Ngan ngabédakeun hurup gedé/leutik; spasi jeung tanda baca tetep.
  return String(value === null || value === undefined ? '' : value)
    .toLocaleLowerCase();
}

function normalizeAnswer_(value) {
  return String(value === null || value === undefined ? '' : value)
    .trim().toLocaleLowerCase();
}

function normalizeCodeAnswer_(value) {
  return String(value === null || value === undefined ? '' : value)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '').toUpperCase();
}

function isActive_(value) {
  const v = normalizeCase_(value).trim();
  return v === 'ya' || v === 'aktif' || v === 'true' || v === '1';
}

function shuffle_(array) {
  const a = array.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = a[i];
    a[i] = a[j];
    a[j] = temp;
  }
  return a;
}

function makeId_(prefix) {
  return prefix + '-' + Utilities.getUuid();
}

function cleanNumber_(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function parsePayload_(params) {
  if (!params.payload) throw new Error('Data payload teu kapanggih.');
  try {
    return JSON.parse(params.payload);
  } catch (err) {
    throw new Error('Format payload henteu valid.');
  }
}

function activeBankRows_(name) {
  return getData_(name).filter(function(row) {
    return isActive_(row.AKTIF);
  });
}

function getStudentById_(id) {
  return getData_(CONFIG.SHEETS.MURID).find(function(row) {
    return String(row.ID_MURID) === String(id) && isActive_(row.AKTIF);
  }) || null;
}

function validateGame_(game) {
  const g = String(game || '').toUpperCase();
  if (['COCOK', 'SUSUN', 'TTS'].indexOf(g) === -1) {
    throw new Error('Jenis kaulinan henteu valid.');
  }
  return g;
}

function resultSheetName_(game) {
  return game === 'COCOK' ? CONFIG.SHEETS.R_COCOK :
    game === 'SUSUN' ? CONFIG.SHEETS.R_SUSUN : CONFIG.SHEETS.R_TTS;
}


/* =========================================================
   5. LOGIN MURID
   ========================================================= */

function apiLogin_(params) {
  const nama = String(params.nama || '');
  const kelas = String(params.kelas || '');

  if (!nama || !kelas) {
    return { success: false, message: 'Ngaran lengkep jeung kelas kudu dieusian.' };
  }

  const kelasValid = CONFIG.KELAS_VALID.some(function(k) {
    return normalizeCase_(k) === normalizeCase_(kelas);
  });
  if (!kelasValid) {
    return {
      success: false,
      message: 'Kelas henteu valid. Pilih kelas 7A nepi ka 9C.',
      kelasValid: CONFIG.KELAS_VALID
    };
  }

  const murid = getData_(CONFIG.SHEETS.MURID).find(function(row) {
    return normalizeCase_(row.NAMA_LENGKAP) === normalizeCase_(nama) &&
      normalizeCase_(row.KELAS) === normalizeCase_(kelas) &&
      isActive_(row.AKTIF);
  });

  if (!murid) {
    return {
      success: false,
      message: 'Data murid henteu kapanggih. Pariksa deui ngaran jeung kelas.'
    };
  }

  return {
    success: true,
    message: 'Login hasil.',
    murid: {
      id: String(murid.ID_MURID),
      nama: String(murid.NAMA_LENGKAP),
      kelas: String(murid.KELAS)
    },
    kelasValid: CONFIG.KELAS_VALID
  };
}


/* =========================================================
   6. NYIEUN PAKET SOAL ACAK + TOKEN SESI
   ========================================================= */

function apiQuestions_(params) {
  const game = validateGame_(params.game);
  const studentId = String(params.idMurid || '');
  if (!studentId) throw new Error('ID murid teu kapanggih. Login deui.');

  const murid = getStudentById_(studentId);
  if (!murid) throw new Error('Data murid henteu aktip atawa henteu kapanggih.');

  const sheetName = CONFIG.SHEETS[game];
  const jumlah = CONFIG.JUMLAH_SOAL[game];
  const rows = activeBankRows_(sheetName);

  if (rows.length < jumlah) {
    throw new Error('Jumlah soal aktip dina ' + sheetName +
      ' can nyumponan kabutuhan. Minimal ' + jumlah + ' soal.');
  }

  const selected = shuffle_(rows).slice(0, jumlah);
  const token = Utilities.getUuid();
  const answerKey = {};
  // Unggal babak TTS boga sandi sorangan, henteu dibawa ka babak salajengna.
  const codeMapsByRound = {};
  if (game === 'TTS') {
    for (let round = 0; round < 3; round++) {
      const roundRows = selected.slice(round * 10, (round + 1) * 10);
      const letters = {};
      roundRows.forEach(function(row) {
        normalizeCodeAnswer_(row.JAWABAN).split('').forEach(function(ch) { letters[ch] = true; });
      });
      const codes = shuffle_(Array.from({length: 26}, function(_, i) { return i + 1; }));
      const map = {};
      Object.keys(letters).forEach(function(ch, i) { map[ch] = codes[i]; });
      codeMapsByRound[round] = map;
    }
  }

  let publicQuestions;

  if (game === 'COCOK') {
    // Unggal babak boga opat soal jeung opat harti pasanganna.
    // Pilihan diacak DI DALAM babak, ulah diacak sakaligus pikeun 20 soal,
    // sabab frontend nembongkeun pilihan dumasar kana babak.
    const choicesPerRound = [];
    publicQuestions = [];

    for (let round = 0; round < 5; round++) {
      const roundRows = selected.slice(round * 4, (round + 1) * 4);
      const roundChoices = roundRows.map(function(row) {
        return {
          id: 'OPT-' + Utilities.getUuid(),
          harti: String(row.HARTI || '')
        };
      });

      roundRows.forEach(function(row, index) {
        const id = 'C-' + row._ROW;
        answerKey[id] = roundChoices[index].id;
        publicQuestions.push({
          id: id,
          kecap: String(row.KECAP || '')
        });
      });

      // ID pilihan jeung jawabanKey tetep saluyu, ngan urutan tampilan diacak.
      choicesPerRound.push(shuffle_(roundChoices));
    }
    var publicChoicesPerRound = choicesPerRound;
  } else {
    // ID bank kudu unik dina unggal tab SUSUN/TTS.
    const seen = {};
    selected.forEach(function(row) {
      const id = String(row.ID || row.ID_PAKET || '').trim();
      if (!id) throw new Error('Aya soal tanpa ID atawa ID_PAKET dina ' + sheetName + '.');
      if (seen[id]) throw new Error('ID soal duplikat: ' + id + ' dina ' + sheetName + '.');
      seen[id] = true;
      answerKey[id] = game === 'TTS' ? normalizeCodeAnswer_(row.JAWABAN) : String(row.JAWABAN || '');
    });

    publicQuestions = selected.map(function(row, selectedIndex) {
      const answer = String(row.JAWABAN || '');
      const q = {
        id: String(row.ID || row.ID_PAKET || ''),
        kategori: String(row.KATEGORI || ''),
        panjang: answer.length
      };
      if (game === 'SUSUN') {
        // PANANYA dina bank SUSUN eusina jawaban aslina.
        // Ulah dikirim ka browser; murid cukup ningali pituduh jeung hurup acak.
        q.pituduh = String(row.PITUDUH || '');
        q.hurupAcak = shuffle_(answer.split(''));
      } else if (game === 'TTS') {
        // Sandi angka diacak mandiri dina unggal babak (10 soal per babak).
        const normalized = normalizeCodeAnswer_(answer);
        const roundIndex = Math.floor(selectedIndex / 10);
        const roundMap = codeMapsByRound[roundIndex] || {};
        q.babak = roundIndex;
        q.pananya = String(row.PANANYA || '');
        q.pituduh = String(row.PITUDUH || '');
        q.panjang = normalized.length;
        q.kodeHurup = normalized.split('').map(function(ch) { return roundMap[ch]; });
      }
      return q;
    });
  }

  const session = {
    token: token,
    game: game,
    studentId: studentId,
    startedAt: Date.now(),
    answerKey: answerKey,
    questionIds: Object.keys(answerKey),
    checkedAnswers: {}
  };

  CacheService.getScriptCache().put(
    'GAME_SESSION_' + token,
    JSON.stringify(session),
    CONFIG.TOKEN_TTL_DETIK
  );

  const response = {
    success: true,
    game: game,
    token: token,
    jumlah: jumlah,
    soal: publicQuestions
  };

  if (game === 'COCOK') {
    response.pilihanPerBabak = publicChoicesPerRound;
    response.babak = 5;
    response.soalPerBabak = 4;
    response.waktuPerBabak = 20;
  } else if (game === 'SUSUN') {
    response.waktuPerSoal = 20;
  } else {
    response.waktuTotal = 600;
  }

  return response;
}


/* =========================================================
   7. VALIDASI / ITUNG HASIL DINA SERVER
   ========================================================= */

function calculateResult_(session, payload) {
  const game = session.game;
  const answerKey = session.answerKey;
  const ids = session.questionIds;
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  const details = [];

  if (game === 'COCOK') {
    const submitted = {};
    const pairs = Array.isArray(payload.pasangan) ? payload.pasangan : [];
    pairs.forEach(function(pair) {
      if (!pair || pair.id === undefined) return;
      const id = String(pair.id);
      // Duplikat ID henteu meunang ngitung leuwih ti sakali.
      if (Object.prototype.hasOwnProperty.call(submitted, id)) return;
      submitted[id] = pair.pilihanId;
    });

    ids.forEach(function(id) {
      const answer = normalizeAnswer_(submitted[id]);
      const expected = normalizeAnswer_(answerKey[id]);
      const isCorrect = answer !== '' && answer === expected;

      if (isCorrect) correct++;
      else if (answer === '') blank++;
      else wrong++;

      details.push({ id: id, bener: isCorrect });
    });
  } else {
    const submitted = payload.jawaban && typeof payload.jawaban === 'object'
      ? payload.jawaban : {};

    ids.forEach(function(id) {
      const answer = game === 'TTS' ? normalizeCodeAnswer_(submitted[id]) : normalizeAnswer_(submitted[id]);
      const expected = game === 'TTS' ? normalizeCodeAnswer_(answerKey[id]) : normalizeAnswer_(answerKey[id]);
      const isCorrect = answer !== '' && answer === expected;

      if (isCorrect) correct++;
      else if (answer === '') blank++;
      else wrong++;

      details.push({ id: id, bener: isCorrect });
    });
  }

  const score = Math.min(ids.length * CONFIG.SKOR_BENER, correct * CONFIG.SKOR_BENER);
  return {
    score: score,
    correct: correct,
    wrong: wrong,
    blank: blank,
    details: details
  };
}


/* =========================================================
   8. PARIKSA JAWABAN SAHIJIAN - KONCI TETEP DI SERVER
   ========================================================= */

function apiCheck_(params) {
  const payload = parsePayload_(params);
  const game = validateGame_(payload.game);
  const token = String(payload.token || '');
  const studentId = String(payload.idMurid || '');
  const questionId = String(payload.id || '');
  if (!token || !studentId || !questionId) throw new Error('Data pariksa jawaban teu lengkep.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'GAME_SESSION_' + token;
    const raw = cache.get(cacheKey);
    if (!raw) throw new Error('Sesi kaulinan geus kadaluwarsa. Mimitian deui.');
    const session = JSON.parse(raw);
    if (session.game !== game || session.studentId !== studentId) {
      throw new Error('Token kaulinan henteu cocog jeung akun murid.');
    }
    if (session.questionIds.indexOf(questionId) === -1) throw new Error('ID soal henteu kaasup kana sesi ieu.');
    session.checkedAnswers = session.checkedAnswers || {};

    let submitted;
    if (game === 'COCOK') submitted = payload.pilihanId;
    else submitted = payload.jawaban;
    const normalizeForGame = game === 'TTS' ? normalizeCodeAnswer_ : normalizeAnswer_;
    const normalizedSubmitted = normalizeForGame(submitted);
    const normalizedExpected = normalizeForGame(session.answerKey[questionId]);
    const bener = normalizedSubmitted !== '' && normalizedSubmitted === normalizedExpected;

    // Dina Tebak Kode Kecap, murid meunang ngabenerkeun jawaban anu salah
    // sarta mariksa deui. Jawaban ahir tetep diitung tina payload submit.
    if (game !== 'TTS') {
      if (Object.prototype.hasOwnProperty.call(session.checkedAnswers, questionId)) {
        return { success: true, bener: session.checkedAnswers[questionId], geusDipariksa: true };
      }
      session.checkedAnswers[questionId] = bener;
      cache.put(cacheKey, JSON.stringify(session), CONFIG.TOKEN_TTL_DETIK);
    }
    return { success: true, bener: bener, geusDipariksa: false };
  } finally {
    lock.releaseLock();
  }
}


/* =========================================================
   8B. PARIKSA 10 SOAL TTS SAKALIGUS
   ========================================================= */

function apiCheckBatch_(params) {
  const payload = parsePayload_(params);
  const game = validateGame_(payload.game);
  if (game !== 'TTS') throw new Error('Pariksa sakaligus ngan dipaké pikeun TTS.');

  const token = String(payload.token || '');
  const studentId = String(payload.idMurid || '');
  const answers = Array.isArray(payload.answers) ? payload.answers : [];
  if (!token || !studentId || answers.length !== 10) {
    throw new Error('Data pariksa TTS kudu ngandung 10 jawaban dina hiji babak.');
  }

  const ids = answers.map(function(item) {
    return String(item && item.id || '');
  });
  if (ids.some(function(id) { return !id; })) {
    throw new Error('Aya ID soal TTS anu kosong.');
  }
  if (new Set(ids).size !== 10) {
    throw new Error('Aya ID soal TTS anu dobel dina pamundut.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'GAME_SESSION_' + token;
    const raw = cache.get(cacheKey);
    if (!raw) throw new Error('Sesi kaulinan geus kadaluwarsa. Mimitian deui.');

    const session = JSON.parse(raw);
    if (session.game !== 'TTS' || session.studentId !== studentId) {
      throw new Error('Token kaulinan henteu cocog jeung akun murid.');
    }
    if (ids.some(function(id) { return session.questionIds.indexOf(id) === -1; })) {
      throw new Error('Aya ID soal anu henteu kaasup kana sesi ieu.');
    }

    const results = answers.map(function(item) {
      const id = String(item.id);
      const submitted = normalizeCodeAnswer_(item.jawaban);
      const expected = normalizeCodeAnswer_(session.answerKey[id]);
      return { id: id, bener: submitted !== '' && submitted === expected };
    });

    // Hiji babak dipariksa dina hiji transaksi cache, lain 10 pamundut misah.
    session.checkedAnswers = session.checkedAnswers || {};
    results.forEach(function(result) {
      session.checkedAnswers[result.id] = result.bener;
    });
    cache.put(cacheKey, JSON.stringify(session), CONFIG.TOKEN_TTL_DETIK);

    return { success: true, results: results };
  } finally {
    lock.releaseLock();
  }
}


/* =========================================================
   9. SIMPEN HASIL - TOKEN SEKALI PAKAI
   ========================================================= */

function apiSubmit_(params) {
  const payload = parsePayload_(params);
  const game = validateGame_(payload.game);
  const token = String(payload.token || '');
  const studentId = String(payload.idMurid || '');

  if (!token) throw new Error('Token sesi kaulinan teu kapanggih. Mimitian deui.');
  if (!studentId) throw new Error('ID murid henteu kapanggih. Login deui.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'GAME_SESSION_' + token;
    const rawSession = cache.get(cacheKey);
    if (!rawSession) {
      throw new Error('Sesi kaulinan geus kadaluwarsa atawa geus dikirim. Mimitian deui.');
    }

    const session = JSON.parse(rawSession);
    if (session.game !== game || session.studentId !== studentId) {
      throw new Error('Token kaulinan henteu cocog jeung akun murid.');
    }

    const murid = getStudentById_(studentId);
    if (!murid) throw new Error('Data murid henteu aktip atawa henteu kapanggih.');

    const result = calculateResult_(session, payload);

    // Durasi dicokot tina jam server, lain tina angka kiriman browser.
    const duration = Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000));
    const sheet = ensureResultSheet_(resultSheetName_(game));

    if (game === 'TTS') {
      sheet.appendRow([new Date(), studentId, String(murid.NAMA_LENGKAP), String(murid.KELAS), result.score, duration]);
    } else {
      sheet.appendRow([
        makeId_('HASIL'), new Date(), studentId, String(murid.NAMA_LENGKAP),
        String(murid.KELAS), result.score, result.correct, result.wrong,
        result.blank, duration, JSON.stringify(result.details)
      ]);
    }

    // Hiji token ngan bisa dipaké pikeun hiji kali submit.
    cache.remove(cacheKey);

    const leaderboard = getLeaderboard_(game);
    const rank = leaderboard.findIndex(function(item) {
      return item.idMurid === studentId;
    });

    return {
      success: true,
      message: 'Hasil kaulinan hasil disimpen.',
      hasil: {
        skor: result.score,
        bener: result.correct,
        salah: result.wrong,
        kosong: result.blank,
        durasi: duration,
        peringkat: rank >= 0 ? rank + 1 : null
      }
    };
  } finally {
    lock.releaseLock();
  }
}


/* =========================================================
   9. LEADERBOARD - SKOR PANGSAÉNA PER MURID
   ========================================================= */

function getLeaderboard_(game) {
  const rows = getData_(resultSheetName_(game));
  const best = {};

  rows.forEach(function(row) {
    const id = String(row.ID_MURID || '');
    if (!id) return;

    const score = Number(row.SKOR) || 0;
    const duration = Number(row.DURASI_DETIK || row.DURASI) || 0;
    const current = best[id];

    if (!current || score > current.skor ||
      (score === current.skor && duration < current.durasi)) {
      best[id] = {
        idMurid: id,
        nama: String(row.NAMA_LENGKAP || row.NGARAN || ''),
        kelas: String(row.KELAS || ''),
        skor: score,
        durasi: duration,
        bener: Number(row.BENER) || 0,
        salah: Number(row.SALAH) || 0,
        kosong: Number(row.KOSONG) || 0
      };
    }
  });

  return Object.keys(best).map(function(id) {
    return best[id];
  }).sort(function(a, b) {
    if (b.skor !== a.skor) return b.skor - a.skor;
    return a.durasi - b.durasi;
  }).map(function(item, index) {
    item.peringkat = index + 1;
    return item;
  });
}

function apiLeaderboard_(params) {
  const game = validateGame_(params.game);
  return {
    success: true,
    game: game,
    leaderboard: getLeaderboard_(game)
  };
}


/* =========================================================
   10. FUNGSI UJI DATABASE / STRUKTUR
   ========================================================= */

function testDatabase() {
  const ss = getDatabase_();
  const required = [
    CONFIG.SHEETS.MURID,
    CONFIG.SHEETS.COCOK,
    CONFIG.SHEETS.SUSUN,
    CONFIG.SHEETS.TTS
  ];

  const report = required.map(function(name) {
    const sheet = ss.getSheetByName(name);
    return {
      tab: name,
      kapanggih: !!sheet,
      jumlahBaris: sheet ? sheet.getLastRow() : 0
    };
  });

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

function testCreateResultSheets() {
  ensureResultSheet_(CONFIG.SHEETS.R_COCOK);
  ensureResultSheet_(CONFIG.SHEETS.R_SUSUN);
  ensureResultSheet_(CONFIG.SHEETS.R_TTS);
  Logger.log('Tilu tab hasil geus dipariksa/dijieun.');
}

function testHeaderBank() {
  const expected = {
    DATA_MURID: [
      ['ID_MURID', 'NAMA_LENGKAP', 'KELAS', 'AKTIF']
    ],
    BANK_COCOK: [
      ['ID_PAKET', 'KATEGORI', 'KECAP', 'HARTI', 'AKTIF']
    ],
    BANK_SUSUN: [
      ['ID_PAKET', 'KATEGORI', 'PANANYA', 'JAWABAN', 'PITUDUH', 'AKTIF'],
      ['ID', 'KATEGORI', 'PANANYA', 'JAWABAN', 'PITUDUH', 'AKTIF']
    ],
    BANK_TTS: [
      ['ID_PAKET', 'KATEGORI', 'PANANYA', 'JAWABAN', 'AKTIF'],
      ['ID_PAKET', 'KATEGORI', 'PANANYA', 'JAWABAN', 'PITUDUH', 'AKTIF'],
      ['ID', 'KATEGORI', 'PANANYA', 'JAWABAN', 'PITUDUH', 'AKTIF']
    ]
  };

  const report = Object.keys(expected).map(function(name) {
    const width = Math.max.apply(null, expected[name].map(function(h) {
      return h.length;
    }));
    const values = getSheet_(name).getRange(1, 1, 1, width)
      .getValues()[0].map(function(v) {
        return String(v).trim().toUpperCase();
      });
    const valid = expected[name].some(function(candidate) {
      return candidate.every(function(h, i) {
        return values[i] === h;
      });
    });
    return {
      tab: name,
      luyu: valid,
      headerKuduSalahSahiji: expected[name],
      headerAya: values
    };
  });

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}
