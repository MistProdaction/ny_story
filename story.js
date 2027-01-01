(() => {
  "use strict";

  const STAGGER = 90;
  const MAX_DELAY = 540;

  const CODE_API = "https://code-check.mogch-official.workers.dev/";

  const MSG_CHECKING = "Перевіряю…";
  const MSG_WRONG = "Це не той код. Спробуйте ще раз.";
  const MSG_WRONG_ID = "Такого ID немає. Перевірте, чи скопіювали його повністю.";
  const MSG_NETWORK = "Не вдалося зв’язатися з сервером. Спробуйте ще раз.";

  const CHECKPOINT_KEY = "storyCheckpoint";
  const store = {
    get() { try { return localStorage.getItem(CHECKPOINT_KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(CHECKPOINT_KEY, v); } catch (e) {  } },
    clear() { try { localStorage.removeItem(CHECKPOINT_KEY); } catch (e) {  } },
  };

  let state = {};
  try { state = JSON.parse(store.get()) || {}; }
  catch (e) { if (store.get() === "sleep") state = { choice: "sleep" }; }
  let finished = false;

  const anchors = () => [...document.querySelectorAll("#story .dialogue > *, #choice")];

  const pageTop = (el) => {
    let y = 0;
    for (; el; el = el.offsetParent) y += el.offsetTop;
    return y;
  };

  function save() {
    if (!finished) store.set(JSON.stringify(state));
  }

  function savePlace() {
    const list = anchors();
    const i = list.findIndex((el) => el.offsetHeight && pageTop(el) + el.offsetHeight > window.scrollY);
    if (i >= 0) state.at = { i, offset: pageTop(list[i]) - window.scrollY };
    save();
  }

  function trackPlace() {
    let timer = 0;
    window.addEventListener("scroll", () => {
      if (timer) return;
      timer = setTimeout(() => { timer = 0; savePlace(); }, 150);
    }, { passive: true });
    window.addEventListener("pagehide", savePlace);
  }

  const story = document.getElementById("story");
  if (!story) return;
  const $ = (id) => document.getElementById(id);
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  let io = null;

  function shown(el) {
    if (el.classList.contains("the-end")) {
      finished = true;
      store.clear();
    }
  }

  function setupObserver() {
    if (!("IntersectionObserver" in window)) return;
    io = new IntersectionObserver(
      (entries) => {
        let n = 0;
        entries.forEach((e) => {
          const el = e.target;
          if (e.isIntersecting) {
            el.style.animationDelay = `${Math.min(n++ * STAGGER, MAX_DELAY)}ms`;
            el.classList.add("in", "appear");
            shown(el);
            io.unobserve(el);
          } else if (e.boundingClientRect.bottom <= 0) {

            el.classList.add("in");
            shown(el);
            io.unobserve(el);
          }
        });
      },
      { rootMargin: "0px 0px -40px 0px" }
    );
  }

  function watch(items) {
    items.forEach((el) => {
      if (io) io.observe(el);
      else { el.classList.add("in"); shown(el); }
    });
  }

  function reveal(el) {
    if (!el) return;
    el.hidden = false;
    watch(el.querySelectorAll(":scope > *"));
  }

  function markChoice(card) {
    const choice = $("choice");
    choice.classList.add("done");
    choice.querySelectorAll(".choice-card").forEach((c) => {
      c.classList.add(c === card ? "picked" : "dim");
    });
  }

  function setupChoice() {
    const choice = $("choice");
    if (!choice) return;

    const sleep = choice.querySelector('[data-choice="sleep"]');
    const ua = navigator.userAgent;
    const isPhone = /Android|iPhone|iPad|iPod|Mobi/i.test(ua)
      || matchMedia("(pointer: coarse)").matches
      || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (sleep && isPhone) {
      sleep.disabled = true;
      const badge = sleep.querySelector(".choice-badge");
      if (badge) badge.textContent = "Тільки на ПК";
    }

    choice.addEventListener("click", (e) => {
      const card = e.target.closest(".choice-card");
      if (!card || choice.classList.contains("done")) return;

      if (card.dataset.choice === "break") {

        state.choice = "break"; save();
        markChoice(card);
        reveal($("after-break"));
        reveal($("story-main"));
      } else if (card.dataset.choice === "sleep") {

        state.choice = "sleep"; save();
        markChoice(card);
        reveal($("after-sleep"));
      }
    });
  }

  function collapse(el) {
    if (!el || el.hidden) return;
    if (reduce()) { el.hidden = true; return; }
    el.style.overflow = "hidden";
    el.style.maxHeight = el.offsetHeight + "px";
    el.style.transition = "max-height 0.6s ease, opacity 0.4s ease, margin 0.6s ease";
    void el.offsetHeight;
    el.style.maxHeight = "0px";
    el.style.opacity = "0";
    el.style.marginTop = "0";
    el.style.marginBottom = "0";
    setTimeout(() => { el.hidden = true; }, 650);
  }

  function revealDream() {
    const dream = $("sleep-dream");
    if (!dream || !dream.hidden) return;

    document.querySelectorAll('[data-gone="game"]').forEach(collapse);
    state.dream = true; save();
    reveal(dream);
    const btn = $("dream-continue");
    if (btn) btn.hidden = true;
  }

  function setupGame() {
    const link = $("game-link");
    if (link) {
      link.addEventListener("click", (e) => {

        if (link.getAttribute("href") === "#") e.preventDefault();
      });
    }
    const btn = $("dream-continue");

    const box = $("id-box");
    const input = $("id-input");
    const submitBtn = $("id-submit");
    const msg = $("id-msg");
    if (!btn || !box || !input || !submitBtn || !msg) return;

    btn.addEventListener("click", () => {
      btn.hidden = true;
      box.hidden = false;
      input.focus();
    });

    let busy = false;

    function say(text, isError) {
      msg.textContent = text;
      msg.classList.toggle("error", !!isError);
    }

    async function submit() {
      // приймаємо і сам ID, і весь рядок playerId="..."
      const id = input.value.replace(/(playerId|yourId)\s*=/i, "").replace(/["'\s]/g, "");
      if (!id || busy) return;
      busy = true;
      submitBtn.disabled = true;
      say(MSG_CHECKING, false);
      try {
        const res = await fetch(CODE_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        if (data && data.valid === true) { say(""); revealDream(); }
        else if (data && data.valid === false) say(MSG_WRONG_ID, true);
        else say(MSG_NETWORK, true);
      } catch (err) {
        say(MSG_NETWORK, true);
      } finally {
        busy = false;
        submitBtn.disabled = false;
      }
    }

    submitBtn.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); submit(); }
    });
  }

  function setupCode() {
    const box = $("code-box");
    const input = $("code-input");
    const btn = $("code-submit");
    const msg = $("code-msg");
    if (!box || !input || !btn || !msg) return;

    let busy = false;
    let done = false;

    function say(text, isError) {
      msg.textContent = text;
      msg.classList.toggle("error", !!isError);
    }

    function wrong() {
      say(MSG_WRONG, true);
      box.classList.remove("shake");
      void box.offsetWidth;
      box.classList.add("shake");
      input.focus();
      input.select();
    }

    function correct() {
      done = true;
      box.classList.add("done");
      input.disabled = true;
      btn.disabled = true;
      say("");
      state.code = true; save();
      reveal($("sleep-success"));
      reveal($("story-main"));
    }

    async function submit() {
      const code = input.value.trim();
      if (!code || busy || done) return;
      busy = true;
      btn.disabled = true;
      say(MSG_CHECKING, false);
      try {
        const res = await fetch(CODE_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        if (data && data.correct === true) correct();
        else wrong();
      } catch (err) {
        say(MSG_NETWORK, true);
      } finally {
        busy = false;
        if (!done) btn.disabled = false;
      }
    }

    input.addEventListener("input", (e) => {
      const isDelete = e.inputType && e.inputType.startsWith("delete");
      const pos = input.selectionStart ?? input.value.length;

      const before = input.value.slice(0, pos).replace(/[-\s]/g, "").length;

      const raw = input.value.replace(/[-\s]/g, "").slice(0, 8);
      let formatted = raw;
      if (raw.length > 4) formatted = raw.slice(0, 4) + "-" + raw.slice(4);
      else if (raw.length === 4 && !isDelete) formatted = raw + "-";

      if (input.value !== formatted) {
        input.value = formatted;
        const b = Math.min(before, raw.length);
        const caret = b > 4 || (b === 4 && formatted.length > 4) ? b + 1 : b;
        input.setSelectionRange(caret, caret);
      }
    });

    btn.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); submit(); }
    });
  }

  function setupScreen() {
    const btn = $("screen-btn");
    const modal = $("oveh-modal");
    if (!btn || !modal) return;

    const after = $("after-screen");
    let shownAfter = false;

    function onClosed() {
      document.documentElement.classList.remove("screen-open");
      if (shownAfter || !after) return;
      shownAfter = true;
      state.screen = true; save();
      after.hidden = false;
      window.addEventListener("scroll", () => reveal(after), { once: true, passive: true });
    }

    function close() {
      if (!modal.open || modal.classList.contains("closing")) return;
      if (reduce()) { modal.close(); onClosed(); return; }
      modal.classList.add("closing");
      const onEnd = (e) => {
        if (e.animationName !== "oveh-out") return;
        modal.removeEventListener("animationend", onEnd);
        modal.classList.remove("closing");
        modal.close();
        onClosed();
      };
      modal.addEventListener("animationend", onEnd);
    }

    btn.addEventListener("click", () => {
      if (modal.open) return;
      document.documentElement.classList.add("screen-open");
      modal.showModal();
    });
    modal.addEventListener("close", () => document.documentElement.classList.remove("screen-open"));
    modal.addEventListener("touchmove", (e) => {
      const box = e.target.closest(".win-body, .desk");
      if (!box || box.scrollHeight <= box.clientHeight) e.preventDefault();
    }, { passive: false });
    modal.querySelector("[data-close]").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    modal.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  }

  function restore() {
    const open = (id) => { $(id).hidden = false; };
    if (state.choice) {
      markChoice(document.querySelector(`.choice-card[data-choice="${state.choice}"]`));
    }
    if (state.choice === "break") { open("after-break"); open("story-main"); }
    if (state.choice === "sleep") {
      open("after-sleep");
      if (state.dream) {
        document.querySelectorAll('[data-gone="game"]').forEach((el) => { el.hidden = true; });
        open("sleep-dream");
      }
      if (state.code) {
        $("code-box").classList.add("done");
        $("code-input").disabled = true;
        $("code-submit").disabled = true;
        open("sleep-success");
        open("story-main");
      }
    }
    if (state.screen) open("after-screen");

    watch(anchors().filter((el) => !el.closest("[hidden]")));

    const jump = () => {
      const el = state.at && anchors()[state.at.i];
      window.scrollTo({ top: el ? pageTop(el) - state.at.offset : 0, behavior: "instant" });
    };
    jump();

    let touched = false;
    ["wheel", "touchstart", "keydown", "pointerdown"].forEach((type) =>
      window.addEventListener(type, () => { touched = true; }, { once: true, passive: true }));
    if (document.fonts) document.fonts.ready.then(() => { if (!touched) jump(); });
  }

  document.addEventListener("intro:done", () => {
    story.hidden = false;
    setupObserver();
    setupChoice();
    setupGame();
    setupCode();
    setupScreen();
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    restore();
    save();
    trackPlace();
  });
})();
