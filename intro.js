(() => {
  "use strict";

  const CLOSE_DELAY_MS = 10000;
  const WORD_STEP_MS = 55;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = matchMedia("(pointer: coarse)").matches;

  const WHO = {
    unknown: { name: "???",   cls: "unknown" },
    you:     { name: "Регіс (Ви)", cls: "regis" },
    regis:   { name: "Регіс (Ви)", cls: "regis" },
    mist:    { name: "Mist (оповідач)",  cls: "mist" },
  };

  const clean = (el) => el.textContent.replace(/\s+/g, " ").trim();

  function readScript() {
    const root = document.getElementById("script");
    const lines = [];
    for (const el of root.children) {
      if (el.dataset.type === "choice") {
        lines.push({
          who: el.dataset.who,
          text: clean(el.querySelector(":scope > p")),
          choice: [...el.querySelectorAll(":scope > [data-option]")].map((opt) => {
            const [say, ...reply] = [...opt.querySelectorAll(":scope > p")];
            return {
              say: clean(say),
              reply: reply.map((p) => ({ who: p.dataset.who, text: clean(p), after: p.dataset.after })),
            };
          }),
        });
      } else {
        lines.push({
          who: el.dataset.who,
          text: clean(el),
          after: el.dataset.after,
          ask: el.dataset.ask,
          yes: el.dataset.yes,
          no: el.dataset.no,
        });
      }
    }
    return lines;
  }

  const stage = document.getElementById("stage");
  const hint = document.getElementById("hint");
  const queue = readScript();
  let phase = "busy";
  let scene = null;
  let current = null;
  let readyTimer = 0;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function showHint() {
    hint.textContent = isTouch ? "Торкніться екрана" : "[Space / Enter]";
    hint.classList.add("show");
  }
  function hideHint() {
    hint.classList.remove("show");
  }

  async function nextLine() {
    const line = queue.shift();
    if (!line) return;
    current = line;
    phase = "busy";
    hideHint();

    if (scene) {
      const old = scene;
      old.classList.add("leave");
      await wait(360);
      old.remove();
    }

    scene = document.createElement("div");
    scene.className = "scene";

    const who = WHO[line.who];
    const speaker = document.createElement("span");
    speaker.className = "speaker " + who.cls;
    speaker.textContent = who.name;

    const p = document.createElement("p");
    p.className = "words";
    const words = line.text.split(/\s+/);
    words.forEach((w, i) => {
      const s = document.createElement("span");
      s.className = "w";
      s.style.setProperty("--i", i);
      s.textContent = w;
      p.append(s, " ");
    });
    if (reduceMotion) scene.style.setProperty("--step", "0ms");

    scene.append(speaker, p);

    if (!line.choice && !line.ask && line.after !== "close") scene.append(hint);
    stage.append(scene);

    phase = "typing";
    const total = reduceMotion ? 50 : 250 + words.length * WORD_STEP_MS + 800;
    readyTimer = setTimeout(() => lineDone(line), total);
  }

  function skipTyping() {
    clearTimeout(readyTimer);
    scene.classList.add("skip");
    phase = "busy";
    readyTimer = setTimeout(() => lineDone(current), 80);
  }

  function lineDone(line) {
    if (line.choice) return showChoices(line);
    if (line.ask === "start") return showStartButtons(line);
    if (line.after === "close") return closeSite();
    phase = "ready";
    showHint();
  }

  function makeButton(text, extraClass, index) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn " + (extraClass || "");
    b.textContent = text;
    b.style.setProperty("--i", index || 0);
    return b;
  }

  function showChoices(line) {
    phase = "choice";
    const box = document.createElement("div");
    box.className = "choices";
    line.choice.forEach((opt, i) => {
      const b = makeButton(opt.say, "", i);
      b.addEventListener("click", () => pick(opt, box));
      box.append(b);
    });
    box._opts = line.choice;
    scene.append(box);
  }

  async function pick(opt, box) {
    if (phase !== "choice") return;
    phase = "busy";
    box.classList.add("leave");
    await wait(320);
    box.remove();
    queue.unshift({ who: "regis", text: opt.say }, ...opt.reply);
    nextLine();
  }

  function showStartButtons(line) {
    phase = "start";
    const box = document.createElement("div");
    box.className = "start-buttons";

    const yes = makeButton(line.yes || "Так", "btn-yes", 0);
    const no = makeButton(line.no || "НІ", "btn-no", 1);

    yes.addEventListener("click", startStory);

    const vanish = () => {
      if (no.classList.contains("gone")) return;

      no.style.maxWidth = no.offsetWidth + "px";
      void no.offsetWidth;
      no.classList.add("gone");
      no.tabIndex = -1;
      if (document.activeElement === no) yes.focus({ preventScroll: true });
    };
    no.addEventListener("pointerenter", vanish);
    no.addEventListener("focus", vanish);

    box.append(yes, no);
    scene.append(box);
  }

  async function startStory() {
    if (phase !== "start") return;
    phase = "busy";
    stage.classList.add("out");
    document.documentElement.classList.add("story-mode");
    await wait(1800);
    stage.remove();
    hint.remove();
    document.dispatchEvent(new CustomEvent("intro:done"));
  }

  function secondsWord(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return "секунду";
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "секунди";
    return "секунд";
  }

  async function closeSite() {
    phase = "closing";

    const box = document.createElement("div");
    box.className = "closing-box";
    const label = document.createElement("p");
    label.className = "closing-text";
    const track = document.createElement("div");
    track.className = "closing-track";
    const fill = document.createElement("div");
    fill.className = "closing-fill";
    track.append(fill);
    box.append(label, track);
    scene.append(box);

    const setLabel = (n) => { label.textContent = `Сайт закриється через ${n} ${secondsWord(n)}`; };
    setLabel(Math.ceil(CLOSE_DELAY_MS / 1000));

    fill.style.transitionDuration = CLOSE_DELAY_MS + "ms";
    void fill.offsetWidth;
    fill.style.width = "0%";

    const start = performance.now();
    await new Promise((resolve) => {
      const timer = setInterval(() => {
        const left = CLOSE_DELAY_MS - (performance.now() - start);
        if (left <= 0) {
          clearInterval(timer);
          resolve();
          return;
        }
        setLabel(Math.ceil(left / 1000));
      }, 100);
    });

    document.body.classList.add("closing");
    await wait(1500);
    window.close();
    setTimeout(() => location.replace("about:blank"), 200);
  }

  function advance() {
    if (phase === "typing") skipTyping();
    else if (phase === "ready") nextLine();
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    advance();
  });

  document.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (phase === "choice" && /^[1-9]$/.test(e.key)) {
      const box = scene.querySelector(".choices");
      const opt = box && box._opts[Number(e.key) - 1];
      if (opt) pick(opt, box);
      return;
    }
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
      if (phase === "typing" || phase === "ready") {
        e.preventDefault();
        advance();
      }
    }
  });

  const CHECKPOINT_KEY = "storyCheckpoint";
  let checkpoint = null;
  try {
    if (/[?&]reset\b/.test(location.search)) localStorage.removeItem(CHECKPOINT_KEY);
    checkpoint = localStorage.getItem(CHECKPOINT_KEY);
  } catch (e) {  }

  if (checkpoint) {
    stage.remove();
    hint.remove();
    document.documentElement.classList.add("story-mode");
    const go = () => document.dispatchEvent(new CustomEvent("intro:done"));
    if (document.readyState === "complete") setTimeout(go, 0);
    else document.addEventListener("DOMContentLoaded", go);
  } else {
    setTimeout(nextLine, 900);
  }
})();