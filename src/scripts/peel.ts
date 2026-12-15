import { spring, renderCorner } from "./sticker-peel.js";
const desktop = matchMedia("(min-width: 901px) and (hover: hover) and (pointer: fine)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

export const defaults = {
  size: 15, curl: 15, round: 20, angle: 0, open: 440, close: 790, spring: 0.1,
  paper: "#f7f6ef", crease: "#cfcdc5", shadow: 0.25, blur: 4, dx: -1, dy: 3,
  curlStrength: 0.5, curlWidth: 1.4, curlSoftness: 1.15,
  ink: "#262626", print: 30, right: 20, bottom: 20, rotation: -49,
};
export const settings = { ...defaults };
const previews: ((progress: number | null) => void)[] = [];
export function preview(progress: number | null) {
  previews.forEach(update => update(progress));
}

document.querySelectorAll<HTMLElement>(".project-peel").forEach(layer => {
  const panel = layer.parentElement!;
  const link = panel.closest("a")!;
  const foil = layer.querySelector<HTMLElement>(".project-peel__foil")!;
  const paper = layer.querySelector<HTMLCanvasElement>("canvas")!;
  const state = { peel: 0, peelV: 0 };
  const s = settings;
  let frame = 0, pinned: number | null = null;

  function style() {
    layer.style.width = s.size + "%";
    for (const [key, value] of Object.entries(s)) {
      const unit = ["print","right","bottom"].includes(key) ? "%" :
        ["blur","dx","dy"].includes(key) ? "px" : key === "rotation" ? "deg" : "";
      layer.style.setProperty("--" + key, value + unit);
    }
  }

  function draw(p: number) {
    layer.style.visibility = p > 0 ? "visible" : "hidden";
    if (p <= 0) return;
    // Units are hundredths of the foil width. The mesh extends above and
    // left of the foil to accommodate the rolled-back corner.
    const angle = (45 + s.angle) * Math.PI / 180;
    const x = Math.cos(angle), y = Math.sin(angle);
    const distance = (100 * Math.min(x, y) + s.curl) * p;
    const ctx = paper.getContext("2d");
    const rendered = ctx && renderCorner(ctx, s, x, y, distance);
    paper.hidden = !rendered;
    // The frontmost edge of a cylinder lies one radius beyond its axis.
    const cut = Math.max(0, distance - s.curl);
    foil.style.clipPath = `polygon(100% ${100-cut/y}%,100% 100%,${100-cut/x}% 100%)`;
  }

  function settle(value: number) {
    state.peel = value;
    state.peelV = 0;
    draw(value);
  }

  function update(event?: Event) {
    cancelAnimationFrame(frame);
    if (!desktop.matches) return settle(0);
    if (pinned !== null) return settle(pinned);
    const target = event?.type === "peel-replay" || panel.matches(":hover") || link.matches(":focus-visible") ? 1 : 0;
    if (reduced.matches || (state.peel === target && !state.peelV)) return settle(target);
    let last = performance.now();
    const frequency = target ? 1320 / s.open : 1152 / s.close;
    const damping = Math.max(.32, (target ? .7 : .62) + (.65 - s.spring) * .45);
    function tick(now: number) {
      let dt = Math.min(.05, (now - last) / 1000);
      last = now;
      while (dt > 0) {
        const step = Math.min(dt, 1 / 180);
        spring(state, "peel", target, frequency, damping, step);
        dt -= step;
      }
      if (Math.abs(state.peel - target) < .001 && Math.abs(state.peelV) < .015)
        return settle(target);
      draw(Math.max(0, state.peel));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  style();
  panel.addEventListener("pointerenter", update);
  panel.addEventListener("pointerleave", update);
  link.addEventListener("focus", update);
  link.addEventListener("blur", update);
  desktop.addEventListener("change", update);
  reduced.addEventListener("change", update);
  if (import.meta.env.DEV) window.addEventListener("peel-replay", event => { pinned = null; update(event); });
  if (import.meta.env.DEV) previews.push(value => { pinned = value; style(); update(); });
});
