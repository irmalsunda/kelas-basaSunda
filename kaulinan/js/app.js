(() => {
const $ = id => document.getElementById(id);
const views = ["homeView","setupView","gameView","resultView","leaderboardView"];
const names = {match:"Cocogkeun Kecap",scramble:"Susun Kecap",crossword:"Teka-Teki Silang"};
const bank = {
  match: [
    {cat:"Kabasaan",pairs:[["Rajékan","Kecap anu diwangun ku cara ngarajék"],["Kecap serepan","Kecap anu dicokot tina basa séjén"],["Kecap kantétan","Gabungan dua kecap atawa leuwih"],["Kecap rundayan","Kecap anu meunang rarangkén"]]},
    {cat:"Kasastraan",pairs:[["Carpon","Carita pondok"],["Sisindiran","Karya sastra anu diwangun ku cangkang jeung eusi"],["Pupujian","Karya sastra anu eusina puji-pujian"],["Novel","Carita rékaan anu panjang"]]},
    {cat:"Kabudayaan",pairs:[["Angklung","Alat musik tina awi"],["Wayang golek","Seni pintonan boneka kai"],["Kampung adat","Padumukan anu ngajaga adat tradisi"],["Batik","Seni ngahias lawon ku motif"]]}
  ],
  scramble: [
    {cat:"Kabasaan",q:"Susun jadi ngaran bagian tina kalimah.",a:"jejer",hint:"Dina basa Indonesia disebut subjek."},
    {cat:"Kabasaan",q:"Susun jadi istilah kecap anu dicokot tina basa séjén.",a:"serepan",hint:"Dimimitian ku hurup S."},
    {cat:"Kasastraan",q:"Susun jadi ngaran karya sastra carita pondok.",a:"carpon",hint:"Diwangun ku dua engang."},
    {cat:"Kasastraan",q:"Susun jadi ngaran karya sastra wangun puisi tradisional.",a:"sisindiran",hint:"Aya cangkang jeung eusi."},
    {cat:"Kabudayaan",q:"Susun jadi ngaran alat musik tina awi.",a:"angklung",hint:"Mindeng dimaénkeun babarengan."},
    {cat:"Kabudayaan",q:"Susun jadi ngaran kasenian boneka kai.",a:"wayang",hint:"Salah sahiji seni pintonan tradisional."}
  ],
  crossword: [
    {cat:"Kabasaan",q:"Kecap anu hartina sarua jeung kecap séjén.",a:"sinonim"},
    {cat:"Kasastraan",q:"Carita pondok sok disebut ...",a:"carpon"},
    {cat:"Kabudayaan",q:"Alat musik tradisional tina awi.",a:"angklung"}
  ]
};
let game="", player="", klass="VII", category="Campuran", difficulty="Gampang", score=0, index=0, started=0, tick=null, current=[], selected=[], chosen=[], crosswordAnswers=[];
let rankFilter="all", previousView="homeView";
function show(id){views.forEach(v=>$(v).classList.toggle("active",v===id));window.scrollTo({top:0,behavior:"smooth"});}
function getQuestions(){
 let list=bank[game];
 if(game==="match") return list.filter(x=>category==="Campuran"||x.cat===category);
 return list.filter(x=>category==="Campuran"||x.cat===category);
}
function begin(){
 player=$("playerName").value.trim(); if(!player){$("setupError").textContent="Punten, ngaran pamaén kudu dieusian heula."; $("playerName").focus();return;}
 klass=$("classSelect").value;category=$("categorySelect").value;difficulty=$("difficultySelect").value;
 score=0;index=0;started=Date.now();$("gameLevel").textContent="Kelas "+klass+" · "+difficulty;$("score").textContent="Skor: 0";
 current=getQuestions(); if(!current.length){$("setupError").textContent="Can aya soal pikeun kategori ieu.";return;}
 $("setupError").textContent="";show("gameView");startTimer();renderQuestion();
}
function startTimer(){clearInterval(tick);tick=setInterval(()=>{let s=Math.floor((Date.now()-started)/1000);$("timer").textContent=String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0")},1000);}
function updateProgress(){ $("progressBar").style.width=(index/current.length*100)+"%";$("score").textContent="Skor: "+score;}
function renderQuestion(){
 updateProgress(); const host=$("gameContent");
 if(index>=current.length){finish();return;}
 if(game==="match") renderMatch(host,current[index]);
 if(game==="scramble") renderScramble(host,current[index]);
 if(game==="crossword") renderCrossword(host);
}
function next(){index++;renderQuestion();}
function renderMatch(host,item){
 let right=item.pairs.map(p=>p[1]).sort(()=>Math.random()-.5);selected=[];chosen=[];
 host.innerHTML=`<div class="question-count">BABAK ${index+1} / ${current.length}</div><h2 class="question-title">Cocogkeun kecap jeung hartina!</h2><div class="match-columns"><div class="match-column" id="leftCol"></div><div class="match-column" id="rightCol"></div></div><div class="feedback" id="feedback"></div><button class="btn btn-primary next-btn" id="nextQuestion" disabled>Lajengkeun →</button>`;
 item.pairs.forEach((p,i)=>{let b=document.createElement("button");b.className="match-item";b.textContent=p[0];b.dataset.i=i;b.onclick=()=>pickLeft(b,i);$("leftCol").append(b)});
 right.forEach((v)=>{let b=document.createElement("button");b.className="match-item";b.textContent=v;b.dataset.answer=v;b.onclick=()=>pickRight(b,v);$("rightCol").append(b)});
 let pairsDone=0;
 function pickLeft(b,i){if(b.classList.contains("correct"))return;$("leftCol").querySelectorAll("button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");selected=[i,b];check()}
 function pickRight(b,v){if(b.classList.contains("correct"))return;$("rightCol").querySelectorAll("button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");chosen=[v,b];check()}
 function check(){if(!selected.length||!chosen.length)return;let [i,l]=selected,[v,r]=chosen;if(item.pairs[i][1]===v){l.className="match-item correct";r.className="match-item correct";l.disabled=r.disabled=true;score+=10;pairsDone++;$("feedback").textContent="Leres! +10 poin.";}else{$("feedback").textContent="Can merenah. Coba deui!";l.classList.remove("selected");r.classList.remove("selected");}selected=[];chosen=[];$("score").textContent="Skor: "+score;if(pairsDone===item.pairs.length){$("feedback").textContent="Sadayana pasangan leres!";$("nextQuestion").disabled=false;}}
 $("nextQuestion").onclick=next;
}
function renderScramble(host,item){
 const chars=item.a.toUpperCase().split("").map((c,i)=>({c,i})).sort(()=>Math.random()-.5);let answer=[];
 host.innerHTML=`<div class="question-count">SOAL ${index+1} / ${current.length}</div><h2 class="question-title">${item.q}</h2><div class="word-answer" id="wordAnswer"></div><div class="scramble-letters" id="letters"></div><div class="feedback" id="feedback"></div><button class="text-button" id="hintBtn">Béré pituduh</button><button class="btn btn-primary next-btn" id="checkWord">Pariksa jawaban</button>`;
 const area=$("letters"),out=$("wordAnswer");
 chars.forEach(obj=>{let b=document.createElement("button");b.className="letter-tile";b.textContent=obj.c;b.onclick=()=>{if(b.classList.contains("used"))return;answer.push({obj,b});b.classList.add("used");paint()};area.append(b)});
 function paint(){out.innerHTML="";answer.forEach((x,i)=>{let b=document.createElement("button");b.textContent=x.obj.c;b.title="Pencét pikeun miceun hurup";b.onclick=()=>{answer.splice(i,1);x.b.classList.remove("used");paint()};out.append(b)})}
 $("hintBtn").onclick=()=>{$("feedback").textContent="Pituduh: "+item.hint;score=Math.max(0,score-2);$("score").textContent="Skor: "+score;$("hintBtn").disabled=true};
 $("checkWord").onclick=()=>{let val=answer.map(x=>x.obj.c).join("").toLowerCase();if(val===item.a.toLowerCase()){$("feedback").textContent="Leres! +10 poin.";score+=10;$("score").textContent="Skor: "+score;$("checkWord").textContent="Lajengkeun →";$("checkWord").onclick=next;}else $("feedback").textContent="Can leres. Susun deui, nya!"};
}
function renderCrossword(host){
 const qs=current;let max=Math.max(...qs.map(q=>q.a.length));let cols=max+2,rows=qs.length*2+1;let grid=Array.from({length:rows},()=>Array(cols).fill(""));let placements=[];
 qs.forEach((q,i)=>{let r=i*2+1,c=0;[...q.a.toUpperCase()].forEach((ch,j)=>grid[r][c+j]=ch);placements.push({q,r,c})});
 host.innerHTML=`<div class="question-count">TEKA-TEKI SILANG · ${klass}</div><h2 class="question-title">Eusian jawaban tina pituduh!</h2><div class="crossword-wrap"><div class="cross-grid" id="crossGrid"></div></div><div class="clues"><b>Pituduh mendatar</b><div id="clueList"></div></div><div class="feedback" id="feedback"></div><button class="btn btn-primary next-btn" id="checkCross">Pariksa TTS</button>`;
 const css=document.createElement("style");css.textContent=".cross-grid{display:grid;grid-template-columns:repeat("+cols+",minmax(25px,38px));gap:3px;justify-content:center}.cross-cell{width:100%;aspect-ratio:1;border:1px solid #dce3dc;border-radius:4px;text-align:center;text-transform:uppercase;font-weight:800;color:#173d35;min-width:0;padding:0}.cross-cell.block{background:#244b40;border-color:#244b40}.clues{margin-top:20px;font-size:12px}.clues div{padding:8px 0;color:#64756b}.crossword-wrap{overflow-x:auto;padding:8px 0}";document.head.append(css);
 let g=$("crossGrid");
 grid.forEach((row,r)=>row.forEach((ch,c)=>{let el=document.createElement(ch?"input":"div");el.className="cross-cell"+(ch?"":" block");if(ch){el.maxLength=1;el.dataset.key=r+"-"+c;el.setAttribute("aria-label","Baris "+r+" kolom "+c)}g.append(el)}));
 placements.forEach((p,i)=>{let d=document.createElement("div");d.textContent=(i+1)+". "+p.q.q;$("clueList").append(d)});
 $("checkCross").onclick=()=>{let good=0;placements.forEach(p=>{let val="";[...p.q.a.toUpperCase()].forEach((ch,j)=>{let el=g.querySelector(`[data-key="${p.r}-${p.c+j}"]`);val+=(el?.value||"").toUpperCase()});if(val===p.q.a.toUpperCase())good++});if(good===placements.length){score+=good*10;$("score").textContent="Skor: "+score;$("feedback").textContent="Sadayana jawaban leres! +"+(good*10)+" poin.";$("checkCross").textContent="Tingali hasil →";$("checkCross").onclick=finish;}else $("feedback").textContent=good+" tina "+placements.length+" jawaban geus leres. Pariksa deui!"};
}
function finish(){
 clearInterval(tick);$("progressBar").style.width="100%";$("resultName").textContent=player;$("resultScore").textContent=score;
 let duration=Math.floor((Date.now()-started)/1000);$("resultSummary").textContent=`${names[game]} · Kelas ${klass} · ${Math.floor(duration/60)} menit ${duration%60} detik.`;
 const record={name:player,klass,game,gameName:names[game],category,difficulty,score,duration,date:new Date().toISOString()};
 let ranks=JSON.parse(localStorage.getItem("sundaGameRanks")||"[]");ranks.push(record);ranks.sort((a,b)=>b.score-a.score||a.duration-b.duration);localStorage.setItem("sundaGameRanks",JSON.stringify(ranks.slice(0,200)));
 if(window.GAME_CONFIG?.API_URL){fetch(window.GAME_CONFIG.API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"saveResult",...record})}).catch(()=>{});}
 show("resultView");
}
function showRanks(filter="all"){rankFilter=filter;document.querySelectorAll("[data-rank]").forEach(b=>b.classList.toggle("active",b.dataset.rank===filter));let rows=JSON.parse(localStorage.getItem("sundaGameRanks")||"[]").filter(r=>filter==="all"||r.game===filter).sort((a,b)=>b.score-a.score||a.duration-b.duration).slice(0,10);let host=$("rankRows");host.innerHTML="";if(!rows.length){host.innerHTML='<div class="empty-state">Can aya rékaman skor. Hayu jadi pamaén kahiji!</div>';return;}rows.forEach((r,i)=>{let el=document.createElement("div");el.className="rank-row";let date=new Date(r.date).toLocaleDateString("su-ID");el.innerHTML=`<span class="rank-pos">${["🥇","🥈","🥉"][i]||i+1}</span><div><div class="rank-name"></div><div class="rank-detail">${r.gameName} · Kelas ${r.klass} · ${date}</div></div><span class="rank-score">${r.score} poin</span>`;el.querySelector(".rank-name").textContent=r.name;host.append(el)})}
function chooseGame(g){game=g;$("setupTitle").textContent=names[g];$("playerName").value="";$("setupError").textContent="";show("setupView");}
document.querySelectorAll("[data-game]").forEach(b=>b.onclick=()=>chooseGame(b.dataset.game));
$("startGame").onclick=begin;$("backHome").onclick=()=>show("homeView");$("quitGame").onclick=()=>{clearInterval(tick);show("homeView")};
$("leaderboardNav").onclick=$("viewRanks").onclick=()=>{previousView="homeView";showRanks("all");show("leaderboardView")};
$("rankBack").onclick=()=>show(previousView);$("resultRanks").onclick=()=>{previousView="resultView";showRanks("all");show("leaderboardView")};
$("resultHome").onclick=()=>show("homeView");$("playAgain").onclick=()=>chooseGame(game);
document.querySelectorAll("[data-rank]").forEach(b=>b.onclick=()=>showRanks(b.dataset.rank));
})();