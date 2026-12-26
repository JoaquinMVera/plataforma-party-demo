// controller/src/dom.ts
function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

// godot/games/luz_roja/controller.ts
var SEND_MS = 50;
var FULL_SHAKE = 7;
var TOUCH_ENERGY = 0.7;
var DECAY = 0.8;
var mountRun = (root, api) => {
  const panel = element("div", "control");
  const pad = element("div", "pad");
  const mode = element("button");
  panel.append(pad, mode);
  root.append(panel);
  const motionReady = () => api.motion.status === "activo";
  let useMotion = motionReady();
  let held = false;
  let shake = 0;
  const refresh = () => {
    pad.textContent = useMotion ? "Verde: sacud\xED. Rojo: quieto." : "Verde: manten\xE9 apretado. Rojo: solt\xE1.";
    mode.textContent = useMotion ? "Usar el dedo" : "Usar movimiento";
    mode.hidden = !motionReady();
  };
  const hold = (value) => {
    held = value;
    pad.classList.toggle("held", held);
  };
  pad.onpointerdown = (event) => {
    pad.setPointerCapture(event.pointerId);
    hold(true);
  };
  pad.onpointerup = () => hold(false);
  pad.onpointercancel = () => hold(false);
  mode.onclick = () => {
    useMotion = !useMotion;
    refresh();
  };
  refresh();
  const unsubscribe = api.motion.subscribe(({ rx, ry, rz }) => {
    shake = Math.max(shake, Math.min(1, Math.hypot(rx, ry, rz) / FULL_SHAKE));
  });
  const timer = setInterval(() => {
    const touch = held ? TOUCH_ENERGY : 0;
    api.state("run", { energy: useMotion ? shake : touch });
    shake *= DECAY;
  }, SEND_MS);
  return () => {
    unsubscribe();
    clearInterval(timer);
  };
};
var controller_default = mountRun;
export {
  controller_default as default
};
