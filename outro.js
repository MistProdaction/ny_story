(() => {
  "use strict";

  const WORD_STEP_MS = 55;
  const LINES = [
    ["regis", "І це все?"],
    ["mist", "Ну так..."],
    ["mist", "А що, Вам прям так не сподобалася історія?"],
    ["regis", "Та не знаю..."],
    ["mist", "Ну хоча б трішки забули про те, що МОГЧ зникне на 5 місяців?"],
    ["regis", "Забув би, якби якийсь агент ОВЕХ мені не нагадував про це..."],
    ["mist", "Я? Агент ОВЕХ?"],
    ["mist", "Ні, Ви помиляєтеся..."],
    ["regis", "Чувак, твоє \"ні\" було не читким, тому я не вірю в це..."],
    ["mist", "Ой та все"],
  ];
  const NAMES = { mist: "Mist", regis: "Регіс (Ви)" };

  const open = document.getElementById("encore-btn");
  if (!open) return;

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = matchMedia("(pointer: coarse)").matches;
  let stage, hint, scene, timer;
  let index = 0;
  let phase = "off";

  function ready() {
    phase = "ready";
    hint.classList.add("show");
  }

  function next() {
    phase = "busy";
    hint.classList.remove("show");
    if (!scene) return render();
    scene.classList.add("leave");
    setTimeout(render, 360);
  }

  function render() {
    if (scene) scene.remove();
    const [who, text] = LINES[index++];

    scene = document.createElement("div");
    scene.className = "scene";
    const speaker = document.createElement("span");
    speaker.className = "speaker " + who;
    speaker.textContent = NAMES[who];
    const p = document.createElement("p");
    p.className = "words";
    const words = text.split(" ");
    words.forEach((word, i) => {
      const s = document.createElement("span");
      s.className = "w";
      s.style.setProperty("--i", i);
      s.textContent = word;
      p.append(s, " ");
    });
    if (reduce) scene.style.setProperty("--step", "0ms");
    scene.append(speaker, p, hint);
    stage.append(scene);

    phase = "typing";
    timer = setTimeout(ready, reduce ? 50 : 250 + words.length * WORD_STEP_MS + 800);
  }

  function advance() {
    if (phase === "typing") {
      clearTimeout(timer);
      scene.classList.add("skip");
      phase = "busy";
      timer = setTimeout(ready, 80);
    } else if (phase === "ready") {
      if (index < LINES.length) next();
      else closeSite();
    }
  }

  function closeSite() {
    phase = "closing";
    document.body.classList.add("closing");
    setTimeout(() => window.close(), 1500);
  }

  open.addEventListener("click", () => {
    if (phase !== "off") return;
    phase = "busy";
    open.blur();
    document.documentElement.classList.add("screen-open");

    stage = document.createElement("main");
    stage.id = "stage";
    stage.className = "encore-stage out";
    stage.setAttribute("aria-live", "polite");
    hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = isTouch ? "Торкніться екрана" : "[Space / Enter]";
    document.body.append(stage);
    void stage.offsetWidth;
    stage.classList.remove("out");
    setTimeout(next, 1200);
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest("#stage")) advance();
  });

  document.addEventListener("keydown", (e) => {
    if (phase === "off" || (e.key !== " " && e.key !== "Enter")) return;
    e.preventDefault();
    if (!e.repeat) advance();
  });
})();
