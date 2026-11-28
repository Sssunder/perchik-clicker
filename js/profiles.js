"use strict";

(function () {
  const PROFILES_KEY = "perchik_profiles_v1";
  const ACTIVE_KEY = "perchik_active_profile_v1";

  const AVATARS = ["🐱", "🐯", "🌶️", "🎂", "👑", "🐾", "🦁", "🦊", "🐙", "🍦", "⭐", "🔥"];

  // Portable synchronous SHA-256 + iterated salted stretching (works on HTTPS, localhost, and file://)
  function sha256Hex(str) {
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const bytes = new TextEncoder().encode(str);
    const lenBits = bytes.length * 8;
    const withOne = bytes.length + 1;
    const totalLen = Math.ceil((withOne + 8) / 64) * 64;
    const buf = new Uint8Array(totalLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(totalLen - 4, lenBits >>> 0, false);
    dv.setUint32(totalLen - 8, Math.floor(lenBits / 0x100000000), false);

    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const W = new Uint32Array(64);
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));

    for (let i = 0; i < totalLen; i += 64) {
      for (let t = 0; t < 16; t++) W[t] = dv.getUint32(i + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(7, W[t - 15]) ^ rotr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
        const s1 = rotr(17, W[t - 2]) ^ rotr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H = [
        (H[0]+a)>>>0, (H[1]+b)>>>0, (H[2]+c)>>>0, (H[3]+d)>>>0,
        (H[4]+e)>>>0, (H[5]+f)>>>0, (H[6]+g)>>>0, (H[7]+h)>>>0
      ];
    }
    return H.map((x) => x.toString(16).padStart(8, "0")).join("");
  }

  function makeSalt() {
    const arr = new Uint8Array(8);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (let i = 0; i < 8; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function hashPin(pin, salt = null) {
    if (!pin) return "";
    const s = salt || makeSalt();
    let cur = s + ":" + String(pin).trim();
    for (let i = 0; i < 200; i++) cur = sha256Hex(cur);
    return s + "$" + cur;
  }

  function ctEqual(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const len = Math.max(a.length, b.length);
    let diff = a.length ^ b.length;
    for (let i = 0; i < len; i++) {
      diff |= (a.charCodeAt(i % a.length) || 0) ^ (b.charCodeAt(i % b.length) || 0);
    }
    return diff === 0;
  }

  function verifyPin(pin, storedHash) {
    if (!storedHash) return true;
    const parts = String(storedHash).split("$");
    if (parts.length !== 2) return false;
    const computed = hashPin(pin || "", parts[0]);
    return ctEqual(computed, storedHash);
  }

  function isMatveyName(name) {
    const clean = String(name || "").trim().toLowerCase();
    return /^(матвей|матюша|матвейка|matvey|motya|мотя)(\b|$)/.test(clean);
  }

  function newId() {
    return "p_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e5).toString(36);
  }

  function blankState(name, avatar, pinHash) {
    return {
      v: 1,
      name: name || "Гость",
      avatar: avatar || "🐱",
      pinHash: pinHash || "",
      isBirthdayHero: isMatveyName(name),
      pets: 0,
      totalPets: 0,
      runPets: 0,
      clicks: 0,
      bestCombo: 0,
      lives: 0,
      buildings: {},
      upgrades: {},
      achievements: [],
      seenDialogues: [],
      openedGifts: [],
      candleBlows: 0,
      lastCandleAt: 0,
      goldenCaught: 0,
      sadUsed: 0,
      dotCaught: 0,
      dotBestStreak: 0,
      snackCaught: 0,
      snackBestCombo: 0,
      quizSolved: 0,
      quizStreak: 0,
      photo: null,
      accessory: isMatveyName(name) ? "crown" : "partyhat",
      unlockedAcc: isMatveyName(name) ? ["none", "partyhat", "crown"] : ["none", "partyhat"],
      room: isMatveyName(name) ? "birthday" : "cozy",
      unlockedRooms: ["cozy", "birthday"],
      albumNew: false,
      secretNew: false,
      sound: true,
      theme: "auto",
      guideSeen: false,
      birthdayToastSeen: false,
      lastCpsSnapshot: 0,
      createdAt: Date.now(),
      t: Date.now()
    };
  }

  function loadStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(PROFILES_KEY) || "null");
      if (raw && Array.isArray(raw.list)) return raw;
    } catch {}
    return { list: [] };
  }

  function saveStore(store) {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(store));
    } catch {}
  }

  function getActiveId() {
    try {
      return localStorage.getItem(ACTIVE_KEY) || null;
    } catch {
      return null;
    }
  }

  function setActiveId(id) {
    try {
      if (id) localStorage.setItem(ACTIVE_KEY, id);
      else localStorage.removeItem(ACTIVE_KEY);
    } catch {}
  }

  class ProfileManager {
    constructor() {
      this.store = loadStore();
      this.activeId = getActiveId();
      if (this.activeId && !this.store.list.some((p) => p.id === this.activeId)) {
        this.activeId = this.store.list[0]?.id || null;
        setActiveId(this.activeId);
      }
    }

    hasAnyProfile() {
      return this.store.list.length > 0;
    }

    getActive() {
      if (!this.activeId) return null;
      return this.store.list.find((p) => p.id === this.activeId) || null;
    }

    listAll() {
      return this.store.list.map((p) => ({
        id: p.id,
        name: p.state.name,
        avatar: p.state.avatar,
        hasPin: !!p.state.pinHash,
        isBirthdayHero: !!p.state.isBirthdayHero || isMatveyName(p.state.name),
        totalPets: Number(p.state.totalPets) || 0,
        lives: Number(p.state.lives) || 0,
        achievementsCount: Array.isArray(p.state.achievements) ? p.state.achievements.length : 0,
        bestCombo: Number(p.state.bestCombo) || 0,
        updatedAt: Number(p.state.t) || 0
      }));
    }

    createProfile(name, avatar, pin) {
      const cleanName = String(name || "").trim().slice(0, 32) || "Гость";
      const existing = this.store.list.find(
        (p) => p.state.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existing) {
        return { error: "exists", profile: existing };
      }
      const id = newId();
      const state = blankState(cleanName, avatar, pin ? hashPin(pin) : "");
      const rec = { id, state };
      this.store.list.push(rec);
      this.activeId = id;
      saveStore(this.store);
      setActiveId(id);
      return { ok: true, profile: rec };
    }

    loginProfile(idOrName, pin) {
      const target = this.store.list.find(
        (p) => p.id === idOrName || p.state.name.toLowerCase() === String(idOrName || "").trim().toLowerCase()
      );
      if (!target) return { error: "not_found" };
      if (target.state.pinHash && !verifyPin(pin, target.state.pinHash)) {
        return { error: "wrong_pin" };
      }
      this.activeId = target.id;
      setActiveId(target.id);
      return { ok: true, profile: target };
    }

    saveState(state) {
      if (!this.activeId) return;
      const idx = this.store.list.findIndex((p) => p.id === this.activeId);
      if (idx === -1) return;
      state.t = Date.now();
      state.isBirthdayHero = isMatveyName(state.name);
      this.store.list[idx].state = JSON.parse(JSON.stringify(state));
      saveStore(this.store);
    }

    updateIdentity(name, avatar, newPin) {
      const rec = this.getActive();
      if (!rec) return;
      if (typeof name === "string" && name.trim()) {
        rec.state.name = name.trim().slice(0, 32);
        rec.state.isBirthdayHero = isMatveyName(rec.state.name);
      }
      if (avatar) rec.state.avatar = avatar;
      if (typeof newPin === "string") {
        rec.state.pinHash = newPin.trim() ? hashPin(newPin.trim()) : "";
      }
      saveStore(this.store);
    }

    deleteProfile(id) {
      if (this.store.list.length <= 1) return false;
      this.store.list = this.store.list.filter((p) => p.id !== id);
      if (this.activeId === id) {
        this.activeId = this.store.list[0]?.id || null;
        setActiveId(this.activeId);
      }
      saveStore(this.store);
      return true;
    }

    exportStateCode(state) {
      const clean = JSON.parse(JSON.stringify(state));
      delete clean.pinHash;
      const json = JSON.stringify(clean);
      const sig = sha256Hex("perchik_export_integrity:" + json).slice(0, 16);
      const envelope = JSON.stringify({ d: clean, sig });
      const bytes = new TextEncoder().encode(envelope);
      let bin = "";
      for (const b of bytes) bin += String.fromCharCode(b);
      return "PERCHIK1." + btoa(bin);
    }

    importStateCode(code, currentState) {
      const str = String(code || "").trim();
      if (!str.startsWith("PERCHIK1.")) return { error: "bad_prefix" };
      try {
        const bin = atob(str.slice(9));
        const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
        const rawObj = JSON.parse(new TextDecoder().decode(bytes));
        if (!rawObj || typeof rawObj !== "object" || !rawObj.d || typeof rawObj.sig !== "string") {
          return { error: "bad_signature" };
        }
        const expectedSig = sha256Hex("perchik_export_integrity:" + JSON.stringify(rawObj.d)).slice(0, 16);
        if (!ctEqual(rawObj.sig, expectedSig)) return { error: "tampered" };
        const parsed = rawObj.d;
        if (!parsed || typeof parsed !== "object" || typeof parsed.pets !== "number" || !isFinite(parsed.pets)) {
          throw new Error("invalid");
        }
        const D = window.PERCHIK_DATA || {};
        const clampNum = (v, max = 1e15) => {
          if (typeof v !== "number") return 0;
          return Number.isFinite(v) && v >= 0 ? Math.min(max, v) : 0;
        };
        const out = blankState(
          currentState?.name || (typeof parsed.name === "string" ? parsed.name.slice(0, 32) : "Гость"),
          currentState?.avatar || (AVATARS.includes(parsed.avatar) ? parsed.avatar : "🐱"),
          currentState?.pinHash || ""
        );
        out.pets = clampNum(parsed.pets);
        out.totalPets = Math.max(out.pets, clampNum(parsed.totalPets));
        out.runPets = Math.min(out.totalPets, clampNum(parsed.runPets));
        out.clicks = Math.floor(clampNum(parsed.clicks, 1e9));
        out.bestCombo = Math.floor(clampNum(parsed.bestCombo, 1e5));
        out.lives = Math.min(9, Math.max(0, Math.floor(clampNum(parsed.lives, 9))));
        out.goldenCaught = Math.floor(clampNum(parsed.goldenCaught, 1e6));
        out.sadUsed = Math.floor(clampNum(parsed.sadUsed, 1e6));
        out.dotCaught = Math.floor(clampNum(parsed.dotCaught, 1e7));
        out.dotBestStreak = Math.floor(clampNum(parsed.dotBestStreak, 1e4));
        out.snackCaught = Math.floor(clampNum(parsed.snackCaught, 1e7));
        out.snackBestCombo = Math.floor(clampNum(parsed.snackBestCombo, 1e4));
        out.quizSolved = Math.floor(clampNum(parsed.quizSolved, 1e6));
        out.quizStreak = Math.floor(clampNum(parsed.quizStreak, 1e4));
        out.lastCpsSnapshot = clampNum(parsed.lastCpsSnapshot);
        out.sound = parsed.sound !== false;
        out.theme = ["auto", "light", "dark"].includes(parsed.theme) ? parsed.theme : "auto";
        out.albumNew = !!parsed.albumNew;
        out.secretNew = !!parsed.secretNew;
        out.guideSeen = !!parsed.guideSeen;
        out.birthdayToastSeen = !!parsed.birthdayToastSeen;

        const allowedB = new Map((D.buildings || []).map((b) => [b.id, b.max || 150]));
        if (parsed.buildings && typeof parsed.buildings === "object") {
          for (const [k, v] of Object.entries(parsed.buildings)) {
            if (allowedB.has(k)) {
              out.buildings[k] = Math.min(allowedB.get(k), Math.max(0, Math.floor(Number(v) || 0)));
            }
          }
        }
        const allowedU = new Set((D.upgrades || []).map((u) => u.id));
        if (parsed.upgrades && typeof parsed.upgrades === "object") {
          for (const [k, v] of Object.entries(parsed.upgrades)) {
            if (allowedU.has(k) && v) out.upgrades[k] = true;
          }
        }
        const allowedA = new Set((D.achievements || []).map((a) => a.id));
        if (Array.isArray(parsed.achievements)) {
          out.achievements = [...new Set(parsed.achievements.filter((id) => allowedA.has(id)))];
        }
        const allowedD = new Set((D.dialogues || []).map((d) => d.id));
        if (Array.isArray(parsed.seenDialogues)) {
          out.seenDialogues = [...new Set(parsed.seenDialogues.filter((id) => allowedD.has(id)))];
        }
        const allowedG = new Set((D.partyGifts || []).map((g) => g.id));
        if (Array.isArray(parsed.openedGifts)) {
          out.openedGifts = [...new Set(parsed.openedGifts.filter((id) => allowedG.has(id)))];
        }
        out.candleBlows = Math.floor(clampNum(parsed.candleBlows, 1e6));
        out.lastCandleAt = clampNum(parsed.lastCandleAt, 1e14);
        const allowedP = new Set((D.photos || []).filter((p) => out.totalPets >= p.th).map((p) => p.f));
        out.photo = typeof parsed.photo === "string" && allowedP.has(parsed.photo) ? parsed.photo : null;
        const allowedAcc = new Set((D.accessories || []).map((a) => a.id));
        if (Array.isArray(parsed.unlockedAcc)) {
          out.unlockedAcc = [...new Set(["none", "partyhat", ...parsed.unlockedAcc.filter((id) => allowedAcc.has(id))])];
        }
        out.accessory = typeof parsed.accessory === "string" && out.unlockedAcc.includes(parsed.accessory) ? parsed.accessory : "partyhat";
        const allowedRm = new Set((D.rooms || []).map((r) => r.id));
        if (Array.isArray(parsed.unlockedRooms)) {
          out.unlockedRooms = [...new Set(["cozy", "birthday", ...parsed.unlockedRooms.filter((id) => allowedRm.has(id))])];
        }
        out.room = typeof parsed.room === "string" && out.unlockedRooms.includes(parsed.room) ? parsed.room : "cozy";
        out.isBirthdayHero = isMatveyName(out.name);
        return { ok: true, state: out };
      } catch {
        return { error: "corrupt" };
      }
    }
  }

  window.PERCHIK_AVATARS = AVATARS;
  window.PerchikProfiles = new ProfileManager();
  window.isMatveyName = isMatveyName;
  window.createBlankPerchikState = blankState;
})();
