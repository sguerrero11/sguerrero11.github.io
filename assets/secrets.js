/**
 * Shared family gate + trip-secret reveal chips.
 * Password matches Fotos gallery edits (intentional client gate, not a server secret).
 */
(function (global) {
  "use strict";

  var PASSWORD = "arpex";
  var STORAGE_KEY = "site-secrets-unlocked";
  var MASK = "••••••••";
  var LABEL_HIDDEN = "Reservado";

  function isSessionUnlocked() {
    try {
      return sessionStorage.getItem(STORAGE_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function setSessionUnlocked(on) {
    try {
      if (on) sessionStorage.setItem(STORAGE_KEY, "1");
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      /* private mode — still works for this page load via in-memory flag */
    }
  }

  var memoryUnlocked = isSessionUnlocked();

  function unlocked() {
    return memoryUnlocked || isSessionUnlocked();
  }

  function markUnlocked() {
    memoryUnlocked = true;
    setSessionUnlocked(true);
  }

  function clearUnlocked() {
    memoryUnlocked = false;
    setSessionUnlocked(false);
  }

  /**
   * @param {string} [promptMsg]
   * @returns {boolean}
   */
  function promptPassword(promptMsg) {
    if (unlocked()) return true;
    var pwd = global.prompt(promptMsg || "Senha para revelar:");
    if (pwd === null) return false;
    if (pwd !== PASSWORD) {
      global.alert("Senha incorreta.");
      return false;
    }
    markUnlocked();
    return true;
  }

  function secretValue(el) {
    return el.getAttribute("data-secret") || "";
  }

  function renderChip(el, show) {
    var value = secretValue(el);
    el.classList.add("secret-chip");
    el.setAttribute("data-revealed", show ? "1" : "0");

    var valueEl = el.querySelector(".secret-value");
    var btn = el.querySelector(".secret-toggle");
    if (!valueEl) {
      valueEl = document.createElement("span");
      valueEl.className = "secret-value code";
      el.appendChild(valueEl);
    }
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "secret-toggle";
      el.appendChild(btn);
    }

    if (show) {
      valueEl.textContent = value;
      valueEl.classList.remove("is-masked");
      btn.textContent = "Ocultar";
      btn.setAttribute("aria-label", "Ocultar dado reservado");
    } else {
      valueEl.textContent = LABEL_HIDDEN;
      valueEl.classList.add("is-masked");
      valueEl.setAttribute("title", MASK);
      btn.textContent = "Revelar";
      btn.setAttribute("aria-label", "Revelar dado reservado");
    }
  }

  function syncAll(show) {
    var nodes = document.querySelectorAll(".secret[data-secret]");
    for (var i = 0; i < nodes.length; i++) {
      renderChip(nodes[i], show);
    }
  }

  function onToggleClick(ev) {
    var btn = ev.currentTarget;
    var chip = btn.closest(".secret");
    if (!chip) return;
    var revealed = chip.getAttribute("data-revealed") === "1";

    if (revealed) {
      /* Hide chips; keep session unlock so the next Revelar skips the prompt. */
      syncAll(false);
      return;
    }

    if (!promptPassword("Senha para revelar:")) return;
    syncAll(true);
  }

  function initSecrets() {
    var nodes = document.querySelectorAll(".secret[data-secret]");
    if (!nodes.length) return;

    var show = unlocked();
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      /* Clear any authoring text; value lives in data-secret only. */
      el.textContent = "";
      renderChip(el, show);
      var btn = el.querySelector(".secret-toggle");
      if (btn && !btn._secretBound) {
        btn.addEventListener("click", onToggleClick);
        btn._secretBound = true;
      }
    }
  }

  var api = {
    password: PASSWORD,
    storageKey: STORAGE_KEY,
    isUnlocked: unlocked,
    promptPassword: promptPassword,
    requirePassword: promptPassword,
    initSecrets: initSecrets,
    syncAll: syncAll,
    lock: function () {
      clearUnlocked();
      syncAll(false);
    },
    unlock: function () {
      markUnlocked();
      syncAll(true);
    }
  };

  global.SITE_GATE = api;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSecrets);
  } else {
    initSecrets();
  }
})(window);
