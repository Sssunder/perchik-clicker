"use strict";

(function () {
  const D = window.PERCHIK_DATA;
  const P = window.PerchikProfiles;
  const A = window.PerchikAudio;
  const $ = (id) => document.getElementById(id);

  const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = motionQuery.matches;
  motionQuery.addEventListener("change", (e) => { reducedMotion = e.matches; });

  let S = null; // Active player state
  let activeTab = "buildings";
  let buyQty = 1; // 1 | 10 | "max"
  let showAllBuildings = false;
  let shownScore = 0;

  // Transients
  let combo = 0;
  let lastPetTime = -99;
  let energy = 0;
  let zoomiesUntil = 0;
  let zoomiesCooldownUntil = 0;
  let sleeping = false;
  let lastActivity = performance.now() / 1000;
  let nextPoseAt = lastActivity + 18;
  let awakePoseIdx = 0;
  let sleepPoseIdx = 0;
  let sadPoseUntil = 0;

  // Abilities & Buffs
  let sadCooldownUntil = 0;
  let dotCooldownUntil = 0;
  let dotGameActive = false;
  let dotGameUntil = 0;
  let dotStreak = 0;

  // Ability 3: Kitchen Watch Snack Minigame (Round 5)
  let snackCooldownUntil = 0;
  let snackGameActive = false;
  let snackGameUntil = 0;
  let snackCombo = 0;
  let snackMaxCombo = 0;
  let snackHits = 0;
  let snackLoot = 0;
  let snackNextSpawnAt = 0;
  let snackItems = [];

  let buff = null; // { type: 'frenzy'|'click'|'discount'|'sadFrenzy', mult, until, label }
  let goldenTimeout = 0;
  let goldenHideAt = 0;
  let nextGoldenAt = performance.now() / 1000 + 38;

  // Cat Whims & Tactile Zones (Round 1)
  let whim = null; // { tpl, progress, until, reward }
  let whimStreak = 0;
  let whimNextAt = performance.now() / 1000 + 1.2;
  let isHoldingCat = false;
  let holdPurrAccum = 0;

  // Interactive Dialogues & Birthday Events (Round 3)
  let activeDlg = null;
  let dlgResolved = false;
  let dlgReadyAt = performance.now() / 1000 + 12;
  let dlgCooldownUntil = 0;

  // Perchik Growth & Grade-3 Quiz (Round 11 update)
  let lastAgeIdx = -1;
  let currentQuiz = null;
  let quizAnswered = false;
  let quizRewardCdUntil = 0;
  let usedQuizIdxs = new Set();

  // Spring animation for cat
  const squash = { v: 0, vel: 0 };
  function stepSpring(s, dt) {
    const w = (2 * Math.PI) / 0.30;
    const z = 0.56;
    const acc = -w * w * s.v - 2 * z * w * s.vel;
    s.vel += acc * dt;
    s.v += s.vel * dt;
  }

  const modalStack = [];

  function canFocus(el) {
    if (!el || el.matches(":disabled") || el.closest("[inert], [hidden]") || !el.getClientRects().length) return false;
    const closedDetails = el.closest("details:not([open])");
    return !closedDetails || closedDetails.querySelector(":scope > summary")?.contains(el);
  }

  function modalTabStops(overlay) {
    return [...overlay.querySelectorAll("button, input, select, textarea, a[href], summary, video[controls], [tabindex]")]
      .filter((el) => (el.tabIndex >= 0 || el.matches("video[controls], summary")) && canFocus(el));
  }

  function focusModal(overlay) {
    const preferred = overlay.querySelector("[data-modal-focus]");
    const target = canFocus(preferred) ? preferred : modalTabStops(overlay)[0];
    (target || overlay.querySelector("[role=dialog]")).focus({ preventScroll: true });
  }

  function openModal(id) {
    const overlay = $(id);
    if (!overlay.hidden) return;
    const parent = modalStack.at(-1)?.overlay || $("appRoot");
    modalStack.push({ overlay, opener: document.activeElement });
    overlay.hidden = false;
    if (id === "birthdayOverlay") overlay.prepend($("confettiCanvas"));
    const panel = overlay.querySelector("[role=dialog]");
    panel.tabIndex = -1;
    parent.inert = true;
    panel.scrollTop = 0;
    focusModal(overlay);
  }

  function closeModal(id) {
    const entry = modalStack.at(-1);
    if (!entry || entry.overlay.id !== id) return;
    modalStack.pop();
    entry.overlay.hidden = true;
    if (id === "birthdayOverlay") document.body.prepend($("confettiCanvas"));
    const next = modalStack.at(-1)?.overlay;
    (next || $("appRoot")).inert = false;
    if (entry.opener !== document.body && canFocus(entry.opener)) entry.opener.focus({ preventScroll: true });
    else if (next) focusModal(next);
    else $("catWrap").focus({ preventScroll: true });
  }

  function fmt(n, allowDecimal = false) {
    if (!isFinite(n) || isNaN(n)) return "0";
    if (allowDecimal && n > 0 && n < 10) {
      return (Math.round(n * 10) / 10).toLocaleString("ru-RU", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
    }
    if (n < 100000) return Math.round(n).toLocaleString("ru-RU");
    const v = Math.floor(n);
    if (v < 1e6) return (v / 1e3).toFixed(1).replace(".", ",") + " тыс.";
    if (v < 1e9) return (v / 1e6).toFixed(1).replace(".", ",") + " млн";
    if (v < 1e12) return (v / 1e9).toFixed(2).replace(".", ",") + " млрд";
    return (v / 1e12).toFixed(2).replace(".", ",") + " трлн";
  }

  function pluralPaws(n) {
    const v = Math.round(Math.abs(n));
    const a = v % 10;
    const b = v % 100;
    if (a === 1 && b !== 11) return "лапка";
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "лапки";
    return "лапок";
  }

  function toast(msg) {
    const stack = $("toastStack");
    while (stack.children.length >= 1) {
      stack.firstElementChild.remove();
    }
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => { el.remove(); }, 2500);
  }

  function say(text) {
    $("speechBubble").textContent = text;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // Perk & Upgrade helpers
  function hasPerk(lifeNum) {
    return (S?.lives || 0) >= lifeNum;
  }

  function hasUpg(id) {
    return !!(S?.upgrades && S.upgrades[id]);
  }

  function bCount(id) {
    return (S?.buildings && S.buildings[id]) || 0;
  }

  function totalBuildings() {
    return D.buildings.reduce((sum, b) => sum + bCount(b.id), 0);
  }

  function achBonusMult() {
    const cnt = Array.isArray(S?.achievements) ? S.achievements.length : 0;
    const perAch = hasPerk(7) ? 0.05 : 0.03;
    return 1 + cnt * perAch;
  }

  function lifeBonusMult() {
    const lives = S?.lives || 0;
    const base = 1 + lives * 0.35;
    return hasPerk(9) ? base * 2 : base;
  }

  function accBonusMult() {
    if (!S || !D.accessories) return 1;
    const acc = D.accessories.find((a) => a.id === S.accessory);
    return acc && acc.bonusPct ? 1 + acc.bonusPct / 100 : 1;
  }

  function giftBonusMult() {
    if (!S || !D.partyGifts || !Array.isArray(S.openedGifts)) return 1;
    let pct = 0;
    for (const g of D.partyGifts) {
      if (S.openedGifts.includes(g.id)) pct += g.bonusPct || 0;
    }
    return 1 + pct / 100;
  }

  function globalMult() {
    let m = lifeBonusMult() * achBonusMult() * accBonusMult() * giftBonusMult();
    if (hasUpg("u_syn4")) m *= 1.25;
    return m;
  }

  function buildingDiscount() {
    const now = performance.now() / 1000;
    let d = hasPerk(5) ? 0.85 : 1.0;
    if (buff && buff.until > now && buff.type === "discount") d *= 0.75;
    return d;
  }

  function buildingUnitCps(b) {
    let cps = b.baseCps;
    for (const u of D.upgrades) {
      if (u.type === "buildingMult" && u.target === b.id && hasUpg(u.id)) {
        cps *= u.val;
      }
    }
    return cps * globalMult();
  }

  function rawPassiveCps() {
    let total = 0;
    for (const b of D.buildings) {
      total += bCount(b.id) * buildingUnitCps(b);
    }
    return total;
  }

  function effectiveCps() {
    const now = performance.now() / 1000;
    let cps = rawPassiveCps();
    if (buff && buff.until > now && (buff.type === "frenzy" || buff.type === "sadFrenzy")) {
      cps *= buff.mult;
    }
    return cps;
  }

  function clickPowerBase() {
    let power = 1;
    for (const u of D.upgrades) {
      if (u.type === "clickMult" && hasUpg(u.id)) power *= u.val;
    }
    let cpsPct = 0;
    for (const u of D.upgrades) {
      if (u.type === "clickCpsPct" && hasUpg(u.id)) cpsPct += u.val;
    }
    power = power * globalMult() + rawPassiveCps() * cpsPct;
    return Math.max(1, power);
  }

  function currentClickGain(includeCombo = true) {
    const now = performance.now() / 1000;
    let gain = clickPowerBase();
    if (includeCombo && combo >= 3) {
      gain *= 1 + Math.min(0.6, combo * 0.02);
    }
    if (now < zoomiesUntil) {
      const zMult = 5 + (hasPerk(6) ? 2 : 0);
      gain *= zMult;
    }
    if (buff && buff.until > now && buff.type === "click") {
      gain *= buff.mult;
    }
    return gain;
  }

  function calcBulkPrice(b, qty) {
    const owned = bCount(b.id);
    const left = Math.max(0, b.max - owned);
    if (left === 0) return { count: 0, price: Infinity };
    const disc = buildingDiscount();
    const first = b.baseCost * Math.pow(b.growth, owned) * disc;

    if (qty === 1) {
      return { count: 1, price: Math.floor(first) };
    }
    if (qty === 10) {
      const k = Math.min(10, left);
      const total = first * ((Math.pow(b.growth, k) - 1) / (b.growth - 1));
      return { count: k, price: Math.floor(total) };
    }
    // "max"
    let k = 0;
    let sum = 0;
    let nextP = first;
    while (k < left && sum + nextP <= S.pets + 1e-6) {
      sum += nextP;
      k++;
      nextP *= b.growth;
    }
    if (k === 0) return { count: 1, price: Math.floor(first) };
    return { count: k, price: Math.floor(sum) };
  }

  function levelInfo(total) {
    let idx = 0;
    for (let i = 0; i < D.levels.length; i++) {
      if (total >= D.levels[i][0]) idx = i;
    }
    const cur = D.levels[idx];
    const next = D.levels[idx + 1] || null;
    const ratio = next ? Math.min(1, Math.max(0, (total - cur[0]) / (next[0] - cur[0]))) : 1;
    return { idx, title: cur[1], cur: cur[0], next, ratio };
  }

  // Confetti particle engine
  const confetti = [];
  let confettiRunning = false;
  function launchConfetti(count = 75, requested = false) {
    if (reducedMotion && !requested) return;
    const canvas = $("confettiCanvas");
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const card = canvas.parentElement.querySelector(":scope > .bday-modal")?.getBoundingClientRect();
    const colors = ["#E04F16", "#F59E0B", "#15803D", "#EC4899", "#3B82F6", "#FDE047"];
    for (let i = 0; i < count; i++) {
      let x = canvas.width * (0.15 + Math.random() * 0.7);
      let y = canvas.height * 0.25 + (Math.random() - 0.5) * 60;
      let vx = (Math.random() - 0.5) * 9;
      let vy = -4 - Math.random() * 7;
      if (card && i % 3 === 0 && card.top >= 12) {
        x = card.left + Math.random() * card.width;
        y = card.top * (0.25 + Math.random() * 0.55);
        vx *= 0.45;
        vy = -1 - Math.random() * 2;
      } else if (card) {
        const onRight = i % 2 === 0;
        const gap = onRight ? canvas.width - card.right : card.left;
        const offset = Math.min(gap, 150) * (0.25 + Math.random() * 0.5);
        x = onRight ? card.right + offset : card.left - offset;
        y = card.top + card.height * (0.25 + Math.random() * 0.5);
        vx = (Math.random() - 0.5) * Math.min(5, gap / 28);
      }
      confetti.push({
        x, y, vx, vy,
        size: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        life: 1.0
      });
    }
    if (confettiRunning) return;
    confettiRunning = true;
    function step() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        if (!reducedMotion) {
          p.vy += 0.22;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vrot;
        }
        p.life -= 0.011;
        if (p.life <= 0 || p.y > canvas.height + 20) {
          confetti.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      }
      if (confetti.length > 0) requestAnimationFrame(step);
      else {
        confettiRunning = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    requestAnimationFrame(step);
  }

  // Float text at arena
  function floatText(text, x, y, color = null) {
    const layer = $("fxLayer");
    if (!layer) return;
    const el = document.createElement("span");
    el.className = "float-txt";
    el.textContent = text;
    if (color) el.style.color = color;
    el.style.left = x + "px";
    el.style.top = y + "px";
    layer.appendChild(el);
    const t0 = performance.now();
    function anim(t) {
      const p = (t - t0) / 850;
      if (p >= 1) { el.remove(); return; }
      el.style.opacity = String(p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85);
      el.style.transform = `translate(-50%, ${reducedMotion ? 0 : -44 * p}px)`;
      requestAnimationFrame(anim);
    }
    requestAnimationFrame(anim);
  }

  function floatAtCat(text, color = null) {
    const arena = $("catArena").getBoundingClientRect();
    const cat = $("catWrap").getBoundingClientRect();
    const x = cat.left - arena.left + cat.width * (0.28 + Math.random() * 0.44);
    const y = cat.top - arena.top + cat.height * 0.25;
    floatText(text, x, y, color);
  }

  // Achievements evaluation
  function checkAchievements() {
    if (!S) return;
    const totalB = totalBuildings();
    const upgCount = Object.keys(S.upgrades || {}).length;
    let newlyUnlocked = 0;

    for (const ach of D.achievements) {
      if (S.achievements.includes(ach.id)) continue;
      const c = ach.cond;
      let ok = false;
      if (c.type === "clicks") ok = S.clicks >= c.val;
      else if (c.type === "totalPets") ok = S.totalPets >= c.val;
      else if (c.type === "bestCombo") ok = S.bestCombo >= c.val;
      else if (c.type === "sadUsed") ok = S.sadUsed >= c.val;
      else if (c.type === "dotCaught") ok = S.dotCaught >= c.val;
      else if (c.type === "dotBestStreak") ok = S.dotBestStreak >= c.val;
      else if (c.type === "goldenCaught") ok = S.goldenCaught >= c.val;
      else if (c.type === "buildingsTotal") ok = totalB >= c.val;
      else if (c.type === "upgradesCount") ok = upgCount >= c.val;
      else if (c.type === "lives") ok = S.lives >= c.val;

      if (ok) {
        S.achievements.push(ach.id);
        newlyUnlocked++;
        toast(`🏆 Ачивка: ${ach.ico} ${ach.name}`);
      }
    }
    if (newlyUnlocked > 0) {
      A.playAchievement();
      renderAchievements();
    }
  }

  function addPets(amount, silent = false) {
    if (!S || !isFinite(amount) || amount <= 0) return;
    dirty = true;
    const prevTotal = S.totalPets;
    S.pets += amount;
    S.totalPets += amount;
    S.runPets += amount;

    for (const ph of D.photos) {
      if (ph.th > 0 && prevTotal < ph.th && S.totalPets >= ph.th) {
        S.albumNew = true;
        toast(`🖼️ Новое фото: «${ph.t}»!`);
        if (!silent) {
          say(`📸 Ура! Открылось новое фото Перчика: «${ph.t}»!`);
          A.play("levelup", 0.7);
        }
      }
    }
    const li0 = levelInfo(prevTotal);
    const li1 = levelInfo(S.totalPets);
    if (li1.idx > li0.idx && !silent) {
      say(`🎉 Новый ранг: ${li1.title}! Перчик гордится тобой!`);
      A.play("levelup", 0.7);
    }
  }

  // Photo rotation
  function unlockedPhotos(pose) {
    return D.photos.filter((p) => p.pose === pose && S.totalPets >= p.th);
  }

  function syncCatImage() {
    if (!S) return;
    const now = performance.now() / 1000;
    let file = "assets/photos/perchik_hero.jpg";
    if (now < sadPoseUntil) {
      file = "assets/photos/perchik_sad.jpg";
    } else if (S.photo) {
      file = S.photo;
    } else {
      const list = unlockedPhotos(sleeping ? "sleep" : "awake");
      if (list.length) {
        const idx = sleeping ? sleepPoseIdx : awakePoseIdx;
        file = list[idx % list.length].f;
      }
    }
    const img = $("catImg");
    if (img.getAttribute("src") !== file) {
      img.setAttribute("src", file);
      squash.vel -= 1.4;
    }
  }

  // Whim Engine (Round 1: Talkative Perchik wants specific tactile interactions)
  function calcWhimReward() {
    const streakMult = 1 + Math.min(2.0, whimStreak * 0.25);
    return Math.round((65 + rawPassiveCps() * 18 + clickPowerBase() * 16) * streakMult);
  }

  function spawnWhim(preferSpot = false) {
    if (!S || !D.whims || !D.whims.length) return;
    const now = performance.now() / 1000;
    const pool = D.whims.filter((w) => {
      if (w.type === "sad" && now < sadCooldownUntil) return false;
      if (preferSpot && w.type !== "spot") return false;
      return !whim || w.id !== whim.tpl.id;
    });
    const tpl = pick(pool.length ? pool : D.whims);
    whim = {
      tpl,
      progress: 0,
      until: now + tpl.dur,
      reward: calcWhimReward()
    };
    renderWhimUI(now);
  }

  function completeWhim() {
    if (!whim) return;
    const w = whim;
    whim = null;
    whimStreak++;
    const reward = w.reward;
    addPets(reward);
    A.playWhimComplete();
    A.playPurr();
    say(w.tpl.reply);
    floatAtCat(`🎯 +${fmt(reward)} (Стрик ×${whimStreak})`, "var(--sage)");
    toast(`${w.tpl.ico} Прихоть выполнена! +${fmt(reward)} 🐾`);
    $("whimCard").classList.add("whim-done");
    setTimeout(() => $("whimCard").classList.remove("whim-done"), 650);
    $("petSpot").hidden = true;
    $("holdMeter").hidden = true;
    whimNextAt = performance.now() / 1000 + 3.5;
    checkAchievements();
    queueSave();
    refreshHud();
  }

  function advanceWhim(type, amount = 1) {
    if (!whim || whim.tpl.type !== type) return;
    whim.progress += amount;
    if (whim.progress >= whim.tpl.target) {
      completeWhim();
    } else {
      renderWhimUI(performance.now() / 1000);
    }
  }

  function renderWhimUI(now) {
    const card = $("whimCard");
    if (!S) { card.hidden = true; return; }
    card.hidden = false;
    if (!whim) {
      $("whimTitle").textContent = "😺 Перчик придумывает следующую прихоть...";
      $("whimStreak").textContent = `Стрик ×${whimStreak}`;
      $("whimTimer").textContent = `${Math.max(0, Math.ceil(whimNextAt - now))}с`;
      $("whimBar").style.width = "0%";
      $("whimReward").textContent = "Скоро";
      $("petSpot").hidden = true;
      $("holdMeter").hidden = true;
      return;
    }
    const left = Math.max(0, whim.until - now);
    const pct = Math.min(100, (whim.progress / whim.tpl.target) * 100);
    const progTxt = whim.tpl.type === "hold"
      ? `${whim.progress.toFixed(1)}/${whim.tpl.target.toFixed(1)}с`
      : `${Math.floor(whim.progress)}/${whim.tpl.target}`;
    $("whimTitle").textContent = `${whim.tpl.ico} ${whim.tpl.title} (${progTxt})`;
    $("whimStreak").textContent = `Стрик ×${whimStreak}`;
    $("whimTimer").textContent = `${Math.ceil(left)}с`;
    $("whimBar").style.width = pct.toFixed(1) + "%";
    $("whimReward").textContent = `+${fmt(whim.reward)} 🐾`;

    const spot = $("petSpot");
    if (whim.tpl.type === "spot") {
      spot.hidden = false;
      spot.style.left = whim.tpl.x + "%";
      spot.style.top = whim.tpl.y + "%";
      spot.textContent = whim.tpl.spotIco || "✨";
    } else {
      spot.hidden = true;
    }

    const hm = $("holdMeter");
    if (whim.tpl.type === "hold") {
      hm.hidden = false;
      $("holdLabel").textContent = isHoldingCat ? "😻 Мур-мур! Держи ещё..." : "🫳 Зажми Перчика и подержи 1.6 с";
      $("holdBar").style.width = pct.toFixed(1) + "%";
    } else {
      hm.hidden = true;
    }
  }

  // Pet interaction
  function petCat(clientX = null, clientY = null, spotCrit = false) {
    if (!S) return;
    const now = performance.now() / 1000;
    lastActivity = now;
    A.init();

    let bonus = 0;
    if (sleeping) {
      sleeping = false;
      bonus = 5;
      say("Мяу! Перчик проснулся и готов поболтать (+5 лапок) 🌤️");
      A.play("meow", 0.7);
    }

    combo = now - lastPetTime <= 1.65 ? combo + 1 : 1;
    lastPetTime = now;
    S.bestCombo = Math.max(S.bestCombo, combo);
    S.clicks++;

    const gain = currentClickGain(true) * (spotCrit ? 2 : 1) + bonus;
    addPets(gain);

    if (spotCrit) advanceWhim("spot", 1);
    if (combo >= 2) advanceWhim("rapid", 1);

    if (now >= zoomiesUntil) {
      energy = Math.min(100, energy + 2.5);
      if (energy >= 100 && now >= zoomiesCooldownUntil) {
        const dur = 10 + (hasPerk(6) ? 4 : 0);
        zoomiesUntil = now + dur;
        zoomiesCooldownUntil = now + dur + 12;
        say(`⚡ ТЫГЫДЫК! Перча носится по квартире (${5 + (hasPerk(6) ? 2 : 0)}× к кликам)!`);
        A.play("zoomies", 0.8);
      }
    }

    squash.vel -= spotCrit ? 7.2 : 5.4;
    if (clientX !== null && clientY !== null) {
      const rect = $("catArena").getBoundingClientRect();
      floatText((spotCrit ? "🎯 ×2 +" : "+") + fmt(gain), clientX - rect.left, clientY - rect.top - 12, spotCrit ? "var(--sage)" : null);
    } else {
      floatAtCat((spotCrit ? "🎯 ×2 +" : "+") + fmt(gain), spotCrit ? "var(--sage)" : null);
    }

    if (spotCrit) A.playCrit();
    else A.playTap(combo);
    if (S.clicks % 9 === 0 && now >= sadPoseUntil) {
      if (S.isBirthdayHero && Math.random() < 0.28) {
        say(pick(D.chatter.birthday));
      } else {
        say(pick(D.chatter.pet));
      }
      if (combo >= 8) A.playPurr();
    }

    checkAchievements();
    queueSave();
    refreshHud();
  }

  // Ability 1: Sad Face
  function activateSadFace() {
    if (!S) return;
    const now = performance.now() / 1000;
    if (now < sadCooldownUntil) return;

    A.init();
    const cd = (hasPerk(2) ? 31 : 45) - (hasUpg("u_sad2") ? 12 : 0);
    sadCooldownUntil = now + Math.max(15, cd);
    sadPoseUntil = now + 4.5;

    let mult = 1;
    if (hasUpg("u_sad1")) mult *= 2;
    if (hasUpg("u_sad2")) mult *= 1.5;
    if (hasPerk(2)) mult *= 1.5;

    const reward = Math.max(35, Math.round(Math.max(effectiveCps() * 26, clickPowerBase() * 24) * mult));
    S.sadUsed++;
    addPets(reward);

    if (hasUpg("u_sad3")) {
      buff = { type: "sadFrenzy", mult: 2, until: now + 15, label: "🥺 Жалость ×2 пассив" };
    }

    A.playSadMeow();
    say(pick(D.chatter.sad));
    floatAtCat(`🥺 +${fmt(reward)}`, "var(--rose)");
    toast(`🥺 Грустная мина выпросила +${fmt(reward)} лапок!`);
    advanceWhim("sad", 1);
    checkAchievements();
    queueSave();
    refreshHud();
  }

  // Ability 2: Red Dot Minigame
  function moveLaserDot() {
    const arena = $("catArena");
    const dot = $("laserDot");
    const padX = 24;
    const padTop = 36;
    const w = Math.max(100, arena.clientWidth - padX * 2 - 46);
    const h = Math.max(100, arena.clientHeight - padTop - 24 - 46);
    const x = padX + Math.random() * w;
    const y = padTop + Math.random() * h;
    dot.style.left = x + "px";
    dot.style.top = y + "px";
  }

  function startDotGame(focusTarget = false) {
    if (!S || dotGameActive || snackGameActive) return;
    const now = performance.now() / 1000;
    if (now < dotCooldownUntil) return;

    A.init();
    dotGameActive = true;
    dotStreak = 0;
    dotGameUntil = now + 12;
    $("laserDot").hidden = false;
    $("minigameHud").hidden = false;
    moveLaserDot();
    updateDotStatus();
    if (focusTarget) $("laserDot").focus({ preventScroll: true });
    say("🔴 Охота началась! Лови красную точку прямо на сцене!");
    A.play("treat", 0.7);
  }

  function updateDotStatus() {
    $("minigameStatus").textContent = `🔴 Лови точку! Серия: ${dotStreak}`;
  }

  function hitLaserDot() {
    if (!dotGameActive) return;
    dotStreak++;
    updateDotStatus();
    S.dotCaught++;
    S.dotBestStreak = Math.max(S.dotBestStreak, dotStreak);

    let mult = 1 + dotStreak * 0.25;
    if (hasUpg("u_gold2")) mult *= 2;
    if (hasPerk(8)) mult *= 2;
    const reward = Math.round((18 + rawPassiveCps() * 2.5 + clickPowerBase() * 5) * mult);

    addPets(reward);
    const dotRect = $("laserDot").getBoundingClientRect();
    const arenaRect = $("catArena").getBoundingClientRect();
    floatText(`🎯 +${fmt(reward)} (×${dotStreak})`, dotRect.left - arenaRect.left + 20, dotRect.top - arenaRect.top, "var(--rose)");
    A.play("treat", 0.75);
    moveLaserDot();
    checkAchievements();
    queueSave();
  }

  function finishDotGame() {
    dotGameActive = false;
    dotCooldownUntil = performance.now() / 1000 + 35;
    if (document.activeElement === $("laserDot")) $("catWrap").focus({ preventScroll: true });
    $("laserDot").hidden = true;
    $("minigameHud").hidden = true;
    toast(`🔴 Раунд завершён! Поймано точек: ${dotStreak}`);
    say(`Фух! Перча поймал точку ${dotStreak} раз(а)! Отдохну чуть-чуть.`);
  }

  // Ability 3: Kitchen Watch Minigame (Round 5)
  const SNACK_POOL = [
    { id: "cupcake", ico: "🧁", mult: 1.0, trap: false, label: "Кексик!" },
    { id: "cupcake", ico: "🧁", mult: 1.0, trap: false, label: "Кексик!" },
    { id: "ice",     ico: "🍦", mult: 2.2, trap: false, label: "Эскимо!" },
    { id: "octo",    ico: "🐙", mult: 1.4, trap: false, timeBonus: 2, label: "Осьминог +2с!" },
    { id: "slipper", ico: "🩴", mult: 0,   trap: true,  label: "Тапок!" }
  ];

  function snackComboMult(c) {
    if (c >= 8) return 5;
    if (c >= 4) return 3;
    if (c >= 2) return 2;
    return 1;
  }

  function startSnackGame() {
    if (!S || snackGameActive || dotGameActive) return;
    const now = performance.now() / 1000;
    if (now < snackCooldownUntil) return;

    A.init();
    snackGameActive = true;
    snackCombo = 0;
    snackMaxCombo = 0;
    snackHits = 0;
    snackLoot = 0;
    snackGameUntil = now + 15;
    snackNextSpawnAt = now;
    snackItems = [];
    $("snackField").innerHTML = "";
    $("snackField").hidden = false;
    $("snackResultCard").hidden = true;
    $("minigameHud").hidden = false;
    spawnSnackItem(now);
    spawnSnackItem(now);
    say("🧁 Кухонный дозор! Лови кексики, эскимо и осьминога, но не трогай тапок!");
    A.play("treat", 0.75);
  }

  function spawnSnackItem(now) {
    const field = $("snackField");
    if (!field || snackItems.length >= 6) return;
    const tpl = SNACK_POOL[Math.floor(Math.random() * SNACK_POOL.length)];
    const arena = $("catArena");
    const padX = 24;
    const maxW = Math.max(100, arena.clientWidth - padX * 2 - 52);
    const x = padX + Math.random() * maxW;
    const y = -36;
    const vy = 48 + Math.random() * 44;

    const el = document.createElement("button");
    el.type = "button";
    el.className = "snack-target " + (tpl.trap ? "is-trap" : "is-treat");
    el.textContent = tpl.ico;
    el.setAttribute("aria-label", tpl.label);
    el.style.left = x + "px";
    el.style.top = y + "px";

    const item = { el, tpl, x, y, vy, alive: true, born: now };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hitSnackItem(item);
    });
    el.addEventListener("keydown", (e) => {
      if ((e.code === "Space" || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        hitSnackItem(item);
      }
    });
    field.appendChild(el);
    snackItems.push(item);
  }

  function hitSnackItem(item) {
    if (!snackGameActive || !item.alive) return;
    item.alive = false;
    item.el.remove();

    if (item.tpl.trap) {
      snackCombo = 0;
      floatText("🩴 Ой, тапок! Комбо сброшено", item.x, Math.max(24, item.y), "var(--rose)");
      say("😿 Ай! Перча наткнулся на тапок — комбо сброшено!");
      A.playBonk();
      return;
    }

    snackCombo += item.tpl.ico === "🍦" ? 2 : 1;
    snackMaxCombo = Math.max(snackMaxCombo, snackCombo);
    snackHits++;
    S.snackCaught = (S.snackCaught || 0) + 1;
    S.snackBestCombo = Math.max(S.snackBestCombo || 0, snackCombo);

    if (item.tpl.timeBonus) {
      snackGameUntil += item.tpl.timeBonus;
    }

    const cm = snackComboMult(snackCombo);
    const perkMult = hasPerk(8) ? 2 : 1;
    const gain = Math.max(18, Math.round((16 + rawPassiveCps() * 2.4 + clickPowerBase() * 4.5) * cm * item.tpl.mult * perkMult));
    snackLoot += gain;
    addPets(gain);
    floatText(`${item.tpl.ico} +${fmt(gain)} (×${cm})`, item.x, Math.max(24, item.y), "var(--gold)");
    A.playSnackCatch(item.tpl.ico);
  }

  function updateSnackField(dt, now) {
    if (!snackGameActive) return;
    const left = snackGameUntil - now;
    if (left <= 0) {
      finishSnackGame();
      return;
    }
    const maxH = $("catArena").clientHeight + 20;
    for (const item of snackItems) {
      if (!item.alive) continue;
      item.y += item.vy * dt;
      item.el.style.top = item.y.toFixed(1) + "px";
      if (item.y > maxH) {
        item.alive = false;
        item.el.remove();
      }
    }
    snackItems = snackItems.filter((it) => it.alive);
    if (now >= snackNextSpawnAt) {
      snackNextSpawnAt = now + 0.58 + Math.random() * 0.25;
      spawnSnackItem(now);
    }
    const cm = snackComboMult(snackCombo);
    const status = $("minigameStatus");
    const summary = `🧁 Кухонный дозор · Комбо ${snackCombo} (×${cm}) · +${fmt(snackLoot)} 🐾`;
    if (status.textContent !== summary) status.textContent = summary;
    $("minigameTimer").textContent = left.toFixed(1) + " с";
  }

  function finishSnackGame() {
    snackGameActive = false;
    snackCooldownUntil = performance.now() / 1000 + 42;
    snackItems.forEach((it) => it.el.remove());
    snackItems = [];
    $("snackField").innerHTML = "";
    $("snackField").hidden = true;
    $("minigameHud").hidden = true;

    let buffText = "";
    if (snackHits >= 6) {
      buff = { type: "frenzy", mult: 2.5, until: performance.now() / 1000 + 14, label: "🧁 Кураж кухни ×2.5" };
      buffText = " + бафф ×2.5 к доходу на 14с!";
    }
    const summary = `Поймано вкусняшек: ${snackHits} · Макс. комбо: ${snackMaxCombo} · Добыча: +${fmt(snackLoot)} 🐾${buffText}`;
    $("snackResBody").textContent = summary;
    $("snackResultCard").hidden = false;
    toast(`🧁 Дозор завершён: +${fmt(snackLoot)} 🐾`);
    say(`Перчик объелся на кухне: ${snackHits} вкусняшек!`);
    checkAchievements();
    refreshHud();
    dirty = true;
    queueSave();
  }

  // Golden Treat Events (Cookie Clicker style)
  function spawnGolden() {
    if (!S || $("goldenBtn").hidden === false) return;
    const arena = $("catArena");
    const btn = $("goldenBtn");
    const padX = 22;
    const padTop = 34;
    const w = Math.max(90, arena.clientWidth - padX * 2 - 62);
    const h = Math.max(90, arena.clientHeight - padTop - 22 - 62);
    btn.style.left = (padX + Math.random() * w) + "px";
    btn.style.top = (padTop + Math.random() * h) + "px";
    $("goldenIco").textContent = Math.random() < 0.5 ? "🍦" : "🌟";
    btn.hidden = false;
    $("stageAnnouncement").textContent = "На сцене золотая вкусняшка. Нажми E, чтобы поймать её.";

    const now = performance.now() / 1000;
    const stay = hasUpg("u_gold1") ? 14 : 10;
    goldenHideAt = now + stay;
    clearTimeout(goldenTimeout);
    goldenTimeout = setTimeout(hideGolden, stay * 1000);
  }

  function hideGolden() {
    if (document.activeElement === $("goldenBtn")) $("catWrap").focus({ preventScroll: true });
    $("goldenBtn").hidden = true;
    $("stageAnnouncement").textContent = "";
    clearTimeout(goldenTimeout);
  }

  function catchGolden() {
    if (!S || $("goldenBtn").hidden) return;
    const now = performance.now() / 1000;
    hideGolden();

    S.goldenCaught++;
    A.playGolden();
    say(pick(D.chatter.golden));

    const durMult = hasUpg("u_gold3") ? 1.35 : 1;
    const rewardMult = (hasUpg("u_gold1") ? 1.5 : 1) * (hasPerk(8) ? 2 : 1);
    const roll = Math.random();

    if (roll < 0.30) {
      const dur = Math.round(25 * durMult);
      buff = { type: "frenzy", mult: 7, until: now + dur, label: "⚡ Безумие ×7 пассив" };
      toast(`🌟 Золотой бафф: ×7 к пассиву на ${dur} с!`);
    } else if (roll < 0.56) {
      const dur = Math.round(12 * durMult);
      buff = { type: "click", mult: 77, until: now + dur, label: "🐾 Шквал лапок ×77 клик" };
      toast(`🐾 Шквал лапок: ×77 к клику на ${dur} с!`);
    } else if (roll < 0.78) {
      const dur = Math.round(20 * durMult);
      buff = { type: "discount", mult: 0.75, until: now + dur, label: "🏷️ Скидка -25% в магазине" };
      toast(`🏷️ Скидка -25% на всех помощников на ${dur} с!`);
    } else {
      const cash = Math.max(250, Math.round((rawPassiveCps() * 90 + clickPowerBase() * 60) * rewardMult));
      addPets(cash);
      floatAtCat(`🍦 +${fmt(cash)}`, "var(--gold)");
      toast(`🍦 Вкусный куш: +${fmt(cash)} лапок!`);
    }

    checkAchievements();
    renderAllTabs();
    queueSave();
  }

  // Rendering Shop / Upgrades / Achievements / Prestige
  function updateShopList(id, draft) {
    const list = $(id);
    if (list.innerHTML === draft.innerHTML) return;
    const active = document.activeElement;
    const key = list.contains(active) && active.dataset.shopKey;
    list.replaceChildren(...draft.childNodes);
    if (key) {
      const replacement = list.querySelector(`[data-shop-key="${key}"]:not(:disabled)`);
      (replacement || document.querySelector(`[data-tab="${activeTab}"]`))?.focus({ preventScroll: true });
    }
  }

  function renderBuildings() {
    const list = document.createElement("div");
    let lockedShown = 0;
    let hiddenLocked = 0;
    let nextHiddenBase = 0;

    for (const b of D.buildings) {
      const owned = bCount(b.id);
      const revealed = showAllBuildings || owned > 0 || S.runPets >= b.baseCost * 0.45;
      if (!revealed) {
        if (lockedShown < 2) {
          lockedShown++;
        } else {
          if (hiddenLocked === 0) nextHiddenBase = b.baseCost;
          hiddenLocked++;
          continue;
        }
      }

      const bulk = calcBulkPrice(b, buyQty);
      const unitCps = buildingUnitCps(b);
      const row = document.createElement("div");
      row.className = "item-row" + (S.pets >= bulk.price && owned < b.max ? " can-buy" : "");
      row.id = "bld-" + b.id;

      const ico = document.createElement("div");
      ico.className = "item-ico";
      ico.textContent = b.ico;

      const info = document.createElement("div");
      info.className = "item-info";
      const title = document.createElement("div");
      title.className = "item-title";
      const nm = document.createElement("span");
      nm.textContent = b.name;
      const cnt = document.createElement("span");
      cnt.className = "item-count";
      cnt.textContent = owned ? `${owned} шт.` : "";
      title.append(nm, cnt);

      const desc = document.createElement("div");
      desc.className = "item-desc";
      desc.textContent = `+${fmt(unitCps, true)}/с за шт. · ${b.desc}`;
      info.append(title, desc);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buy-btn";
      btn.dataset.shopKey = b.id;
      if (owned >= b.max) {
        btn.textContent = "МАКС";
        btn.disabled = true;
      } else {
        btn.disabled = S.pets < bulk.price;
        const pSpan = document.createElement("span");
        pSpan.textContent = fmt(bulk.price) + " 🐾";
        btn.appendChild(pSpan);
        if (bulk.count > 1) {
          const sm = document.createElement("small");
          sm.textContent = `купить ×${bulk.count}`;
          btn.appendChild(sm);
        }
        btn.addEventListener("click", () => buyBuilding(b));
      }

      row.append(ico, info, btn);
      list.appendChild(row);
    }

    if (hiddenLocked > 0) {
      const teaser = document.createElement("button");
      teaser.type = "button";
      teaser.className = "shop-teaser-btn";
      teaser.dataset.shopKey = "shop-toggle";
      teaser.textContent = `🔒 Ещё ${hiddenLocked} тайных помощн. откроются по мере роста (ближайший с ${fmt(Math.ceil(nextHiddenBase * 0.45))} 🐾) · Раскрыть всё`;
      teaser.addEventListener("click", () => {
        showAllBuildings = true;
        A.playUiTick();
        renderBuildings();
      });
      list.appendChild(teaser);
    } else if (showAllBuildings) {
      const collapse = document.createElement("button");
      collapse.type = "button";
      collapse.className = "shop-teaser-btn";
      collapse.dataset.shopKey = "shop-toggle";
      collapse.textContent = "🔼 Скрыть далёких помощников (показывать по мере роста)";
      collapse.addEventListener("click", () => {
        showAllBuildings = false;
        A.playUiTick();
        renderBuildings();
      });
      list.appendChild(collapse);
    }
    updateShopList("buildingsList", list);
  }

  function buyBuilding(b) {
    const owned = bCount(b.id);
    if (owned >= b.max) return;
    const bulk = calcBulkPrice(b, buyQty);
    if (bulk.count <= 0 || S.pets < bulk.price) return;

    S.pets -= bulk.price;
    S.buildings[b.id] = owned + bulk.count;
    A.playBuy(bulk.price);
    squash.vel -= 2.2;
    say(`Куплено: ${b.ico} ${b.name} ×${bulk.count}!`);
    checkAchievements();
    renderAllTabs();
    refreshHud();
    queueSave();
    const row = $("bld-" + b.id);
    if (row) {
      row.classList.add("bought-flash");
      setTimeout(() => row.classList.remove("bought-flash"), 450);
    }
  }

  function isUpgradeUnlocked(u) {
    const r = u.req;
    if (!r) return true;
    if (r.type === "clicks") return S.clicks >= r.val;
    if (r.type === "totalPets") return S.totalPets >= r.val;
    if (r.type === "building") return bCount(r.key) >= r.val;
    if (r.type === "buildingsTotal") return totalBuildings() >= r.val;
    if (r.type === "sadUsed") return S.sadUsed >= r.val;
    if (r.type === "goldenCaught") return S.goldenCaught >= r.val;
    if (r.type === "dotCaught") return S.dotCaught >= r.val;
    return true;
  }

  function upgradeReqHint(u) {
    const r = u.req;
    if (!r) return "";
    if (r.type === "clicks") return `Откроется за ${r.val} кликов`;
    if (r.type === "totalPets") return `Откроется при ${fmt(r.val)} лапок за всё время`;
    if (r.type === "building") {
      const b = D.buildings.find((x) => x.id === r.key);
      return `Нужно ${r.val} шт. «${b ? b.name : r.key}»`;
    }
    if (r.type === "buildingsTotal") return `Нужно ${r.val} помощников всего`;
    if (r.type === "sadUsed") return `Используй «Грустную мину» ${r.val} раз(а)`;
    if (r.type === "goldenCaught") return `Поймай Золотую вкусняшку ${r.val} раз(а)`;
    if (r.type === "dotCaught") return `Поймай красную точку ${r.val} раз(а)`;
    return "Скоро откроется";
  }

  function renderUpgrades() {
    const list = document.createElement("div");
    let boughtCount = 0;
    let availToBuy = 0;

    const sorted = [...D.upgrades].sort((a, b) => {
      const ba = hasUpg(a.id) ? 2 : isUpgradeUnlocked(a) ? 0 : 1;
      const bb = hasUpg(b.id) ? 2 : isUpgradeUnlocked(b) ? 0 : 1;
      if (ba !== bb) return ba - bb;
      return a.cost - b.cost;
    });

    for (const u of sorted) {
      const bought = hasUpg(u.id);
      const unlocked = isUpgradeUnlocked(u);
      if (bought) boughtCount++;
      if (!bought && unlocked && S.pets >= u.cost) availToBuy++;

      const row = document.createElement("div");
      row.className = "item-row" + (!bought && unlocked && S.pets >= u.cost ? " can-buy" : "");

      const ico = document.createElement("div");
      ico.className = "item-ico";
      ico.textContent = unlocked || bought ? u.ico : "🔒";

      const info = document.createElement("div");
      info.className = "item-info";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = unlocked || bought ? u.name : "Секретный апгрейд";
      const desc = document.createElement("div");
      desc.className = "item-desc";
      desc.textContent = unlocked || bought ? u.desc : upgradeReqHint(u);
      info.append(title, desc);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buy-btn";
      btn.dataset.shopKey = u.id;
      if (bought) {
        btn.textContent = "КУПЛЕНО";
        btn.disabled = true;
      } else if (!unlocked) {
        btn.textContent = "ЗАКРЫТО";
        btn.disabled = true;
      } else {
        btn.textContent = fmt(u.cost) + " 🐾";
        btn.disabled = S.pets < u.cost;
        btn.addEventListener("click", () => buyUpgrade(u));
      }

      row.append(ico, info, btn);
      list.appendChild(row);
    }

    updateShopList("upgradesList", list);
    $("upgSummary").textContent = `Куплено ${boughtCount}/${D.upgrades.length}`;
    const badge = $("upgAvailBadge");
    badge.hidden = availToBuy === 0;
    badge.textContent = String(availToBuy);
  }

  function buyUpgrade(u) {
    if (hasUpg(u.id) || !isUpgradeUnlocked(u) || S.pets < u.cost) return;
    S.pets -= u.cost;
    S.upgrades[u.id] = true;
    A.playBuy(u.cost);
    say(`⚡ Апгрейд «${u.name}» активирован!`);
    checkAchievements();
    renderAllTabs();
    refreshHud();
    queueSave();
  }

  function renderAchievements() {
    const grid = $("achList");
    grid.innerHTML = "";
    const unlockedSet = new Set(S.achievements || []);
    for (const a of D.achievements) {
      const ok = unlockedSet.has(a.id);
      const card = document.createElement("div");
      card.className = "ach-card" + (ok ? " unlocked" : "");
      const ico = document.createElement("div");
      ico.className = "ach-ico";
      ico.textContent = ok ? a.ico : "🔒";
      const box = document.createElement("div");
      const nm = document.createElement("div");
      nm.className = "ach-name";
      nm.textContent = a.name;
      const ds = document.createElement("div");
      ds.className = "ach-desc";
      ds.textContent = a.desc;
      box.append(nm, ds);
      card.append(ico, box);
      grid.appendChild(card);
    }
    $("achSummary").textContent = `${unlockedSet.size}/${D.achievements.length}`;
    $("achTabCount").textContent = `${unlockedSet.size}/${D.achievements.length}`;

    const stats = [
      { v: fmt(S.totalPets), l: "Всего лапок" },
      { v: fmt(S.clicks), l: "Кликов" },
      { v: String(S.bestCombo), l: "Лучшее комбо" },
      { v: String(S.goldenCaught), l: "Золотых вкусняшек" },
      { v: String(S.sadUsed), l: "Грустных мин" },
      { v: String(S.dotBestStreak), l: "Макс. серия точки" },
      { v: String(S.snackCaught || 0), l: "Вкусняшек в дозоре" },
      { v: String(S.snackBestCombo || 0), l: "Макс. комбо дозора" },
      { v: String(S.quizSolved || 0), l: "Решено задачек" }
    ];
    const sg = $("statsGrid");
    sg.innerHTML = "";
    for (const st of stats) {
      const el = document.createElement("div");
      el.className = "stat-box";
      const v = document.createElement("div");
      v.className = "stat-val";
      v.textContent = st.v;
      const l = document.createElement("div");
      l.className = "stat-lbl";
      l.textContent = st.l;
      el.append(v, l);
      sg.appendChild(el);
    }
  }

  function renderPerks() {
    const list = $("perksList");
    list.innerHTML = "";
    for (const pk of D.prestigePerks) {
      const active = S.lives >= pk.life;
      const row = document.createElement("div");
      row.className = "perk-row" + (active ? " active" : "");
      const ico = document.createElement("div");
      ico.className = "item-ico";
      ico.textContent = active ? pk.ico : "🔒";
      const info = document.createElement("div");
      info.className = "item-info";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = `Жизнь ${pk.life}: ${pk.name}`;
      const desc = document.createElement("div");
      desc.className = "item-desc";
      desc.textContent = pk.desc;
      info.append(title, desc);
      row.append(ico, info);
      list.appendChild(row);
    }
  }

  function renderAllTabs() {
    renderBuildings();
    renderUpgrades();
    renderAchievements();
    renderPerks();
  }

  // HUD refresh
  function refreshHud() {
    if (!S) return;
    const li = levelInfo(S.totalPets);
    const clickStr = `+${fmt(currentClickGain(false), true)} / клик`;
    const cpsStr = `+${fmt(effectiveCps(), true)} / сек`;
    const lvlStr = `Ур. ${li.idx + 1} · ${li.title}`;
    $("levelTitle").textContent = lvlStr;
    $("levelNums").textContent = li.next ? `${fmt(S.totalPets)} / ${fmt(li.next[0])}` : `${fmt(S.totalPets)} · МАКС`;
    $("levelBar").style.width = (li.ratio * 100).toFixed(1) + "%";

    $("clickPowerPill").textContent = clickStr;
    $("cpsPill").textContent = cpsStr;
    $("totalMultPill").textContent = `бонус ×${(Math.round(globalMult() * 100) / 100).toLocaleString("ru-RU")}`;

    const achPct = Math.round((achBonusMult() - 1) * 100);
    $("purrBonusLabel").textContent = `+${achPct}% к доходу`;
    $("purrBar").style.width = Math.min(100, (S.achievements.length / D.achievements.length) * 100).toFixed(1) + "%";

    const openedPhotos = D.photos.filter((p) => S.totalPets >= p.th).length;
    $("albumQuickCount").textContent = `${openedPhotos}/${D.photos.length}`;
    const nextPhoto = D.photos.find((p) => S.totalPets < p.th);
    $("photoGoalBtn").textContent = nextPhoto
      ? `📸 Следующее фото «${nextPhoto.t}» — осталось ${fmt(Math.ceil(nextPhoto.th - S.totalPets))} 🐾`
      : `👑 Все ${D.photos.length} фото Перчика открыты! Смотреть альбом →`;

    $("poseQuickBtn").classList.toggle("has-badge", !!S.albumNew);
    $("secretBtn").classList.toggle("has-badge", !!S.secretNew);

    // Prestige
    const lives = S.lives;
    const req = lives < 9 ? D.prestigeThresholds[lives] : D.prestigeThresholds[8];
    const ready = lives < 9 && S.runPets >= req;
    $("livesLabel").textContent = `👑 Жизнь ${lives}/9`;
    $("prestigeNums").textContent = lives >= 9 ? "9 / 9 · Финал!" : `${fmt(S.runPets)} / ${fmt(req)}`;
    $("prestigeBar").style.width = (lives >= 9 ? 100 : Math.min(100, (S.runPets / req) * 100)).toFixed(1) + "%";

    const pb = $("prestigeBtn");
    const ptb = $("prestigeTabBtn");
    pb.disabled = !ready;
    ptb.disabled = !ready;
    if (lives >= 9) {
      pb.textContent = "👑 Все 9 жизней и секретов открыты!";
      ptb.textContent = "👑 Максимум";
    } else if (ready) {
      pb.textContent = `🌟 Новая жизнь №${lives + 1} → Открыть видео №${lives + 1}!`;
      ptb.textContent = `🌟 Открыть жизнь №${lives + 1}`;
    } else {
      pb.textContent = `🔒 Накопи ${fmt(req)} за забег → Видео №${lives + 1}`;
      ptb.textContent = `🔒 Нужно ${fmt(req)}`;
    }

    // Player & Birthday UI
    $("playerAvatar").textContent = S.avatar || "🐱";
    $("playerName").textContent = S.name || "Гость";
    const isHero = !!S.isBirthdayHero;
    $("playerChip").classList.toggle("is-hero", isHero);
    $("bdayCrown").hidden = !isHero;
    renderStageLook();
    syncGrowthState(true);
    const gifts = D.partyGifts || [];
    const openedG = Array.isArray(S.openedGifts) ? S.openedGifts : [];
    const readyG = gifts.some((g) => S.totalPets >= g.th && !openedG.includes(g.id));
    $("giftsCountBadge").textContent = `${openedG.length}/${gifts.length}`;
    $("openPartyBtn").classList.toggle("has-badge", readyG);

    const soundBtn = $("soundBtn");
    const soundLabel = S.sound ? "Выключить звук" : "Включить звук";
    const soundIcon = S.sound ? "🔊" : "🔇";
    if (soundBtn.textContent !== soundIcon) soundBtn.textContent = soundIcon;
    if (soundBtn.title !== soundLabel) soundBtn.title = soundLabel;
    if (soundBtn.getAttribute("aria-pressed") !== String(!!S.sound)) {
      soundBtn.setAttribute("aria-pressed", String(!!S.sound));
    }
  }

  const PROP_SLOTS = [
    { id: "bowl",     pos: "left:6px;bottom:6px;" },
    { id: "blanket",  pos: "right:6px;bottom:6px;" },
    { id: "octopus",  pos: "left:6px;top:6px;" },
    { id: "box",      pos: "right:6px;top:6px;" },
    { id: "laser",    pos: "left:6px;top:46%;" },
    { id: "feeder",   pos: "right:6px;top:46%;" },
    { id: "muffin",   pos: "left:14%;bottom:6px;" },
    { id: "popsicle", pos: "right:14%;bottom:6px;" }
  ];

  function renderStageLook() {
    if (!S) return;
    const arena = $("catArena");
    for (const r of (D.rooms || [])) {
      arena.classList.toggle("room-" + r.id, (S.room || "cozy") === r.id);
    }

    const layer = $("catAccLayer");
    layer.innerHTML = "";
    const acc = (D.accessories || []).find((a) => a.id === S.accessory);
    if (acc && acc.visual) {
      const span = document.createElement("span");
      span.className = "acc-item pos-" + (acc.pos || "top");
      span.textContent = acc.visual;
      layer.appendChild(span);
    }

    const props = $("cornerProps");
    props.innerHTML = "";
    for (const slot of PROP_SLOTS) {
      const cnt = bCount(slot.id);
      if (cnt <= 0) continue;
      const b = D.buildings.find((x) => x.id === slot.id);
      if (!b) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "prop-badge";
      btn.style.cssText = slot.pos;
      btn.title = `${b.name} (${cnt} шт.) — нажми!`;
      btn.textContent = b.ico;
      const num = document.createElement("span");
      num.textContent = `×${cnt}`;
      btn.appendChild(num);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        A.play("treat", 0.55);
        say(`${b.ico} ${b.name} (×${cnt}): Перчик проверяет своё хозяйство!`);
      });
      props.appendChild(btn);
    }
  }

  function openWardrobeModal() {
    if (!S) return;
    if (!Array.isArray(S.unlockedAcc)) S.unlockedAcc = ["none", "partyhat"];
    if (!Array.isArray(S.unlockedRooms)) S.unlockedRooms = ["cozy", "birthday"];

    const ag = $("accGrid");
    ag.innerHTML = "";
    for (const a of (D.accessories || [])) {
      const owned = S.unlockedAcc.includes(a.id);
      const eq = S.accessory === a.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "ward-card" + (eq ? " equipped" : "");
      const wi = document.createElement("span"); wi.className = "w-ico"; wi.textContent = a.ico;
      const wn = document.createElement("span"); wn.className = "w-name"; wn.textContent = a.name;
      const wd = document.createElement("span"); wd.className = "w-desc"; wd.textContent = a.desc;
      const c = document.createElement("span");
      c.className = "w-cost";
      c.textContent = eq ? "✅ Надето" : owned ? "Надеть" : `${fmt(a.cost)} 🐾`;
      card.append(wi, wn, wd, c);
      card.addEventListener("click", () => {
        if (!owned) {
          if (S.pets < a.cost) { toast("Не хватает лапок для покупки образа 🐾"); return; }
          S.pets -= a.cost;
          S.unlockedAcc.push(a.id);
          A.playBuy(a.cost);
        } else {
          A.playUiTick();
        }
        S.accessory = a.id;
        say(`👒 Новый образ Перчика: «${a.name}»!`);
        renderStageLook();
        openWardrobeModal();
        refreshHud();
        dirty = true;
        queueSave();
      });
      ag.appendChild(card);
    }

    const rg = $("roomGrid");
    rg.innerHTML = "";
    for (const r of (D.rooms || [])) {
      const owned = S.unlockedRooms.includes(r.id);
      const eq = (S.room || "cozy") === r.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "ward-card" + (eq ? " equipped" : "");
      const wi = document.createElement("span"); wi.className = "w-ico"; wi.textContent = r.ico;
      const wn = document.createElement("span"); wn.className = "w-name"; wn.textContent = r.name;
      const wd = document.createElement("span"); wd.className = "w-desc"; wd.textContent = r.desc;
      const c = document.createElement("span");
      c.className = "w-cost";
      c.textContent = eq ? "✅ Выбрано" : owned ? "Выбрать" : `${fmt(r.cost)} 🐾`;
      card.append(wi, wn, wd, c);
      card.addEventListener("click", () => {
        if (!owned) {
          if (S.pets < r.cost) { toast("Не хватает лапок на комнату 🐾"); return; }
          S.pets -= r.cost;
          S.unlockedRooms.push(r.id);
          A.playBuy(r.cost);
        } else {
          A.playUiTick();
        }
        S.room = r.id;
        say(`🏠 Комната: «${r.name}»! Перчик осваивается.`);
        renderStageLook();
        openWardrobeModal();
        refreshHud();
        dirty = true;
        queueSave();
      });
      rg.appendChild(card);
    }
    openModal("wardrobeOverlay");
  }

  // Interactive Dialogues & Birthday Events (Round 3 + Round 7 modal UX fix)
  function updateTalkBtn(now) {
    if (!S) return;
    const btn = $("talkBtn");
    if (!btn) return;
    const eventWaiting = now >= dlgReadyAt && $("dialogueOverlay").hidden;
    btn.classList.toggle("has-event", eventWaiting);
  }

  function openDialogue(specific) {
    if (!S || !D.dialogues || !D.dialogues.length) return;
    if (!Array.isArray(S.seenDialogues)) S.seenDialogues = [];
    let dlg = specific;
    if (!dlg) {
      const unseen = D.dialogues.filter((d) => !S.seenDialogues.includes(d.id) && (!activeDlg || d.id !== activeDlg.id));
      const pool = unseen.length ? unseen : D.dialogues.filter((d) => !activeDlg || d.id !== activeDlg.id);
      const src = pool.length ? pool : D.dialogues;
      dlg = src[Math.floor(Math.random() * src.length)];
    }
    activeDlg = dlg;
    dlgResolved = false;

    const now = performance.now() / 1000;
    dlgReadyAt = now + 28 + Math.random() * 14;
    $("talkBtn").classList.remove("has-event");

    $("dlgProgressCount").textContent = `${S.seenDialogues.length}/${D.dialogues.length}`;
    $("dlgCatImg").src = $("catImg").getAttribute("src") || "assets/photos/perchik_hero.jpg";
    $("dlgTag").textContent = dlg.tag;
    $("dlgPrompt").textContent = dlg.prompt;
    const res = $("dlgResult");
    res.hidden = true;
    res.textContent = "";

    const optsEl = $("dlgOpts");
    optsEl.innerHTML = "";
    dlg.opts.forEach((opt, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dlg-opt-btn";
      b.textContent = opt.txt;
      b.addEventListener("click", () => chooseDialogueOption(idx, b));
      optsEl.appendChild(b);
    });

    openModal("dialogueOverlay");
    $("dlgPrompt").focus({ preventScroll: true });
    A.playTalk();
    updateTalkBtn(now);
  }

  function chooseDialogueOption(idx, btnEl) {
    if (!S || !activeDlg || dlgResolved) return;
    const opt = activeDlg.opts[idx];
    if (!opt) return;
    dlgResolved = true;
    const now = performance.now() / 1000;

    $("dlgOpts").querySelectorAll(".dlg-opt-btn").forEach((b) => {
      b.disabled = true;
      if (b === btnEl) b.style.borderColor = "var(--sage)";
    });

    let fxLabel = "";
    if (opt.fx === "paws") {
      const gain = Math.max(45, Math.round((rawPassiveCps() * 20 + clickPowerBase() * 14) * (opt.val || 1)));
      addPets(gain, false);
      floatAtCat(`+${fmt(gain)} 🐾`, true);
      fxLabel = `+${fmt(gain)} 🐾`;
    } else if (opt.fx === "cooldown") {
      sadCooldownUntil = 0;
      dotCooldownUntil = 0;
      const bonus = Math.max(25, Math.round(clickPowerBase() * 8));
      addPets(bonus, false);
      fxLabel = `Способности готовы +${fmt(bonus)} 🐾`;
    } else if (opt.fx === "frenzy") {
      const mult = opt.val || 3;
      buff = { type: "frenzy", mult, until: now + 18, label: `💬 Диалог ×${mult}` };
      fxLabel = `Доход ×${mult} на 18с`;
    } else if (opt.fx === "clickBuff") {
      const mult = opt.val || 8;
      buff = { type: "click", mult, until: now + 14, label: `💬 Супер-клик ×${mult}` };
      fxLabel = `Клики ×${mult} на 14с`;
    } else if (opt.fx === "zoom") {
      energy = Math.min(100, energy + (opt.val || 60));
      if (energy >= 100 && now >= zoomiesCooldownUntil && now >= zoomiesUntil) {
        const dur = 10 + (hasPerk(6) ? 4 : 0);
        zoomiesUntil = now + dur;
        zoomiesCooldownUntil = zoomiesUntil + 12;
        A.playZoomies();
        fxLabel = "⚡ Тыгыдык запущен!";
      } else {
        fxLabel = `⚡ Заряд Тыгыдыка +${Math.round(opt.val || 60)}%`;
      }
    }

    const firstTime = !S.seenDialogues.includes(activeDlg.id);
    if (firstTime) {
      S.seenDialogues.push(activeDlg.id);
      if (S.seenDialogues.length === D.dialogues.length) {
        toast("🎉 Открыты все 12 историй Перчика!");
        launchConfetti(80);
      }
    }

    const res = $("dlgResult");
    res.textContent = `${opt.reply} (${fxLabel})`;
    res.hidden = false;
    $("dlgProgressCount").textContent = `${S.seenDialogues.length}/${D.dialogues.length}`;
    $("dlgNextBtn").focus();
    say(opt.reply);
    A.playPurr();
    checkAchievements();
    refreshHud();
    dirty = true;
    queueSave();
  }

  function closeDialogue() {
    closeModal("dialogueOverlay");
    activeDlg = null;
    dlgResolved = false;
    updateTalkBtn(performance.now() / 1000);
  }

  // Perchik Growth (matures within run, turns back into kitten on Prestige)
  function currentGrowthStage() {
    const stages = D.growthStages || [];
    if (!stages.length) return { idx: 0, st: { ico: "🍼", name: "Котёнок", age: "2 мес.", scale: 0.85, cls: "age-1", msg: "" } };
    const lives = Math.min(8, S?.lives || 0);
    const req = D.prestigeThresholds[lives] || 16000;
    const run = S?.runPets || 0;
    let idx = 0;
    for (let i = 0; i < stages.length; i++) {
      if (run >= req * stages[i].ratio) idx = i;
    }
    return { idx, st: stages[idx] };
  }

  function syncGrowthState(announce = true) {
    if (!S || !D.growthStages) return;
    const { idx, st } = currentGrowthStage();
    const wrap = $("catWrap");
    for (const s of D.growthStages) wrap.classList.toggle(s.cls, s.cls === st.cls);

    const chip = $("ageChip");
    if (chip) {
      chip.textContent = `${st.ico} ${st.name} (${st.age}) · ${idx + 1}/${D.growthStages.length}`;
      chip.classList.toggle("age-5", st.cls === "age-5");
    }

    if (announce && lastAgeIdx >= 0 && idx > lastAgeIdx) {
      A.playGiftOpen();
      launchConfetti(50);
      toast(`${st.ico} Перчик подрос: ${st.name}!`);
      say(st.msg);
    }
    lastAgeIdx = idx;
  }

  // Grade-3 Smart Quiz (Math generator + World, Russian, Logic/Encyclopedia)
  function uniqueDistractors(correct, spread) {
    const set = new Set([correct]);
    while (set.size < 4) {
      const delta = Math.max(1, Math.round((Math.random() - 0.5) * spread * 2));
      const cand = Math.max(1, correct + (Math.random() < 0.5 ? delta : -delta));
      if (cand !== correct) set.add(cand);
    }
    const arr = [...set];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return { opts: arr.map(String), ans: arr.indexOf(String(correct)) };
  }

  function makeMathQuizItem() {
    const mode = Math.floor(Math.random() * 4);
    if (mode === 0) {
      const a = 4 + Math.floor(Math.random() * 6);
      const b = 6 + Math.floor(Math.random() * 4);
      const ans = a * b;
      const d = uniqueDistractors(ans, 12);
      return {
        cat: "🔢 Математика (3 класс)",
        q: `Перчик поймал ${a} короб. по ${b} вкусняшек в каждой. Сколько всего вкусняшек?`,
        opts: d.opts, ans: d.ans,
        exp: `${a} × ${b} = ${ans}!`
      };
    }
    if (mode === 1) {
      const b = 4 + Math.floor(Math.random() * 6);
      const q = 4 + Math.floor(Math.random() * 6);
      const a = b * q;
      const d = uniqueDistractors(q, 5);
      return {
        cat: "🔢 Математика (3 класс)",
        q: `Реши пример: ${a} : ${b} = ?`,
        opts: d.opts, ans: d.ans,
        exp: `${a} : ${b} = ${q}, потому что ${b} × ${q} = ${a}!`
      };
    }
    if (mode === 2) {
      const w = 4 + Math.floor(Math.random() * 5);
      const h = 3 + Math.floor(Math.random() * 6);
      const ans = 2 * (w + h);
      const d = uniqueDistractors(ans, 8);
      return {
        cat: "🔢 Математика (3 класс)",
        q: `Коврик Перчика — прямоугольник со сторонами ${w} см и ${h} см. Найди его периметр!`,
        opts: d.opts.map((x) => x + " см"), ans: d.ans,
        exp: `Периметр = (${w} + ${h}) × 2 = ${ans} см!`
      };
    }
    const a = 12 + Math.floor(Math.random() * 25);
    const b = 3 + Math.floor(Math.random() * 7);
    const c = 2 + Math.floor(Math.random() * 6);
    const ans = a + b * c;
    const d = uniqueDistractors(ans, 14);
    return {
      cat: "🔢 Математика (3 класс)",
      q: `Не забудь про порядок действий! Сколько будет: ${a} + ${b} × ${c} ?`,
      opts: d.opts, ans: d.ans,
      exp: `Сначала умножение (${b} × ${c} = ${b * c}), затем сложение (${a} + ${b * c} = ${ans})!`
    };
  }

  function pickQuizItem() {
    const bank = D.quizBank || [];
    if (!bank.length || Math.random() < 0.34) return makeMathQuizItem();
    if (usedQuizIdxs.size >= bank.length) usedQuizIdxs.clear();
    const avail = [];
    for (let i = 0; i < bank.length; i++) if (!usedQuizIdxs.has(i)) avail.push(i);
    const idx = avail[Math.floor(Math.random() * avail.length)];
    usedQuizIdxs.add(idx);
    return bank[idx];
  }

  function openQuizModal() {
    if (!S) return;
    currentQuiz = pickQuizItem();
    quizAnswered = false;

    $("quizSolvedBadge").textContent = `Решено: ${S.quizSolved || 0}`;
    $("quizStreakBadge").textContent = `Серия: ${S.quizStreak || 0}`;
    $("quizCatTag").textContent = currentQuiz.cat;
    $("quizQuestion").textContent = currentQuiz.q;

    const res = $("quizResult");
    res.hidden = true;
    res.classList.remove("is-wrong");
    res.textContent = "";

    const optsEl = $("quizOpts");
    optsEl.innerHTML = "";
    currentQuiz.opts.forEach((txt, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-opt-btn";
      btn.textContent = txt;
      btn.addEventListener("click", () => answerQuiz(i, btn));
      optsEl.appendChild(btn);
    });

    openModal("quizOverlay");
    $("quizQuestion").focus({ preventScroll: true });
    A.playTalk();
  }

  function answerQuiz(idx, btnEl) {
    if (!S || !currentQuiz || quizAnswered) return;
    quizAnswered = true;
    const now = performance.now() / 1000;
    const btns = [...$("quizOpts").querySelectorAll(".quiz-opt-btn")];
    btns.forEach((b, i) => {
      b.disabled = true;
      if (i === currentQuiz.ans) b.classList.add("is-right");
    });

    const res = $("quizResult");
    res.hidden = false;
    if (idx === currentQuiz.ans) {
      S.quizSolved = (S.quizSolved || 0) + 1;
      S.quizStreak = (S.quizStreak || 0) + 1;
      res.classList.remove("is-wrong");

      let bonusTxt = "";
      if (now >= quizRewardCdUntil) {
        quizRewardCdUntil = now + 18;
        const gain = Math.max(40, Math.round((rawPassiveCps() * 18 + clickPowerBase() * 14) * (1 + Math.min(1, S.quizStreak * 0.1))));
        addPets(gain, false);
        buff = { type: "frenzy", mult: 2.5, until: now + 16, label: "🧠 Умник ×2.5" };
        bonusTxt = ` +${fmt(gain)} 🐾 и бафф ×2.5!`;
      } else {
        const small = Math.max(10, Math.round(clickPowerBase() * 4));
        addPets(small, false);
        bonusTxt = ` +${fmt(small)} 🐾`;
      }
      A.playGiftOpen();
      say("Мрр-браво! Настоящий умник!");
      res.textContent = `✅ Верно! ${currentQuiz.exp}${bonusTxt}`;
    } else {
      btnEl.classList.add("is-wrong");
      S.quizStreak = 0;
      res.classList.add("is-wrong");
      A.playBonk();
      say("Ничего страшного, Перчик тоже сначала не всё знал!");
      res.textContent = `💡 Ответ: «${currentQuiz.opts[currentQuiz.ans]}». ${currentQuiz.exp}`;
    }

    $("quizSolvedBadge").textContent = `Решено: ${S.quizSolved || 0}`;
    $("quizStreakBadge").textContent = `Серия: ${S.quizStreak || 0}`;
    $("quizNextBtn").focus();
    checkAchievements();
    refreshHud();
    dirty = true;
    queueSave();
  }

  // Birthday Cake & 5 Party Gifts (Round 4 + Round 7 per-candle progression fix)
  const CANDLE_CD_MS = 75000;
  let candleLit = [true, true, true];

  function candlesReadyToBlow() {
    if (!S) return false;
    return Date.now() - (Number(S.lastCandleAt) || 0) >= CANDLE_CD_MS;
  }

  function renderCake() {
    const ready = candlesReadyToBlow();
    if (ready && candleLit.every((x) => !x)) {
      candleLit = [true, true, true];
    }
    const cdLeft = Math.max(0, Math.ceil((CANDLE_CD_MS - (Date.now() - (Number(S.lastCandleAt) || 0))) / 1000));
    const litLeft = candleLit.filter(Boolean).length;
    const hadCandleFocus = $("cakeStage").contains(document.activeElement);
    $("cakeCandles").querySelectorAll(".candle-btn").forEach((btn, i) => {
      const lit = ready && candleLit[i];
      btn.classList.toggle("is-lit", lit);
      btn.setAttribute("aria-pressed", String(!lit));
      btn.disabled = !lit;
    });
    const blowBtn = $("blowAllBtn");
    blowBtn.disabled = !ready;
    const nextLabel = ready ? `💨 Задуть свечу (${litLeft})` : `⏳ Новые свечи через ${cdLeft} с`;
    if (blowBtn.textContent !== nextLabel) blowBtn.textContent = nextLabel;
    const status = $("cakeStatus");
    const nextStatus = ready
      ? `Горят ${litLeft} из 3 свечей. Задуй все, чтобы получить ×3 к доходу на 20 секунд.`
      : "Все свечи задуты! Перчик празднует.";
    if (status.textContent !== nextStatus) status.textContent = nextStatus;
    if (hadCandleFocus && !canFocus(document.activeElement.closest("#cakeStage button"))) {
      (ready ? blowBtn : status).focus({ preventScroll: true });
    }
  }

  function renderBirthdayModal() {
    if (!S) return;
    renderCake();

    if (!Array.isArray(S.openedGifts)) S.openedGifts = [];
    const gifts = D.partyGifts || [];
    const totalPct = Math.round((giftBonusMult() - 1) * 100);
    $("giftsTrackTitle").textContent = `🎁 Подарки от Перчика (${S.openedGifts.length}/${gifts.length})`;
    $("giftsBonusLabel").textContent = `Бонус: +${totalPct}% к доходу навсегда`;

    const grid = $("giftsGrid");
    const hadGiftFocus = grid.contains(document.activeElement);
    grid.innerHTML = "";
    for (const g of gifts) {
      const opened = S.openedGifts.includes(g.id);
      const canOpen = !opened && S.totalPets >= g.th;
      const card = document.createElement("div");
      card.className = "gift-card" + (opened ? " is-opened" : canOpen ? " is-ready" : "");

      const head = document.createElement("div");
      head.className = "gift-head";
      const nm = document.createElement("span");
      nm.textContent = `${g.ico} ${g.name}`;
      const st = document.createElement("span");
      st.textContent = opened ? "✅ Открыто" : canOpen ? "✨ Готово!" : `🔒 ${fmt(g.th)} 🐾`;
      head.append(nm, st);

      const desc = document.createElement("div");
      desc.className = opened ? "gift-wish" : "gift-desc";
      desc.textContent = opened ? g.wish : `${g.title} · Награда: ${g.rewardLabel}`;

      card.append(head, desc);

      if (!opened) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gift-action-btn";
        btn.disabled = !canOpen;
        btn.textContent = canOpen ? "🎁 Распаковать подарок!" : `Нужно ещё ${fmt(Math.ceil(g.th - S.totalPets))} 🐾`;
        btn.addEventListener("click", () => openPartyGift(g.id));
        card.appendChild(btn);
      } else {
        const rw = document.createElement("div");
        rw.className = "gift-desc";
        rw.textContent = `🎁 Получено: ${g.rewardLabel}`;
        card.appendChild(rw);
      }
      grid.appendChild(card);
    }

    const allDone = gifts.length > 0 && S.openedGifts.length >= gifts.length;
    const cert = $("ownerCert");
    cert.hidden = !allDone;
    if (allDone) {
      $("certHolderTitle").textContent = `${S.name} — лучший друг Перчика`;
      $("certSubText").textContent = S.isBirthdayHero ? "Все пять подарков распакованы. С днём рождения!" : "Все пять подарков распакованы.";
    }
    if (hadGiftFocus) {
      const next = grid.querySelector(".gift-action-btn:not(:disabled)") || (allDone ? cert : $("giftsTrackTitle"));
      next.focus();
    }
  }

  function finishCandleBlow() {
    if (!S) return;
    S.lastCandleAt = Date.now();
    S.candleBlows = (S.candleBlows || 0) + 1;
    candleLit = [false, false, false];
    const now = performance.now() / 1000;
    buff = { type: "frenzy", mult: 3, until: now + 20, label: "🎂 Праздничный кураж ×3" };
    const bonus = Math.max(15, Math.round(rawPassiveCps() * 8 + clickPowerBase() * 6));
    addPets(bonus, false);
    A.playGolden();
    launchConfetti(90);
    say(`🎂 Все 3 свечи задуты! Бафф ×3 к доходу на 20с + ${fmt(bonus)} 🐾!`);
    toast(`🕯️ Все свечи задуты! Доход ×3 на 20с (+${fmt(bonus)} 🐾)`);
    renderBirthdayModal();
    refreshHud();
    dirty = true;
    queueSave();
  }

  function blowNextCandle() {
    if (!S || !candlesReadyToBlow()) return;
    const idx = candleLit.findIndex(Boolean);
    if (idx >= 0) blowCandle(idx);
  }

  function blowCandle(idx) {
    if (!S || !candlesReadyToBlow() || !candleLit[idx]) return;
    candleLit[idx] = false;
    A.playCandleBlow();
    if (candleLit.every((x) => !x)) {
      finishCandleBlow();
    } else {
      say(`💨 Свеча №${idx + 1} задута! Осталось: ${candleLit.filter(Boolean).length}`);
      renderCake();
    }
  }

  function openPartyGift(giftId) {
    if (!S || !D.partyGifts) return;
    const g = D.partyGifts.find((x) => x.id === giftId);
    if (!g || S.totalPets < g.th) return;
    if (!Array.isArray(S.openedGifts)) S.openedGifts = [];
    if (S.openedGifts.includes(g.id)) return;
    S.openedGifts.push(g.id);

    const giftPaws = { g_start: 60, g_cupcake: 180, g_octopus: 650, g_barber: 2000, g_cert: 5000 }[g.id] || 100;
    addPets(giftPaws, false);
    A.playGiftOpen();
    launchConfetti(85);
    say(g.wish);
    toast(`${g.ico} Распаковано: ${g.title} (+${fmt(giftPaws)} 🐾, +${g.bonusPct}% навечно)`);
    renderBirthdayModal();
    renderAllTabs();
    refreshHud();
    dirty = true;
    queueSave();
  }

  function openPartyModal() {
    renderBirthdayModal();
    openModal("birthdayOverlay");
    launchConfetti(60);
  }

  // Prestige flow
  function openPrestigeModal() {
    if (!S || S.lives >= 9) return;
    const req = D.prestigeThresholds[S.lives];
    if (S.runPets < req) return;
    const nextLife = S.lives + 1;
    const sec = D.secrets[nextLife - 1];
    const perk = D.prestigePerks[nextLife - 1];
    $("prestigeModalTitle").textContent = `👑 Новая жизнь №${nextLife} из 9`;
    $("prestigeRewardPreview").textContent = `🎬 Видео: «${sec.t}» + Перк «${perk.name}»`;
    openModal("prestigeOverlay");
  }

  function performPrestige() {
    if (!S || S.lives >= 9) return;
    const req = D.prestigeThresholds[S.lives];
    if (S.runPets < req) return;

    S.lives++;
    S.pets = hasPerk(1) ? 250 : 0;
    S.runPets = S.pets;
    S.buildings = {};
    S.upgrades = {};
    S.secretNew = true;
    shownScore = S.pets;

    if (dotGameActive) finishDotGame();
    if (snackGameActive) finishSnackGame();
    combo = 0;
    energy = 0;
    zoomiesUntil = 0;
    buff = null;
    sadPoseUntil = 0;
    sadCooldownUntil = 0;
    dotCooldownUntil = 0;
    snackCooldownUntil = 0;
    lastAgeIdx = 0;

    closeModal("prestigeOverlay");
    A.play("levelup", 0.85);
    launchConfetti(100);
    syncGrowthState(false);
    checkAchievements();
    renderAllTabs();
    refreshHud();
    dirty = true;
    saveNow();

    const sec = D.secrets[S.lives - 1];
    say(`👑 Жизнь №${S.lives}! Перчик снова стал маленьким котёнком 🍼, а секрет «${sec.t}» открыт!`);
    openSecretOverlay();
    openSecretVideo(S.lives - 1);
  }

  // Albums
  function openAlbumOverlay() {
    if (!S) return;
    S.albumNew = false;
    const grid = $("albumGrid");
    grid.innerHTML = "";
    let opened = 0;
    for (const ph of D.photos) {
      const isOpen = S.totalPets >= ph.th;
      if (isOpen) opened++;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "ph-card" + (isOpen ? "" : " locked") + (S.photo === ph.f ? " sel" : "");
      card.disabled = !isOpen;

      const wrap = document.createElement("span");
      wrap.className = "ph-thumb-wrap";
      const img = document.createElement("img");
      img.loading = "lazy";
      img.src = ph.f;
      img.alt = isOpen ? ph.t : "Закрытое фото";
      wrap.appendChild(img);

      if (!isOpen) {
        const lock = document.createElement("span");
        lock.className = "ph-lock";
        lock.textContent = `🔒 ${fmt(ph.th)} 🐾`;
        wrap.appendChild(lock);
      }
      const ttl = document.createElement("span");
      ttl.className = "ph-title";
      ttl.textContent = isOpen ? ph.t : "???";

      card.append(wrap, ttl);
      if (isOpen) {
        card.addEventListener("click", () => {
          S.photo = ph.f;
          say(`📸 Поза Перчика: «${ph.t}»!`);
          A.playUiTick();
          openAlbumOverlay();
          grid.querySelector(".sel")?.focus({ preventScroll: true });
          refreshHud();
          queueSave();
        });
      }
      grid.appendChild(card);
    }
    $("albumCount").textContent = `${opened}/${D.photos.length}`;
    $("albumProgressNote").textContent = `Накоплено за всё время: ${fmt(S.totalPets)} лапок. Кликни по любому открытому фото, чтобы закрепить позу на сцене.`;
    $("albumAutoBtn").classList.toggle("active", !S.photo);
    openModal("albumOverlay");
    refreshHud();
    queueSave();
  }

  function openSecretOverlay() {
    if (!S) return;
    S.secretNew = false;
    const grid = $("secretGrid");
    grid.innerHTML = "";
    D.secrets.forEach((sec, idx) => {
      const n = idx + 1;
      const isOpen = S.lives >= n;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "sec-card" + (isOpen ? "" : " locked") + (n === 9 ? " final" : "");
      card.disabled = !isOpen;

      const wrap = document.createElement("span");
      wrap.className = "sec-thumb-wrap";
      const img = document.createElement("img");
      img.loading = "lazy";
      img.src = sec.p;
      img.alt = isOpen ? sec.t : `Секрет №${n}`;
      wrap.appendChild(img);

      if (isOpen) {
        const pl = document.createElement("span");
        pl.className = "sec-play";
        pl.textContent = "▶";
        wrap.appendChild(pl);
      } else {
        const lk = document.createElement("span");
        lk.className = "ph-lock";
        lk.textContent = `🔒 Жизнь ${n}`;
        wrap.appendChild(lk);
      }

      const ttl = document.createElement("span");
      ttl.className = "ph-title";
      ttl.textContent = isOpen ? `${n}. ${sec.t}` : `Секрет №${n}`;
      card.append(wrap, ttl);

      if (isOpen) {
        card.addEventListener("click", () => openSecretVideo(idx));
      }
      grid.appendChild(card);
    });
    $("secretCount").textContent = `${S.lives}/9`;
    openModal("secretOverlay");
    refreshHud();
    queueSave();
  }

  function openSecretVideo(idx) {
    const sec = D.secrets[idx];
    if (!sec) return;
    const vid = $("secretVideo");
    vid.poster = sec.p;
    vid.src = sec.v;
    vid.muted = false;
    $("secretViewTitle").textContent = (idx === 8 ? "👑 " : "🎬 ") + sec.t;
    $("secretViewSub").textContent = sec.s;
    openModal("secretView");
    vid.play().catch(() => {
      vid.muted = true;
      vid.play().catch(() => {});
    });
  }

  function closeSecretVideo() {
    const vid = $("secretVideo");
    vid.pause();
    vid.removeAttribute("src");
    vid.load();
    closeModal("secretView");
  }

  // Leaderboard & Profile Switching
  function renderBoard() {
    const list = $("boardList");
    list.innerHTML = "";
    const entries = P.listAll().sort((a, b) => b.lives - a.lives || b.totalPets - a.totalPets);
    $("boardCount").textContent = String(entries.length);

    entries.forEach((e, i) => {
      const row = document.createElement("div");
      const isMe = e.id === P.activeId;
      row.className = "board-row" + (isMe ? " active-player" : "");

      const rank = document.createElement("span");
      rank.textContent = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : String(i + 1);

      const av = document.createElement("span");
      av.textContent = e.avatar;

      const nm = document.createElement("div");
      nm.style.minWidth = "0";
      const topLine = document.createElement("div");
      topLine.style.fontWeight = "700";
      topLine.textContent = e.name + (e.isBirthdayHero ? " 🎂" : "") + (e.hasPin ? " 🔒" : "") + (isMe ? " (ты)" : "");
      const subLine = document.createElement("div");
      subLine.style.fontSize = "12px";
      subLine.style.color = "var(--sub)";
      subLine.textContent = `👑 ${e.lives}/9 · 🏆 ${e.achievementsCount} · 🐾 ${fmt(e.totalPets)}`;
      nm.append(topLine, subLine);

      const act = document.createElement("button");
      act.type = "button";
      act.className = "btn-mini";
      act.textContent = isMe ? "Играешь" : "Войти";
      act.disabled = isMe;
      act.addEventListener("click", () => attemptSwitchProfile(e.id));

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-mini";
      del.textContent = "🗑";
      del.title = "Удалить профиль";
      del.disabled = entries.length <= 1;
      del.addEventListener("click", () => {
        if (entries.length <= 1) return;
        saveNow();
        P.deleteProfile(e.id);
        loadActiveProfileState();
        renderBoard();
      });

      row.append(rank, av, nm, act, del);
      list.appendChild(row);
    });
  }

  let pendingLoginId = null;
  let pendingBirthdayReveal = false;

  function enterProfile(revealGift = false) {
    while (modalStack.length) closeModal(modalStack.at(-1).overlay.id);
    loadActiveProfileState();
    $("catWrap").focus({ preventScroll: true });
    if (revealGift) openPartyModal();
  }

  function attemptSwitchProfile(id, revealGift = false) {
    saveNow();
    const res = P.loginProfile(id, "");
    if (res.ok) {
      enterProfile(revealGift);
      toast(`👋 Привет, ${S.name}!`);
      return;
    }
    if (res.error === "wrong_pin") {
      pendingLoginId = id;
      pendingBirthdayReveal = revealGift;
      $("pinCheckInput").value = "";
      $("pinCheckErr").hidden = true;
      openModal("pinOverlay");
    }
  }

  // Save & Offline
  let saveTimer = 0;
  let dirty = false;
  let saving = false;
  function saveNow() {
    if (!S || !dirty || saving) return;
    saving = true;
    try {
      clearTimeout(saveTimer);
      saveTimer = 0;
      dirty = false;
      S.lastCpsSnapshot = rawPassiveCps();
      P.saveState(S);
    } finally {
      saving = false;
    }
  }
  function queueSave() {
    dirty = true;
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      saveNow();
    }, 800);
  }

  function applyTheme(theme) {
    const dark = theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  }

  let loadedProfileId = null;

  function loadActiveProfileState() {
    const rec = P.getActive();
    if (!rec) return;
    if (rec.id !== loadedProfileId) {
      loadedProfileId = rec.id;
      candleLit = [true, true, true];
      hideGolden();
    }
    S = JSON.parse(JSON.stringify(rec.state));
    if (!S.buildings) S.buildings = {};
    if (!S.upgrades) S.upgrades = {};
    if (!Array.isArray(S.achievements)) S.achievements = [];
    if (!Array.isArray(S.seenDialogues)) S.seenDialogues = [];
    if (!Array.isArray(S.openedGifts)) S.openedGifts = [];
    S.candleBlows = Math.max(0, Math.floor(Number(S.candleBlows) || 0));
    S.lastCandleAt = Math.max(0, Number(S.lastCandleAt) || 0);
    S.snackCaught = Math.max(0, Math.floor(Number(S.snackCaught) || 0));
    S.snackBestCombo = Math.max(0, Math.floor(Number(S.snackBestCombo) || 0));
    S.quizSolved = Math.max(0, Math.floor(Number(S.quizSolved) || 0));
    S.quizStreak = Math.max(0, Math.floor(Number(S.quizStreak) || 0));
    lastAgeIdx = -1;
    S.lives = Math.min(9, Math.max(0, Math.floor(Number(S.lives) || 0)));
    S.pets = Math.max(0, Number(S.pets) || 0);
    S.totalPets = Math.max(S.pets, Number(S.totalPets) || 0);
    S.runPets = Math.max(0, Number(S.runPets) || 0);
    shownScore = S.pets;

    applyTheme(S.theme || "auto");
    S.sound = S.sound !== false;
    A.setEnabled(S.sound);

    // Offline gain up to 4h at 50% using persisted CPS snapshot
    const offlineCps = Math.min(Number(S.lastCpsSnapshot) || rawPassiveCps(), rawPassiveCps());
    if (S.t && offlineCps > 0) {
      const awaySec = (Date.now() - S.t) / 1000;
      if (awaySec > 60) {
        const gain = Math.floor(offlineCps * Math.min(awaySec, 14400) * 0.5);
        if (gain > 0) {
          addPets(gain, true);
          shownScore = S.pets;
          say(`Пока тебя не было, Перчик намял +${fmt(gain)} лапок! 🐾`);
          toast(`🌙 Оффлайн-доход: +${fmt(gain)} лапок`);
        }
      }
    }

    if (S.isBirthdayHero && !S.birthdayToastSeen) {
      S.birthdayToastSeen = true;
      launchConfetti(90);
      say("🐾 Погладь Перчика, чтобы заработать лапки и открыть первую коробку.");
      dirty = true;
      saveNow();
    }

    checkAchievements();
    renderAllTabs();
    refreshHud();
  }

  // Welcome Modal Logic
  let wAvatar = "🎂";
  let epAvatar = "🐱";

  function buildAvatarPicker(containerId, current, onPick) {
    const wrap = $(containerId);
    wrap.innerHTML = "";
    for (const ava of window.PERCHIK_AVATARS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ava-btn" + (ava === current ? " sel" : "");
      b.textContent = ava;
      b.addEventListener("click", () => {
        onPick(ava);
        buildAvatarPicker(containerId, ava, onPick);
        wrap.querySelector(".sel")?.focus({ preventScroll: true });
      });
      wrap.appendChild(b);
    }
  }

  function showWelcomeModal() {
    buildAvatarPicker("wAvatarPicker", wAvatar, (a) => { wAvatar = a; });
    const list = P.listAll();
    const box = $("existingProfilesBox");
    const chips = $("welcomeProfileChips");
    chips.innerHTML = "";
    if (list.length > 0) {
      box.hidden = false;
      for (const p of list) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "prof-chip";
        btn.textContent = `${p.avatar} ${p.name}${p.hasPin ? " 🔒" : ""} · ${fmt(p.totalPets)} 🐾`;
        btn.addEventListener("click", () => attemptSwitchProfile(p.id));
        chips.appendChild(btn);
      }
    } else {
      box.hidden = true;
    }
    $("wError").hidden = true;
    $("welcomeClose").hidden = !S;
    $("welcomeGuest").open = !!S;
    openModal("welcomeOverlay");
  }

  // Main Game Loop
  let lastT = performance.now();
  let lastAutoSave = 0;
  let lastUiRefresh = 0;
  let autoClickAcc = 0;

  function tick(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;
    const now = t / 1000;

    if (S) {
      // Passive CPS
      const cps = effectiveCps();
      if (cps > 0) {
        addPets(cps * dt, true);
      }
      if (now - lastAutoSave > 6 && dirty) {
        lastAutoSave = now;
        saveNow();
      }

      // Perk 4: Tail auto-clicker (+3 clicks/sec)
      if (hasPerk(4)) {
        autoClickAcc += 3 * dt;
        if (autoClickAcc >= 1) {
          const cnt = Math.floor(autoClickAcc);
          autoClickAcc -= cnt;
          addPets(currentClickGain(false) * cnt, true);
        }
      }

      // Buff expiry
      if (buff && now >= buff.until) {
        buff = null;
        renderBuildings();
      }
      const buffChip = $("buffChip");
      if (buff && buff.until > now) {
        buffChip.hidden = false;
        buffChip.textContent = `${buff.label} · ${Math.ceil(buff.until - now)}с`;
      } else {
        buffChip.hidden = true;
      }

      // Zoomies state
      if (zoomiesUntil && now >= zoomiesUntil) {
        zoomiesUntil = 0;
        energy = 0;
      }
      const zoomOn = now < zoomiesUntil;
      if (zoomOn) {
        const totalDur = 10 + (hasPerk(6) ? 4 : 0);
        energy = Math.max(0, (100 * (zoomiesUntil - now)) / totalDur);
      }
      $("stage").classList.toggle("zoomies-on", zoomOn);
      $("stage").classList.toggle("sad-on", now < sadPoseUntil);
      $("energyBar").style.width = Math.floor(energy) + "%";
      $("energyStatus").textContent = zoomOn
        ? `⚡ ТЫГЫДЫК ×${5 + (hasPerk(6) ? 2 : 0)} · ещё ${Math.ceil(zoomiesUntil - now)}с`
        : now < zoomiesCooldownUntil
        ? `😴 Отдых ${Math.ceil(zoomiesCooldownUntil - now)}с · заряд ${Math.floor(energy)}%`
        : `⚡ Тыгыдык · заряд ${Math.floor(energy)}%`;

      // Combo pill
      const cp = $("comboPill");
      if (combo >= 2 && now - lastPetTime <= 1.65) {
        cp.hidden = false;
        cp.textContent = `🔥 ${combo} подряд`;
      } else {
        cp.hidden = true;
      }

      // Abilities cooldown UI
      const sadLeft = Math.max(0, sadCooldownUntil - now);
      $("sadBtn").disabled = sadLeft > 0;
      $("sadBtn").classList.toggle("on-cd", sadLeft > 0);
      $("sadTimer").textContent = sadLeft > 0 ? `${Math.ceil(sadLeft)}с` : "Готово!";
      $("sadFill").style.width = sadLeft > 0 ? Math.max(0, 100 - (sadLeft / 45) * 100) + "%" : "100%";

      const dotLeft = Math.max(0, dotCooldownUntil - now);
      $("dotBtn").disabled = dotGameActive || snackGameActive || dotLeft > 0;
      $("dotBtn").classList.toggle("on-cd", !dotGameActive && dotLeft > 0);
      $("dotTimer").textContent = dotGameActive ? "Идёт игра!" : dotLeft > 0 ? `${Math.ceil(dotLeft)}с` : "Готово!";
      $("dotFill").style.width = dotGameActive ? "100%" : dotLeft > 0 ? Math.max(0, 100 - (dotLeft / 35) * 100) + "%" : "100%";

      const snackLeft = Math.max(0, snackCooldownUntil - now);
      $("snackBtn").disabled = snackGameActive || dotGameActive || snackLeft > 0;
      $("snackBtn").classList.toggle("on-cd", !snackGameActive && snackLeft > 0);
      $("snackTimer").textContent = snackGameActive ? "Вкусняшки!" : snackLeft > 0 ? `${Math.ceil(snackLeft)}с` : "Готово!";
      $("snackFill").style.width = snackGameActive ? "100%" : snackLeft > 0 ? Math.max(0, 100 - (snackLeft / 42) * 100) + "%" : "100%";

      // Dot & Snack minigames update
      if (dotGameActive) {
        const left = dotGameUntil - now;
        if (left <= 0) {
          finishDotGame();
        } else {
          $("minigameTimer").textContent = left.toFixed(1) + " с";
        }
      }
      if (snackGameActive) {
        updateSnackField(dt, now);
      }

      // Whim scheduler & hold progress
      if (!whim && now >= whimNextAt) {
        spawnWhim(whimStreak === 0);
      } else if (whim) {
        if (whim.tpl.type === "hold" && isHoldingCat) {
          holdPurrAccum += dt;
          if (holdPurrAccum >= 0.55) {
            holdPurrAccum = 0;
            A.playPurr();
          }
          advanceWhim("hold", dt);
        }
        if (whim && now >= whim.until) {
          whim = null;
          whimStreak = 0;
          whimNextAt = now + 4;
          say("😿 Эх, не успели выполнить прихоть! Перчик придумает новую.");
        }
        renderWhimUI(now);
      }

      // Golden spawn scheduler
      if (now >= nextGoldenAt && modalStack.length === 0) {
        const interval = (hasPerk(3) ? 38 : 55) + Math.random() * 25;
        nextGoldenAt = now + interval;
        spawnGolden();
      }
      updateTalkBtn(now);

      // Idle sleep
      if (!sleeping && now - lastActivity > 55) {
        sleeping = true;
        say(pick(D.chatter.idle));
      }

      // Pose auto rotation
      if (now >= nextPoseAt) {
        nextPoseAt = now + 18 + Math.random() * 14;
        if (sleeping) sleepPoseIdx++;
        else awakePoseIdx++;
      }

      // Cat spring animation
      stepSpring(squash, dt);
      let x = 0, tilt = 0, bob = 0;
      if (!reducedMotion) {
        bob = Math.sin(now * 1.8) * 3;
        if (zoomOn) {
          x = Math.sin(now * 6) * 28;
          tilt = Math.cos(now * 6) * 8;
        }
      }
      const sx = reducedMotion ? 1 : 1 + 0.09 * squash.v;
      const sy = reducedMotion ? 1 : 1 - 0.11 * squash.v;
      $("catImg").style.transform = `translate(${x}px, ${bob}px) rotate(${tilt}deg) scale(${sx}, ${sy})`;
      syncCatImage();

      // Mood chip
      $("moodChip").textContent = now < sadPoseUntil
        ? "🥺 Строит грустную мину"
        : zoomOn
        ? "⚡ Режим тыгыдыка!"
        : sleeping
        ? "😴 Спит батоном"
        : combo >= 6
        ? "😻 Мурчит от счастья"
        : "👀 Наблюдает и болтает";

      // Score tweening
      shownScore += (S.pets - shownScore) * Math.min(1, dt * 12);
      if (Math.abs(S.pets - shownScore) < 0.7) shownScore = S.pets;
      const sText = fmt(shownScore);
      const uText = pluralPaws(shownScore);
      $("score").textContent = sText;
      $("topScore").textContent = sText;
      $("scoreUnit").textContent = uText;

      // Periodic UI & Save
      if (t - lastUiRefresh > 350) {
        lastUiRefresh = t;
        checkAchievements();
        refreshHud();
        if (!$("birthdayOverlay").hidden) renderCake();
        if (activeTab === "buildings") renderBuildings();
        else if (activeTab === "upgrades") renderUpgrades();
      }
      if (now - lastAutoSave > 6) {
        lastAutoSave = now;
        saveNow();
      }
    }

    requestAnimationFrame(tick);
  }

  // Event Wiring
  function wireEvents() {
    $("catWrap").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      $("catWrap").focus({ preventScroll: true });
      isHoldingCat = true;
      petCat(e.clientX, e.clientY, false);
    });
    window.addEventListener("pointerup", () => { isHoldingCat = false; });
    window.addEventListener("pointercancel", () => { isHoldingCat = false; });
    $("petSpot").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      petCat(e.clientX, e.clientY, true);
    });
    $("petSpot").addEventListener("keydown", (e) => {
      if ((e.code === "Space" || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        petCat(null, null, true);
      }
    });
    $("catWrap").addEventListener("keydown", (e) => {
      if ((e.code === "Space" || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        petCat();
      }
    });

    $("sadBtn").addEventListener("click", activateSadFace);
    $("dotBtn").addEventListener("click", (e) => startDotGame(e.detail === 0));
    $("snackBtn").addEventListener("click", startSnackGame);
    $("snackResClose").addEventListener("click", () => { $("snackResultCard").hidden = true; });
    $("laserDot").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hitLaserDot();
    });
    $("laserDot").addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        if (!e.repeat) hitLaserDot();
      }
    });
    $("goldenBtn").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      catchGolden();
    });
    $("goldenBtn").addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        if (!e.repeat) catchGolden();
      }
    });

    // Tabs
    document.querySelectorAll(".dtab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        A.playUiTick();
        document.querySelectorAll(".dtab").forEach((b) => {
          const on = b.dataset.tab === activeTab;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", String(on));
        });
        document.querySelectorAll(".tab-pane").forEach((p) => {
          const on = p.id === "pane-" + activeTab;
          p.hidden = !on;
          p.classList.toggle("active", on);
        });
        renderAllTabs();
      });
    });

    // Qty switch
    document.querySelectorAll(".qty-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        buyQty = btn.dataset.qty === "max" ? "max" : Number(btn.dataset.qty);
        A.playUiTick();
        document.querySelectorAll(".qty-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderBuildings();
      });
    });

    // Header & modals
    $("guideBtn").addEventListener("click", () => openModal("guideOverlay"));
    $("footerGuideBtn").addEventListener("click", () => openModal("guideOverlay"));
    $("brandBtn").addEventListener("click", openPartyModal);
    $("openPartyBtn").addEventListener("click", openPartyModal);
    $("printCertBtn").addEventListener("click", () => window.print());
    $("blowAllBtn").addEventListener("click", blowNextCandle);
    $("cakeCandles").querySelectorAll(".candle-btn").forEach((btn) => {
      btn.addEventListener("click", () => blowCandle(Number(btn.dataset.candle)));
    });
    $("modalSaluteBtn").addEventListener("click", () => { launchConfetti(110, true); A.playGolden(); });

    $("wardrobeBtn").addEventListener("click", openWardrobeModal);
    $("talkBtn").addEventListener("click", () => openDialogue());
    $("dlgNextBtn").addEventListener("click", () => openDialogue());
    $("dlgCloseBtn").addEventListener("click", closeDialogue);
    $("quizBtn").addEventListener("click", openQuizModal);
    $("quizNextBtn").addEventListener("click", openQuizModal);
    $("photoGoalBtn").addEventListener("click", openAlbumOverlay);
    $("poseQuickBtn").addEventListener("click", openAlbumOverlay);
    $("albumAutoBtn").addEventListener("click", () => {
      S.photo = null;
      say("🔀 Перчик снова меняет фотки автоматически!");
      openAlbumOverlay();
    });

    $("secretBtn").addEventListener("click", openSecretOverlay);
    $("openSecretFromTab").addEventListener("click", openSecretOverlay);
    $("secretViewClose").addEventListener("click", closeSecretVideo);
    $("secretView").addEventListener("click", (e) => { if (e.target === $("secretView")) closeSecretVideo(); });
    $("secretToPrestigeBtn").addEventListener("click", () => {
      closeModal("secretOverlay");
      const tab = document.querySelector('[data-tab="prestige"]');
      tab.click();
      tab.focus({ preventScroll: true });
    });

    $("prestigeBtn").addEventListener("click", openPrestigeModal);
    $("prestigeTabBtn").addEventListener("click", openPrestigeModal);
    $("confirmPrestigeBtn").addEventListener("click", performPrestige);

    $("playerChip").addEventListener("click", () => { renderBoard(); openModal("boardOverlay"); });
    $("boardBtn").addEventListener("click", () => { renderBoard(); openModal("boardOverlay"); });
    $("boardSwitchNewBtn").addEventListener("click", () => {
      showWelcomeModal();
    });
    $("boardEditMeBtn").addEventListener("click", () => {
      $("epName").value = S.name || "";
      $("epPin").value = "";
      epAvatar = S.avatar || "🐱";
      buildAvatarPicker("epAvatarPicker", epAvatar, (a) => { epAvatar = a; });
      openModal("editProfileOverlay");
    });
    $("editProfileForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const nm = $("epName").value.trim().slice(0, 32);
      if (!nm) return;
      const pin = $("epPin").value;
      S.name = nm;
      S.avatar = epAvatar;
      S.isBirthdayHero = window.isMatveyName(nm);
      P.updateIdentity(nm, epAvatar, pin);
      S.pinHash = P.getActive()?.state?.pinHash || "";
      dirty = true;
      saveNow();
      refreshHud();
      renderBoard();
      closeModal("editProfileOverlay");
      toast("✅ Профиль обновлён");
    });

    $("soundBtn").addEventListener("click", () => {
      S.sound = !S.sound;
      A.setEnabled(S.sound);
      refreshHud();
      queueSave();
    });

    $("themeBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      S.theme = cur === "dark" ? "light" : "dark";
      applyTheme(S.theme);
      queueSave();
    });

    // Save Export / Import / Share Card
    $("copySaveBtn").addEventListener("click", async () => {
      saveNow();
      const code = P.exportStateCode(S);
      try {
        await navigator.clipboard.writeText(code);
        toast("📋 Код сохранения скопирован в буфер!");
      } catch {
        prompt("Скопируй код сохранения:", code);
      }
    });

    $("loadSaveBtn").addEventListener("click", () => {
      const code = prompt("Вставь код сохранения (начинается с PERCHIK1.):");
      if (!code) return;
      const res = P.importStateCode(code, S);
      if (res.ok) {
        S = res.state;
        shownScore = S.pets;
        dirty = true;
        saveNow();
        renderAllTabs();
        refreshHud();
        toast("✅ Прогресс загружен!");
      } else {
        toast("❌ Неверный код сохранения");
      }
    });

    $("shareCardBtn").addEventListener("click", async () => {
      const txt = `🐾 Перчик Кликер (ДР Матвея!)\nИгрок: ${S.avatar} ${S.name}\nЛапок за всё время: ${fmt(S.totalPets)}\nЖизней: ${S.lives}/9 · Ачивок: ${S.achievements.length}/${D.achievements.length}`;
      try {
        await navigator.clipboard.writeText(txt);
        toast("🎂 Открытка с результатом скопирована!");
      } catch {
        prompt("Скопируй результат:", txt);
      }
    });

    // Welcome Auth Handlers
    $("quickMatveyBtn").addEventListener("click", () => {
      const existing = P.listAll().find((x) => window.isMatveyName(x.name));
      if (existing) {
        attemptSwitchProfile(existing.id, true);
        return;
      }
      const res = P.createProfile("Матвей", "🎂", "");
      if (res.ok) {
        enterProfile(true);
      }
    });

    $("welcomeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("wNameInput").value.trim();
      const pin = $("wPinInput").value.trim();
      if (!name) return;
      const res = P.createProfile(name, wAvatar, pin);
      if (res.ok) {
        enterProfile(window.isMatveyName(name));
        toast(`👋 Добро пожаловать, ${S.name}!`);
      } else if (res.error === "exists") {
        const loginRes = P.loginProfile(res.profile.id, pin);
        if (loginRes.ok) {
          enterProfile();
          toast(`👋 С возвращением, ${S.name}!`);
        } else {
          $("wError").textContent = "Профиль с таким именем уже есть — введи правильный пароль или выбери другое имя.";
          $("wError").hidden = false;
        }
      }
    });

    $("pinCheckForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!pendingLoginId) return;
      saveNow();
      clearTimeout(saveTimer);
      dirty = false;
      const res = P.loginProfile(pendingLoginId, $("pinCheckInput").value);
      if (res.ok) {
        pendingLoginId = null;
        enterProfile(pendingBirthdayReveal);
        pendingBirthdayReveal = false;
        toast(`👋 С возвращением, ${S.name}!`);
      } else {
        $("pinCheckErr").hidden = false;
      }
    });

    // Close modals by data-close or backdrop or Escape
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-close");
        if (id) closeModal(id);
      });
    });

    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd && bd.id !== "welcomeOverlay" && bd.id !== "secretView") {
          closeModal(bd.id);
        }
      });
    });

    // PiP / Popup mode
    let pipWin = null;
    let popupWatch = 0;
    const pinBtn = $("pinBtn");
    function setMiniWindow(win) {
      clearInterval(popupWatch);
      pipWin = win;
      pinBtn.classList.toggle("active", !!win);
      pinBtn.setAttribute("aria-pressed", String(!!win));
    }

    pinBtn.addEventListener("click", async () => {
      if (pipWin && !pipWin.closed) {
        pipWin.close();
        setMiniWindow(null);
        return;
      }
      const url = new URL(location.href);
      url.searchParams.set("popup", "1");
      if ("documentPictureInPicture" in window) {
        try {
          const win = await documentPictureInPicture.requestWindow({ width: 370, height: 610 });
          const fr = win.document.createElement("iframe");
          fr.src = url.toString();
          fr.style.cssText = "border:0;width:100%;height:100%;display:block;";
          win.document.body.style.margin = "0";
          win.document.body.appendChild(fr);
          setMiniWindow(win);
          win.addEventListener("pagehide", () => {
            if (pipWin === win) setMiniWindow(null);
          }, { once: true });
          return;
        } catch {}
      }
      const win = window.open(url.toString(), "perchik_popup", "width=380,height=630");
      setMiniWindow(win);
      if (win) {
        popupWatch = setInterval(() => {
          if (win.closed) setMiniWindow(null);
        }, 500);
      }
    });

    $("closePopupBtn").addEventListener("click", () => {
      saveNow();
      window.close();
    });

    // Keyboard shortcuts and focus cycling in the active dialog.
    window.addEventListener("keydown", (e) => {
      const overlay = modalStack.at(-1)?.overlay;
      if (overlay) {
        if (e.key === "Escape" && !e.repeat) {
          if (overlay.id === "welcomeOverlay" && !S) return;
          e.preventDefault();
          if (overlay.id === "secretView") closeSecretVideo();
          else if (overlay.id === "dialogueOverlay") closeDialogue();
          else closeModal(overlay.id);
        }
        if (e.key === "Tab") {
          const stops = modalTabStops(overlay);
          const index = stops.indexOf(document.activeElement);
          if (!stops.length || index === -1 || (e.shiftKey ? index === 0 : index === stops.length - 1)) {
            e.preventDefault();
            const target = e.shiftKey ? stops.at(-1) : stops[0];
            if (target) target.focus();
            else focusModal(overlay);
          }
        }
        return;
      }
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target.matches("input, textarea, select, [contenteditable]")) return;

      if (e.code === "Space") {
        if (e.target && e.target.closest("button, a")) return;
        e.preventDefault();
        petCat();
      } else if (e.code === "KeyS" || e.key.toLowerCase() === "ы") {
        e.preventDefault();
        activateSadFace();
      } else if (e.code === "KeyD" || e.key.toLowerCase() === "в") {
        e.preventDefault();
        startDotGame(true);
      } else if (e.code === "KeyE" && !$("goldenBtn").hidden) {
        e.preventDefault();
        catchGolden();
      } else if (e.code === "KeyF" || e.key.toLowerCase() === "а") {
        e.preventDefault();
        startSnackGame();
      } else if (e.code === "KeyT" || e.key.toLowerCase() === "е") {
        e.preventDefault();
        openDialogue();
      } else if (e.code === "KeyQ" || e.key.toLowerCase() === "й") {
        e.preventDefault();
        openQuizModal();
      } else if (e.code === "KeyG" || e.key.toLowerCase() === "п") {
        e.preventDefault();
        openModal("guideOverlay");
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        const tabs = ["buildings", "upgrades", "achievements", "prestige"];
        const btn = document.querySelector(`[data-tab="${tabs[Number(e.key) - 1]}"]`);
        if (btn) btn.click();
      }
    });

    window.addEventListener("beforeunload", saveNow);
    document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(); });
    window.addEventListener("storage", (e) => {
      if (e.key === "perchik_profiles_v1" || e.key === "perchik_active_profile_v1") {
        try {
          P.store = JSON.parse(localStorage.getItem("perchik_profiles_v1") || '{"list":[]}');
          P.activeId = localStorage.getItem("perchik_active_profile_v1") || null;
          if (P.getActive()) {
            dirty = false;
            loadActiveProfileState();
          }
        } catch {}
      }
    });
  }

  // Boot
  wireEvents();
  const touch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  if (touch) {
    $("ctrlHint").textContent = "Тапай по Перчику · нажимай 🥺 и 🔴 · собирай фото и 9 видео!";
  }

  if (P.hasAnyProfile() && P.getActive()) {
    loadActiveProfileState();
  } else {
    applyTheme("auto");
    showWelcomeModal();
  }
  renderWhimUI(performance.now() / 1000);

  requestAnimationFrame(tick);
})();
