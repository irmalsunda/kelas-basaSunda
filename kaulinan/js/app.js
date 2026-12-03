(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const views = ["homeView", "setupView", "gameView", "resultView", "leaderboardView"];
  // Tilu kaulinan: dua kaulinan anu geus jalan tetep dipiara, TTS ditambahkeun.
  const names = { match: "Nyocogkeun Kecap", scramble: "Susun Kecap", crossword: "Tebak Kode Kecap" };
  const apiGames = { match: "COCOK", scramble: "SUSUN", crossword: "TTS" };
  const rankGames = { match: "COCOK", scramble: "SUSUN", crossword: "TTS" };

  let game = "";
  let player = "";
  let studentId = "";
  let klass = "";
  let category = "Campuran";
  let difficulty = "Gampang";
  let score = 0;
  let index = 0;
  let started = 0;
  let tick = null;
  let current = [];
  let sessionToken = "";
  let currentResult = null;
  let rankFilter = "all";
  let previousView = "homeView";
  let matchPairs = [];
  let usedChoiceIds = new Set();
  let selectedWordId = "";
  let scrambleAnswer = [];
  let ttsSubmitted = false;
  let crosswordLayout = [];
  let codeRound = 0;
  let codeLetterMap = {};
  let codeAnswers = {};
  let codeRoundReviewed = false;

  function show(id) {
    views.forEach(v => {
      const el = $(v);
      if (el) el.classList.toggle("active", v === id);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function apiCall(params) {
    const base = window.GAME_CONFIG && window.GAME_CONFIG.API_URL;
    if (!base) {
      return Promise.reject(new Error("URL API can dieusian dina config.js."));
    }

    return new Promise((resolve, reject) => {
      const callbackName = "__kaulinanCallback_" +
        Date.now().toString(36) + "_" + Math.random().toString(36).slice(2);
      const script = document.createElement("script");
      let settled = false;

      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
        clearTimeout(timeout);
      };

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Sambungan ka server ngaleuwihan waktos. Coba deui."));
      }, 25000);

      window[callbackName] = data => {
        if (settled) return;
        settled = true;
        cleanup();
        if (!data || data.success !== true) {
          reject(new Error(data && data.message ? data.message : "Pamundut ka server gagal."));
          return;
        }
        resolve(data);
      };

      const query = new URLSearchParams({ ...params, callback: callbackName });
      script.src = base + (base.includes("?") ? "&" : "?") + query.toString();
      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Teu bisa nyambung ka server kaulinan."));
      };
      document.head.appendChild(script);
    });
  }

  async function checkAnswer(questionId, answer) {
    const payload = {
      game: apiGames[game], token: sessionToken, idMurid: studentId,
      id: questionId
    };
    if (game === "match") payload.pilihanId = answer;
    else payload.jawaban = answer;
    return apiCall({ action: "check", payload: JSON.stringify(payload) });
  }

  function setError(message) {
    const el = $("gameError") || $("feedback");
    if (el) el.textContent = message;
  }

  function setBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      button.dataset.oldText = button.textContent;
      button.disabled = true;
      button.textContent = busyText || "Ngolah...";
    } else {
      button.disabled = false;
      if (button.dataset.oldText) button.textContent = button.dataset.oldText;
      delete button.dataset.oldText;
    }
  }

  async function begin() {
    const button = $("startGame");
    player = $("playerName").value.trim();
    if (!player) {
      $("setupError").textContent = "Punten, ngaran lengkep kudu dieusian heula.";
      $("playerName").focus();
      return;
    }

    klass = $("classSelect").value.trim();
    category = "Campuran";
    difficulty = "Gampang";

    if (!klass) {
      $("setupError").textContent = "Pilih kelas heula.";
      return;
    }

    $("setupError").textContent = "";
    setBusy(button, true, "Mariksa akun...");

    try {
      const login = await apiCall({ action: "login", nama: player, kelas: klass });
      studentId = login.murid.id;
      player = login.murid.nama;
      klass = login.murid.kelas;

      const questionData = await apiCall({
        action: "questions",
        game: apiGames[game],
        idMurid: studentId
      });

      sessionToken = questionData.token;
      current = questionData.soal || [];
      crosswordLayout = questionData.layout || [];
      codeRound = 0;
      codeLetterMap = {};
      codeAnswers = {};
      codeRoundReviewed = false;
      if (!current.length) throw new Error("Server henteu ngirimkeun soal.");

      score = 0;
      index = 0;
      started = Date.now();
      matchPairs = [];
      window.__kaulinanAnswers = {};
      usedChoiceIds = new Set();
      selectedWordId = "";
      currentResult = null;
      ttsSubmitted = false;

      $("gameLevel").textContent = klass;
      $("score").textContent = "Skor: 0";
      $("timer").textContent = "00:00";
      $("progressBar").style.width = "0%";
      show("gameView");
      startTimer();
      renderQuestion(questionData);
    } catch (err) {
      $("setupError").textContent = err.message || "Login atawa nyokot soal gagal.";
    } finally {
      setBusy(button, false);
    }
  }

  function startTimer() {
    clearInterval(tick);
    tick = setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      $("timer").textContent =
        String(Math.floor(seconds / 60)).padStart(2, "0") + ":" +
        String(seconds % 60).padStart(2, "0");
    }, 1000);
  }

  function updateProgress() {
    const total = current.length || 1;
    const done = game === "match" ? matchPairs.length : game === "crossword" ? (ttsSubmitted ? current.length : codeRound * 10) : index;
    $("progressBar").style.width = Math.min(100, done / total * 100) + "%";
    $("score").textContent = "Skor: " + score;
  }

  function renderQuestion(questionData) {
    const host = $("gameContent");
    if (!host) return;
    host.innerHTML = "";
    if (game === "match") renderMatch(host, questionData);
    else if (game === "scramble") renderScramble(host);
    else if (game === "crossword") renderCrossword(host);
  }

  function renderMatch(host, questionData) {
    const roundSize = 4;
    const roundCount = 5;
    const roundIndex = Math.floor(matchPairs.length / roundSize);
    const roundQuestions = current.slice(roundIndex * roundSize, (roundIndex + 1) * roundSize);

    // Kasaluyuan jeung dua vérsi API:
    // vérsi anyar ngirim pilihanPerBabak, vérsi saméméhna ngirim pilihan (20 pilihan).
    // Lamun narima vérsi heubeul, pilihan otomatis dibagi jadi 5 babak, masing-masing 4.
    let choicesByRound = Array.isArray(questionData.pilihanPerBabak)
      ? questionData.pilihanPerBabak
      : null;
    if (!choicesByRound && Array.isArray(questionData.pilihan)) {
      choicesByRound = [];
      for (let i = 0; i < questionData.pilihan.length; i += roundSize) {
        choicesByRound.push(questionData.pilihan.slice(i, i + roundSize));
      }
    }
    const choices = (choicesByRound || [])[roundIndex] || [];

    if (!roundQuestions.length || roundIndex >= roundCount) {
      finish();
      return;
    }
    const validChoices = choices.length === roundQuestions.length &&
      choices.every(choice => choice && choice.id && String(choice.harti || '').trim());
    const validQuestions = roundQuestions.length === roundSize &&
      roundQuestions.every(item => item && item.id && String(item.kecap || '').trim());
    if (!validChoices || !validQuestions) {
      const gotChoices = choices.length;
      const gotQuestions = roundQuestions.length;
      host.innerHTML = `
        <div class="error">
          Data soal babak ${roundIndex + 1} can lengkep (kecap: ${gotQuestions}/4, harti: ${gotChoices}/4).
          Mangga pastikeun Code.gs panganyarna geus di-Deploy, tuluy muatkeun deui kaulinan.
        </div>`;
      return;
    }

    selectedWordId = "";
    const roundPairs = [];
    let roundChecked = false;
    host.innerHTML = `
      <div class="question-count">BABAK ${roundIndex + 1} / ${roundCount}</div>
      <h2 class="question-title">Nyocogkeun kecap jeung hartina!</h2>
      <p class="match-instruction">Pasangkeun opat kecap di kénca jeung hartina di katuhu. Lamun opat pasangan geus réngsé, pencét Pariksa jawaban.</p>
      <div class="match-columns">
        <div class="match-column" id="leftCol"></div>
        <div class="match-column" id="rightCol"></div>
      </div>
      <div class="feedback" id="feedback">Pasangan anu geus dipasangkeun: 0 / ${roundSize}</div>
      <button class="btn btn-primary next-btn" id="checkRound" disabled>Pariksa jawaban</button>
      <button class="btn btn-primary next-btn" id="nextQuestion" disabled style="display:none">${roundIndex + 1 === roundCount ? "Tingali hasil →" : "Babak saterusna →"}</button>
    `;

    roundQuestions.forEach(item => {
      const b = document.createElement("button");
      b.className = "match-item";
      b.textContent = item.kecap;
      b.dataset.wordId = item.id;
      b.addEventListener("click", () => {
        if (roundChecked || roundPairs.some(p => p.id === item.id)) return;
        $("leftCol").querySelectorAll("button").forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");
        selectedWordId = item.id;
      });
      $("leftCol").appendChild(b);
    });

    choices.forEach(choice => {
      const b = document.createElement("button");
      b.className = "match-item";
      b.textContent = choice.harti;
      b.dataset.choiceId = choice.id;
      b.addEventListener("click", () => {
        if (roundChecked || !selectedWordId || roundPairs.some(p => p.pilihanId === choice.id)) return;
        roundPairs.push({ id: selectedWordId, pilihanId: choice.id });
        const wordButton = $("leftCol").querySelector(`[data-word-id="${CSS.escape(selectedWordId)}"]`);
        if (wordButton) {
          wordButton.classList.remove("selected");
          wordButton.classList.add("paired");
          wordButton.disabled = true;
        }
        b.classList.add("paired");
        b.disabled = true;
        selectedWordId = "";
        $("feedback").textContent = `Pasangan anu geus dipasangkeun: ${roundPairs.length} / ${roundSize}`;
        $("checkRound").disabled = roundPairs.length !== roundSize;
      });
      $("rightCol").appendChild(b);
    });

    $("checkRound").onclick = async () => {
      const checkButton = $("checkRound");
      setBusy(checkButton, true, "Mariksa opat pasangan...");
      try {
        // Jawaban kakara dikirim ka server sanggeus opat pasangan lengkep.
        const results = await Promise.all(roundPairs.map(pair => checkAnswer(pair.id, pair.pilihanId)));
        roundPairs.forEach((pair, i) => {
          const cls = results[i].bener ? "correct" : "incorrect";
          const left = $("leftCol").querySelector(`[data-word-id="${CSS.escape(pair.id)}"]`);
          const right = $("rightCol").querySelector(`[data-choice-id="${CSS.escape(pair.pilihanId)}"]`);
          if (left) { left.classList.remove("paired"); left.classList.add(cls); left.disabled = true; }
          if (right) { right.classList.remove("paired"); right.classList.add(cls); right.disabled = true; }
          matchPairs.push(pair);
        });
        roundChecked = true;
        $("leftCol").querySelectorAll("button").forEach(b => b.disabled = true);
        $("rightCol").querySelectorAll("button").forEach(b => b.disabled = true);
        const correctCount = results.filter(r => r.bener).length;
        $("feedback").textContent = `Babak ${roundIndex + 1} réngsé: ${correctCount} bener tina ${roundSize} pasangan.`;
        checkButton.style.display = "none";
        const nextButton = $("nextQuestion");
        nextButton.style.display = "block";
        nextButton.disabled = false;
        updateProgress();
      } catch (err) {
        setBusy(checkButton, false);
        setError(err.message || "Jawaban teu bisa dipariksa. Coba deui.");
      }
    };

    $("nextQuestion").onclick = () => {
      if (!roundChecked) return;
      if (roundIndex + 1 >= roundCount) finish();
      else renderMatch(host, questionData);
    };
    updateProgress();
  }

  function renderScramble(host) {
    const item = current[index];
    if (!item) { finish(); return; }

    scrambleAnswer = [];
    const letters = (item.hurupAcak || []).map((c, i) => ({ c, i }));
    host.innerHTML = `
      <div class="question-count">SOAL ${index + 1} / ${current.length}</div>
      <div class="question-category">${item.kategori || ""}</div>
      <h2 class="question-title">${escapeHtml(item.pituduh || "Susun hurup-hurup ieu jadi kecap anu merenah.")}</h2>
      <div class="word-answer" id="wordAnswer"></div>
      <div class="scramble-letters" id="letters"></div>
      <div class="feedback" id="feedback">Susun sakabéh hurup pikeun ngajawab.</div>
      <button class="btn btn-primary next-btn" id="checkWord">${index + 1 === current.length ? "Kirim jawaban →" : "Teruskeun →"}</button>
    `;

    const area = $("letters");
    const out = $("wordAnswer");

    letters.forEach(obj => {
      const b = document.createElement("button");
      b.className = "letter-tile";
      b.textContent = obj.c === " " ? "␣" : obj.c;
      b.title = obj.c === " " ? "Spasi" : obj.c;
      b.addEventListener("click", () => {
        if (b.classList.contains("used")) return;
        scrambleAnswer.push({ obj, button: b });
        b.classList.add("used");
        paint();
      });
      area.appendChild(b);
    });

    function paint() {
      out.innerHTML = "";
      scrambleAnswer.forEach((x, i) => {
        const b = document.createElement("button");
        b.textContent = x.obj.c === " " ? "␣" : x.obj.c;
        b.title = "Pencét pikeun miceun hurup";
        b.addEventListener("click", () => {
          scrambleAnswer.splice(i, 1);
          x.button.classList.remove("used");
          paint();
        });
        out.appendChild(b);
      });
    }

    $("checkWord").onclick = async () => {
      const button = $("checkWord");
      const answer = scrambleAnswer.map(x => x.obj.c).join("");
      if (button.dataset.checked === "yes") {
        saveCurrentAnswer(item.id, answer);
        index++;
        updateProgress();
        if (index >= current.length) finish(); else renderScramble(host);
        return;
      }
      if (!answer.trim()) { $("feedback").textContent = "Susun heula sakabéh hurup."; return; }
      setBusy(button, true, "Mariksa...");
      try {
        const checked = await checkAnswer(item.id, answer);
        saveCurrentAnswer(item.id, answer);
        $("feedback").textContent = checked.bener ? "Bener! Jawaban bener." : "Can bener. Jawaban salah.";
        $("wordAnswer").classList.add(checked.bener ? "correct" : "incorrect");
        button.dataset.checked = "yes";
        button.textContent = index + 1 === current.length ? "Tingali hasil →" : "Soal saterusna →";
        button.disabled = false;
        scrambleAnswer.forEach(x => { x.button.disabled = true; });
        out.querySelectorAll("button").forEach(x => { x.disabled = true; });
      } catch (err) { setError(err.message); button.disabled = false; }
    };
  }

  function saveCurrentAnswer(id, answer) {
    if (!window.__kaulinanAnswers) window.__kaulinanAnswers = {};
    window.__kaulinanAnswers[id] = answer;
  }


  function renderCrossword(host) {
    const rounds = 3;
    const perRound = 10;
    if (current.length !== 30 || current.some(q => !Array.isArray(q.kodeHurup) || q.kodeHurup.length !== Number(q.panjang))) {
      host.innerHTML = '<div class="error">Data kaulinan kudu 30 soal aktif tina BANK_TTS. Pariksa deui kolom PANANYA, JAWABAN, jeung AKTIF.</div>';
      return;
    }

    const from = codeRound * perRound;
    const items = current.slice(from, from + perRound);
    const allCodes = [...new Set(items.flatMap(q => q.kodeHurup.map(String)))];
    host.innerHTML = `
      <div class="question-count">BABAK ${codeRound + 1} / ${rounds} · SOAL ${from + 1}–${from + items.length}</div>
      <h2 class="question-title">Bongkar kode angka jadi hurup!</h2>
      <p class="codegame-instruction">Angka anu sarua nandakeun hurup anu sarua. Eusian hiji kotak, kotak séjén anu boga kode sarua bakal nuturkeun otomatis.</p>
      <div class="codegame-legend"><span><b>${allCodes.length}</b> kode angka dina babak ieu</span><span><b>${Object.keys(codeLetterMap).length}</b> kode geus kabuka</span></div>
      <div class="codegame-list" id="codeQuestionList"></div>
      <div class="feedback" id="feedback">Eusian sakabéh kotak dina babak ieu.</div>
      <button class="btn btn-primary next-btn" id="checkCodeRound">${codeRoundReviewed ? (codeRound === rounds - 1 ? 'Kirim hasil kaulinan →' : 'Teruskeun ka babak saterusna →') : 'Soal saterusna →'}</button>`;

    const list = $('codeQuestionList');
    items.forEach((q, qi) => {
      const card = document.createElement('article');
      card.className = 'code-question';
      card.dataset.question = String(q.id);
      const prompt = document.createElement('div');
      prompt.className = 'code-prompt';
      prompt.innerHTML = `<span>SOAL ${from + qi + 1}</span><strong></strong>`;
      prompt.querySelector('strong').textContent = q.pananya || q.pituduh || 'Pananya teu dieusian.';
      const answer = document.createElement('div');
      answer.className = 'code-answer';
      q.kodeHurup.forEach((code, ci) => {
        const cell = document.createElement('label');
        cell.className = 'code-cell';
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 1;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.inputMode = 'text';
        input.dataset.code = String(code);
        input.dataset.question = String(q.id);
        input.dataset.position = String(ci);
        input.setAttribute('aria-label', `Soal ${from + qi + 1}, kode ${code}`);
        input.value = codeLetterMap[String(code)] || '';
        input.disabled = codeRoundReviewed;
        input.addEventListener('input', () => {
          const value = normalizeCodeLetter(input.value);
          input.value = value;
          const key = String(code);
          if (value) codeLetterMap[key] = value;
          else delete codeLetterMap[key];
          syncCodeInputs();
          updateCodeAnswers();
          const next = [...list.querySelectorAll('input')].find(el => !el.value);
          if (value && next) next.focus();
        });
        const number = document.createElement('small');
        number.textContent = code;
        cell.append(input, number);
        answer.appendChild(cell);
      });
      card.append(prompt, answer);
      list.appendChild(card);
    });

    function syncCodeInputs() {
      list.querySelectorAll('input[data-code]').forEach(input => {
        input.value = codeLetterMap[input.dataset.code] || '';
      });
      const count = Object.keys(codeLetterMap).length;
      host.querySelector('.codegame-legend').innerHTML = `<span><b>${allCodes.length}</b> kode angka dina babak ieu</span><span><b>${count}</b> kode geus kabuka</span>`;
    }

    function updateCodeAnswers() {
      items.forEach(q => {
        codeAnswers[q.id] = q.kodeHurup.map(code => codeLetterMap[String(code)] || '').join('');
      });
    }

    updateCodeAnswers();
    $('checkCodeRound').onclick = async () => {
      const button = $('checkCodeRound');

      // Kadua kalina mencet tombol: pindah ka babak anyar atawa kirim hasil.
      // Babak anu geus dipariksa dikonci, jadi murid teu bisa balik/ngarobah deui.
      if (codeRoundReviewed) {
        if (codeRound < rounds - 1) {
          codeRound++;
          codeRoundReviewed = false;
          codeLetterMap = {};
          updateProgress();
          renderCrossword(host);
          return;
        }
        window.__kaulinanAnswers = { ...codeAnswers };
        ttsSubmitted = true;
        updateProgress();
        await finish();
        return;
      }

      updateCodeAnswers();
      setBusy(button, true, 'Mariksa jawaban...');
      $('feedback').textContent = 'Jawaban keur dipariksa...';
      try {
        // Sadaya jawaban dipariksa sakali. Jawaban salah ngan ditandaan beureum;
        // murid tetep bisa neruskeun, tapi teu bisa balik ka babak saméméhna.
        // Hiji pamundut pikeun 10 soal sakaligus, sangkan henteu tabrakan
        // jeung LockService dina Apps Script.
        const batchPayload = {
          game: 'TTS',
          token: sessionToken,
          idMurid: studentId,
          answers: items.map(q => ({
            id: q.id,
            jawaban: codeAnswers[q.id] || ''
          }))
        };
        const batchResult = await apiCall({
          action: 'checkbatch',
          payload: JSON.stringify(batchPayload)
        });
        const checkedById = Object.fromEntries(
          (batchResult.results || []).map(item => [String(item.id), item])
        );
        const checks = items.map(q => checkedById[String(q.id)] || { bener: false });
        let correctCount = 0;
        let wrongCount = 0;
        let blankCount = 0;
        list.querySelectorAll('.code-question').forEach((card, i) => {
          const answer = String(codeAnswers[items[i].id] || '').trim();
          const isCorrect = !!checks[i].bener;
          if (isCorrect) correctCount++;
          else if (!answer) blankCount++;
          else wrongCount++;
          card.classList.toggle('code-question-wrong', !isCorrect);
          card.classList.toggle('code-question-correct', isCorrect);
          card.querySelectorAll('input').forEach(input => { input.disabled = true; });
        });
        codeRoundReviewed = true;
        const totalCorrect = correctCount;
        $('feedback').textContent = `Babak ${codeRound + 1}: ${totalCorrect}/10 bener, ${wrongCount} salah, ${blankCount} kosong. Jawaban salah ditandaan beureum.`;
        button.textContent = codeRound === rounds - 1
          ? 'Kirim hasil kaulinan →'
          : 'Teruskeun ka babak saterusna →';
        button.disabled = false;
        updateProgress();
      } catch (err) {
        $('feedback').textContent = err.message || 'Jawaban teu bisa dipariksa. Coba deui.';
        setBusy(button, false);
      }
    };
    const firstEmpty = [...list.querySelectorAll('input')].find(input => !input.value && !input.disabled) || list.querySelector('input:not(:disabled)');
    if (firstEmpty) firstEmpty.focus();
  }

  function normalizeCodeLetter(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '').slice(-1);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  async function finish() {
    if (currentResult || !sessionToken) return;
    clearInterval(tick);

    const button = $("checkCodeRound") || $("checkCross") || $("checkWord") || $("nextQuestion");
    if (button) setBusy(button, true, "Ngirim jawaban...");
    setError("");

    let answers;
    if (game === "match") {
      answers = { pasangan: matchPairs };
    } else {
      answers = { jawaban: window.__kaulinanAnswers || {} };
    }

    const payload = {
      action: "submit",
      game: apiGames[game],
      token: sessionToken,
      idMurid: studentId,
      ...answers
    };

    try {
      const result = await apiCall({
        action: "submit",
        payload: JSON.stringify(payload)
      });
      currentResult = result;
      score = Number(result.hasil && result.hasil.skor || 0);
      $("progressBar").style.width = "100%";
      $("resultName").textContent = player;
      $("resultScore").textContent = score;
      const h = result.hasil || {};
      $("resultSummary").textContent =
        `${names[game]} · Kelas ${klass} · ${h.bener || 0} bener, ${h.salah || 0} salah, ${h.kosong || 0} kosong.`;
      if ($("resultSummary")) {
        $("resultSummary").textContent += ` Durasi ${Math.floor((h.durasi || 0) / 60)} menit ${(h.durasi || 0) % 60} detik.`;
      }
      sessionToken = "";
      show("resultView");
    } catch (err) {
      if (game === "crossword") { ttsSubmitted = false; updateProgress(); }
      setError(err.message || "Hasil kaulinan gagal disimpen. Jajal deui.");
      if (button) setBusy(button, false);
      startTimer();
    }
  }

  async function showRanks(filter = "all") {
    rankFilter = filter;
    const selectedGame = rankGames[filter] ? filter : "match";
    document.querySelectorAll("[data-rank]").forEach(b => {
      b.classList.toggle("active", b.dataset.rank === selectedGame);
    });
    const host = $("rankRows");
    host.innerHTML = '<div class="empty-state">Ngamuat leaderboard...</div>';

    try {
      let rows = [];
      const result = await apiCall({ action: "leaderboard", game: rankGames[selectedGame] });
      rows = (result.leaderboard || []).map(item => ({ ...item, gameCode: selectedGame }));

      host.innerHTML = "";
      rows.slice(0, 10).forEach((r, i) => {
        const el = document.createElement("div");
        el.className = "rank-row";
        const pos = document.createElement("span");
        pos.className = "rank-pos";
        pos.textContent = ["🥇", "🥈", "🥉"][i] || String(i + 1);
        const details = document.createElement("div");
        const nameEl = document.createElement("div");
        nameEl.className = "rank-name";
        nameEl.textContent = r.nama || "Murid";
        const detail = document.createElement("div");
        detail.className = "rank-detail";
        detail.textContent = `${names[r.gameCode]} · Kelas ${r.kelas || "-"}`;
        details.append(nameEl, detail);
        const points = document.createElement("span");
        points.className = "rank-score";
        points.textContent = (r.skor || 0) + " poin";
        el.append(pos, details, points);
        host.appendChild(el);
      });
      if (!rows.length) host.innerHTML = '<div class="empty-state">Can aya rékaman skor. Hayu jadi pamaén kahiji!</div>';
    } catch (err) {
      host.innerHTML = "";
      const error = document.createElement("div");
      error.className = "empty-state";
      error.textContent = "Leaderboard teu bisa dimuat: " + err.message;
      host.appendChild(error);
    }
  }

  function chooseGame(g) {
    if (!names[g] || !apiGames[g]) return;
    game = g;
    $("setupTitle").textContent = names[g];
    $("playerName").value = "";
    $("setupError").textContent = "";
    show("setupView");
  }

  function quitGame() {
    clearInterval(tick);
    sessionToken = "";
    show("homeView");
  }

  document.querySelectorAll("[data-game]").forEach(b => {
    b.onclick = () => chooseGame(b.dataset.game);
  });
  document.querySelectorAll("[data-rank]").forEach(b => {
    b.onclick = () => showRanks(b.dataset.rank);
  });

  $("startGame").onclick = begin;
  $("backHome").onclick = () => show("homeView");
  $("quitGame").onclick = quitGame;
  $("leaderboardNav").onclick = $("viewRanks").onclick = () => {
    previousView = "homeView";
    show("leaderboardView");
    showRanks("match");
  };
  $("rankBack").onclick = () => show(previousView);
  function goHomeFromResult() {
    clearInterval(tick);
    sessionToken = "";
    currentResult = null;
    ttsSubmitted = false;
    show("homeView");
  }

  function openRanksFromResult() {
    previousView = "resultView";
    show("leaderboardView");
    showRanks(game);
  }

  function replayFromResult() {
    chooseGame(game);
  }

  // Fungsi dipasang dina window supaya bisa dipanggil langsung ku onclick HTML.
  // Ieu henteu gumantung kana bubbling event atawa delegated listener.
  window.__kaulinanResultHome = goHomeFromResult;
  window.__kaulinanResultRanks = openRanksFromResult;
  window.__kaulinanPlayAgain = replayFromResult;

  const playAgainButton = $("playAgain");
  const resultRanksButton = $("resultRanks");
  const resultHomeButton = $("resultHome");

  if (playAgainButton) {
    playAgainButton.type = "button";
    playAgainButton.onclick = function(event) {
      if (event) event.preventDefault();
      replayFromResult();
    };
  }
  if (resultRanksButton) {
    resultRanksButton.type = "button";
    resultRanksButton.onclick = function(event) {
      if (event) event.preventDefault();
      openRanksFromResult();
    };
  }
  if (resultHomeButton) {
    resultHomeButton.type = "button";
    resultHomeButton.onclick = function(event) {
      if (event) event.preventDefault();
      goHomeFromResult();
    };
  }

})();
