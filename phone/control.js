// controller/src/dom.ts
function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function textOf(value) {
  return typeof value === "string" ? value : "";
}

// controller/src/logo.ts
function logo() {
  const title = element("h1", "logo");
  const pad = element("img");
  pad.src = "./logo.svg";
  pad.alt = "";
  title.append(pad, "party");
  return title;
}

// controller/vendor/kaleydo/orient.ts
function qrot(q, v) {
  return qrotInto([0, 0, 0], q[0], q[1], q[2], q[3], v[0], v[1], v[2]);
}
function qrotInto(out, x, y, z, w, v0, v1, v2) {
  const ix = w * v0 + y * v2 - z * v1;
  const iy = w * v1 + z * v0 - x * v2;
  const iz = w * v2 + x * v1 - y * v0;
  const iw = -x * v0 - y * v1 - z * v2;
  out[0] = ix * w + iw * -x + iy * -z - iz * -y;
  out[1] = iy * w + iw * -y + iz * -x - ix * -z;
  out[2] = iz * w + iw * -z + ix * -y - iy * -x;
  return out;
}
function qconj(q) {
  return [-q[0], -q[1], -q[2], q[3]];
}
function quatFromEulerInto(out, alphaDeg, betaDeg, gammaDeg) {
  const d = Math.PI / 360;
  const cZ = Math.cos(alphaDeg * d), sZ = Math.sin(alphaDeg * d);
  const cX = Math.cos(betaDeg * d), sX = Math.sin(betaDeg * d);
  const cY = Math.cos(gammaDeg * d), sY = Math.sin(gammaDeg * d);
  out[0] = sX * cY * cZ - cX * sY * sZ;
  out[1] = cX * sY * cZ + sX * cY * sZ;
  out[2] = cX * cY * sZ + sX * sY * cZ;
  out[3] = cX * cY * cZ - sX * sY * sZ;
  return out;
}
var Orientation = class {
  q = [0, 0, 0, 1];
  have = false;
  /** heading (radians) of "towards the screen" in the earth frame */
  heading = null;
  lastEvent = 0;
  /** smoothed angular speed, rad/s */
  spin = 0;
  /** the OS reading, as a quaternion (scratch) */
  meas = [0, 0, 0, 1];
  /** OS-fused orientation arrived. */
  measure(alpha, beta, gamma, t) {
    if (beta == null || gamma == null) return;
    const m = quatFromEulerInto(this.meas, alpha ?? 0, beta, gamma);
    const k = this.spin < 2 ? 0.2 : this.spin > 6 ? 0.01 : 0.2 - (this.spin - 2) / 4 * 0.19;
    const q = this.q;
    if (!this.have) {
      q[0] = m[0];
      q[1] = m[1];
      q[2] = m[2];
      q[3] = m[3];
    } else {
      const a0 = q[0], a1 = q[1], a2 = q[2], a3 = q[3];
      let d = a0 * m[0] + a1 * m[1] + a2 * m[2] + a3 * m[3];
      const f = d < 0 ? -1 : 1;
      const b0 = f * m[0], b1 = f * m[1], b2 = f * m[2], b3 = f * m[3];
      d = Math.abs(d);
      let x, y, z, w;
      if (d > 0.9995) {
        x = a0 + (b0 - a0) * k;
        y = a1 + (b1 - a1) * k;
        z = a2 + (b2 - a2) * k;
        w = a3 + (b3 - a3) * k;
        const l0 = Math.hypot(x, y, z, w) || 1;
        x /= l0;
        y /= l0;
        z /= l0;
        w /= l0;
      } else {
        const th = Math.acos(d);
        const sn = Math.sin(th);
        const wa = Math.sin((1 - k) * th) / sn, wb = Math.sin(k * th) / sn;
        x = a0 * wa + b0 * wb;
        y = a1 * wa + b1 * wb;
        z = a2 * wa + b2 * wb;
        w = a3 * wa + b3 * wb;
      }
      const l = Math.hypot(x, y, z, w) || 1;
      q[0] = x / l;
      q[1] = y / l;
      q[2] = z / l;
      q[3] = w / l;
    }
    this.have = true;
    this.lastEvent = t;
  }
  /** Integrate body-frame angular velocity (rad/s) over dt seconds. */
  integrate(wx, wy, wz, dt) {
    const w = Math.hypot(wx, wy, wz);
    this.spin = w > this.spin ? w : this.spin + (w - this.spin) * Math.min(1, dt / 0.15);
    if (!this.have) return;
    const a = w * dt;
    if (a < 1e-9) return;
    const s = Math.sin(a / 2) / w;
    const q = this.q;
    const a0 = q[0], a1 = q[1], a2 = q[2], a3 = q[3];
    const b0 = wx * s, b1 = wy * s, b2 = wz * s, b3 = Math.cos(a / 2);
    const x = a3 * b0 + a0 * b3 + a1 * b2 - a2 * b1;
    const y = a3 * b1 - a0 * b2 + a1 * b3 + a2 * b0;
    const z = a3 * b2 + a0 * b1 - a1 * b0 + a2 * b3;
    const ww = a3 * b3 - a0 * b0 - a1 * b1 - a2 * b2;
    const l = Math.hypot(x, y, z, ww) || 1;
    q[0] = x / l;
    q[1] = y / l;
    q[2] = z / l;
    q[3] = ww / l;
  }
  /** true up, expressed in device coordinates */
  upDevice() {
    return qrot(qconj(this.q), [0, 0, 1]);
  }
  /** upDevice into out (no allocation) */
  upDeviceInto(out) {
    const q = this.q;
    return qrotInto(out, -q[0], -q[1], -q[2], q[3], 0, 0, 1);
  }
  toEarth(v) {
    return qrot(this.q, v);
  }
  /**
   * "I'm facing the screen right now." The phone's top points at it when it's
   * held flat or to be looked at; held upright (a sword's hilt, the screen to
   * your face) it's the back of the phone that does — so the two are added:
   * whichever way it's held between those, both lean towards the screen.
   */
  calibrate() {
    if (!this.have) return false;
    const f = this.facing();
    if (!f) return false;
    this.heading = Math.atan2(f[0], f[1]);
    return true;
  }
  /** the horizontal direction the phone says the player faces (earth frame), or null */
  facing() {
    const top = this.toEarth([0, 1, 0]);
    const back = this.toEarth([0, 0, -1]);
    const level = Math.hypot(top[0], top[1]);
    const wb = Math.min(1, Math.max(0, (0.85 - level) / 0.35));
    const x = top[0] + wb * back[0], y = top[1] + wb * back[1];
    return Math.hypot(x, y) < 0.3 ? null : [x, y];
  }
  /**
   * Keep "towards the screen" honest while playing (the sword duel): whenever
   * the phone is held still and faces within ~35° of the calibrated heading,
   * drift the heading a little towards it (a time constant of `tau` s). A
   * guard held across the body faces the same way (its back to the screen), so
   * it doesn't pull; a heading that was off, or has drifted, comes right.
   */
  autoCenter(dt, tau = 6) {
    if (!this.have || this.heading === null || this.spin > 1.2) return;
    const f = this.facing();
    if (!f) return;
    let d = Math.atan2(f[0], f[1]) - this.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 0.6) return;
    this.heading += d * Math.min(1, dt / tau);
  }
  /** earth → player frame (x right, y towards screen, z up) */
  toPlayer(v) {
    const h = this.heading ?? 0;
    const fx = Math.sin(h), fy = Math.cos(h);
    return [v[0] * fy - v[1] * fx, v[0] * fx + v[1] * fy, v[2]];
  }
  /** device vector → player frame */
  devToPlayer(v) {
    return this.toPlayer(this.toEarth(v));
  }
};
var GyroAxes = class {
  /** device axis i = sign[i] · raw[src[i]] (raw = alpha, beta, gamma) */
  src = [0, 1, 2];
  sign = [1, 1, 1];
  /** set once the evidence settled it */
  sure = false;
  /** the mapping's name, for logs ('xyz' = alpha x, beta y, gamma z) */
  name = "xyz";
  M = new Float64Array(9);
  // Σ (OS rotation)_i · (gyro rotation)_j
  eo = 0;
  // Σ |OS rotation|²
  eg = 0;
  q0 = null;
  q0buf = [0, 0, 0, 1];
  t0 = 0;
  acc = [0, 0, 0];
  acc2 = [0, 0, 0];
  dq = [0, 0, 0, 1];
  oq = [0, 0, 0];
  /** called when the evidence settles a mapping (to remember it for next time) */
  onSure = () => {
  };
  /** a mapping remembered from last time (as onSure gave it): used from the start, still checked */
  load(saved) {
    const m = /^([012])([012])([012]):([+-])([+-])([+-])$/.exec(saved);
    if (!m) return;
    const src = [+m[1], +m[2], +m[3]];
    if (new Set(src).size !== 3) return;
    this.src = src;
    this.sign = [m[4] === "-" ? -1 : 1, m[5] === "-" ? -1 : 1, m[6] === "-" ? -1 : 1];
    this.name = this.describe();
  }
  describe() {
    const [a, b, c] = this.src;
    const pos = this.sign.every((v) => v > 0);
    if (pos && a === 0 && b === 1 && c === 2) return "xyz";
    if (pos && a === 1 && b === 2 && c === 0) return "zxy";
    const n = ["alpha", "beta", "gamma"];
    return [0, 1, 2].map((i) => `${this.sign[i] < 0 ? "-" : ""}${n[this.src[i]]}\u2192${"xyz"[i]}`).join(" ");
  }
  /** raw rates (deg/s, as the event has them) → device-axis rad/s */
  map(alpha, beta, gamma) {
    return this.mapInto([0, 0, 0], alpha, beta, gamma);
  }
  /** map into out (no allocation) */
  mapInto(out, alpha, beta, gamma) {
    const k = Math.PI / 180;
    const src = this.src, sign = this.sign;
    out[0] = sign[0] * (src[0] === 0 ? alpha : src[0] === 1 ? beta : gamma) * k;
    out[1] = sign[1] * (src[1] === 0 ? alpha : src[1] === 1 ? beta : gamma) * k;
    out[2] = sign[2] * (src[2] === 0 ? alpha : src[2] === 1 ? beta : gamma) * k;
    return out;
  }
  /** a motion event's raw rates over dt s (what the gyro says the phone turned) */
  motion(alpha, beta, gamma, dt) {
    const k = Math.PI / 180 * dt;
    this.acc[0] += alpha * k;
    this.acc[1] += beta * k;
    this.acc[2] += gamma * k;
  }
  /** the OS's orientation (device → earth) arrived at time t (ms) */
  orient(q, t) {
    if (!this.q0 || t - this.t0 > 400) {
      this.restart(q, t);
      return;
    }
    if (t - this.t0 < 60) return;
    const c = this.q0;
    const a0 = -c[0], a1 = -c[1], a2 = -c[2], a3 = c[3];
    const d = this.dq;
    d[0] = a3 * q[0] + a0 * q[3] + a1 * q[2] - a2 * q[1];
    d[1] = a3 * q[1] - a0 * q[2] + a1 * q[3] + a2 * q[0];
    d[2] = a3 * q[2] + a0 * q[1] - a1 * q[0] + a2 * q[3];
    d[3] = a3 * q[3] - a0 * q[0] - a1 * q[1] - a2 * q[2];
    if (d[3] < 0) {
      d[0] = -d[0];
      d[1] = -d[1];
      d[2] = -d[2];
      d[3] = -d[3];
    }
    const s = Math.hypot(d[0], d[1], d[2]);
    const ang = 2 * Math.atan2(s, d[3]);
    const g = this.acc;
    const gl = Math.hypot(g[0], g[1], g[2]);
    this.restart(q, t);
    if (ang < 0.03 || ang > 1.5 || gl < 0.015) return;
    const o = this.oq;
    o[0] = d[0] / s * ang;
    o[1] = d[1] / s * ang;
    o[2] = d[2] / s * ang;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) this.M[i * 3 + j] += o[i] * g[j];
    this.eo += ang * ang;
    this.eg += gl * gl;
    this.decide();
  }
  restart(q, t) {
    const b = this.q0buf;
    b[0] = q[0];
    b[1] = q[1];
    b[2] = q[2];
    b[3] = q[3];
    this.q0 = b;
    this.t0 = t;
    const old = this.acc;
    this.acc = this.acc2;
    this.acc2 = old;
    this.acc[0] = this.acc[1] = this.acc[2] = 0;
  }
  /** the signed permutation that best turns the gyro's rotations into the OS's */
  decide() {
    const norm = Math.sqrt(this.eo * this.eg);
    if (this.eo < 0.08 || norm < 1e-9) return;
    let best = -Infinity, second = -Infinity;
    let bs = this.src, bg = this.sign;
    for (const p of PERMS) {
      const odd = (p[0] === 0 ? p[1] !== 1 : p[0] === 1 ? p[1] !== 2 : p[1] !== 0) ? 1 : 0;
      for (let m = 0; m < 8; m++) {
        const s0 = m & 1 ? -1 : 1, s1 = m & 2 ? -1 : 1, s2 = m & 4 ? -1 : 1;
        const flips = (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0);
        if ((flips + odd) % 2) continue;
        const sc = (s0 * this.M[p[0]] + s1 * this.M[3 + p[1]] + s2 * this.M[6 + p[2]]) / norm;
        if (sc > best) {
          second = best;
          best = sc;
          bs = p;
          bg = [s0, s1, s2];
        } else if (sc > second) second = sc;
      }
    }
    if (best > 0.7 && best - second > 0.3) {
      const was = this.sure ? `${this.src.join("")}:${this.sign.map((v) => v < 0 ? "-" : "+").join("")}` : "";
      this.src = [bs[0], bs[1], bs[2]];
      this.sign = bg;
      this.sure = true;
      this.name = this.describe();
      const now = `${this.src.join("")}:${this.sign.map((v) => v < 0 ? "-" : "+").join("")}`;
      if (now !== was) this.onSure(now);
    }
    if (this.eo > 40) {
      for (let i = 0; i < 9; i++) this.M[i] *= 0.5;
      this.eo *= 0.5;
      this.eg *= 0.5;
    }
  }
};
var PERMS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0]
];

// controller/vendor/kaleydo/pipeline.ts
var MotionFront = class {
  orient = new Orientation();
  axes = new GyroAxes();
  lastT = 0;
  prev = [0, 0, 0];
  // (scratch, and the one Motion every event refills)
  rate = [0, 0, 0];
  eq = [0, 0, 0, 1];
  out = {
    t: 0,
    dt: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    q: void 0,
    ax: 0,
    ay: 0,
    az: 0,
    hasAcc: false,
    igx: 0,
    igy: 0,
    igz: 0,
    hasIg: false
  };
  outQ = [0, 0, 0, 1];
  /** a deviceorientation event */
  orientEvent(o) {
    this.orient.measure(o.alpha, o.beta, o.gamma, o.t);
    if (o.beta != null && o.gamma != null) this.axes.orient(quatFromEulerInto(this.eq, o.alpha ?? 0, o.beta, o.gamma), o.t);
  }
  /**
   * A devicemotion event (null: it carried no rotation rate). The Motion returned is the same
   * object every time, refilled: it (and its q) is good until the next call, so read it, don't
   * keep it.
   */
  motionEvent(m) {
    if (m.ra == null && m.rb == null) return null;
    const ra = m.ra ?? 0, rb = m.rb ?? 0, rg = m.rg ?? 0;
    const dt = this.lastT ? Math.min(0.05, Math.max(0, (m.t - this.lastT) / 1e3)) : 1 / 60;
    this.lastT = m.t;
    this.axes.motion(ra, rb, rg, dt);
    const r = this.axes.mapInto(this.rate, ra, rb, rg);
    const rx = r[0], ry = r[1], rz = r[2];
    const p = this.prev;
    this.orient.integrate((rx + p[0]) / 2, (ry + p[1]) / 2, (rz + p[2]) / 2, dt);
    p[0] = rx;
    p[1] = ry;
    p[2] = rz;
    const o = this.orient;
    const out = this.out;
    out.t = m.t;
    out.dt = dt;
    out.rx = rx;
    out.ry = ry;
    out.rz = rz;
    if (o.have) {
      const q = this.outQ;
      q[0] = o.q[0];
      q[1] = o.q[1];
      q[2] = o.q[2];
      q[3] = o.q[3];
      out.q = q;
    } else out.q = void 0;
    out.hasAcc = m.ax != null;
    out.hasIg = m.gx != null;
    out.ax = m.ax ?? 0;
    out.ay = m.ay ?? 0;
    out.az = m.az ?? 0;
    out.igx = m.gx ?? 0;
    out.igy = m.gy ?? 0;
    out.igz = m.gz ?? 0;
    return out;
  }
};
function bowlSample(m, out = { t: 0, rx: 0, ry: 0, rz: 0 }) {
  out.t = m.t;
  out.rx = m.rx;
  out.ry = m.ry;
  out.rz = m.rz;
  out.q = m.q;
  const acc = m.hasAcc && m.hasIg;
  out.ax = acc ? m.ax : void 0;
  out.ay = acc ? m.ay : void 0;
  out.az = acc ? m.az : void 0;
  out.gx = acc ? m.igx - m.ax : void 0;
  out.gy = acc ? m.igy - m.ay : void 0;
  out.gz = acc ? m.igz - m.az : void 0;
  return out;
}
function rawMotion(e, t, out = { t: 0, ra: null, rb: null, rg: null }) {
  const r = e.rotationRate, a = e.acceleration, g = e.accelerationIncludingGravity;
  out.t = t;
  out.ra = (r == null ? void 0 : r.alpha) ?? null;
  out.rb = (r == null ? void 0 : r.beta) ?? null;
  out.rg = (r == null ? void 0 : r.gamma) ?? null;
  out.ax = (a == null ? void 0 : a.x) ?? null;
  out.ay = (a == null ? void 0 : a.y) ?? null;
  out.az = (a == null ? void 0 : a.z) ?? null;
  out.gx = (g == null ? void 0 : g.x) ?? null;
  out.gy = (g == null ? void 0 : g.y) ?? null;
  out.gz = (g == null ? void 0 : g.z) ?? null;
  return out;
}

// controller/src/motion/motion-source.ts
var STALE_MS = 1e3;
var MAX_CAPTURE = 12e3;
var MotionSource = class {
  front = new MotionFront();
  hz = 0;
  recording = null;
  lastSample = -Infinity;
  samples = 0;
  denied = false;
  started = false;
  listeners = /* @__PURE__ */ new Set();
  get status() {
    if (!window.isSecureContext) return "inseguro";
    if (!("DeviceMotionEvent" in window)) return "sin sensores";
    if (this.denied) return "denegado";
    return performance.now() - this.lastSample < STALE_MS ? "activo" : "esperando";
  }
  async start() {
    if (this.started || !window.isSecureContext || !("DeviceMotionEvent" in window)) return;
    const gate = DeviceMotionEvent;
    if (gate.requestPermission) {
      const answer = await gate.requestPermission().catch(() => "denied");
      this.denied = answer !== "granted";
      if (this.denied) return;
    }
    this.started = true;
    window.addEventListener("devicemotion", (event) => this.motion(event));
    window.addEventListener("deviceorientation", (event) => this.orientation(event));
    setInterval(() => {
      this.hz = this.samples;
      this.samples = 0;
    }, 1e3);
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  mark(kind) {
    this.record({ kind, value: { t: performance.now() } });
  }
  motion(event) {
    const raw = rawMotion(event, performance.now());
    const motion2 = this.front.motionEvent(raw);
    if (!motion2) return;
    this.lastSample = raw.t;
    this.samples += 1;
    this.record({ kind: "motion", value: raw });
    for (const listener of this.listeners) listener(motion2);
  }
  orientation(event) {
    const raw = { t: performance.now(), alpha: event.alpha, beta: event.beta, gamma: event.gamma };
    this.front.orientEvent(raw);
    this.record({ kind: "orient", value: raw });
  }
  record(entry) {
    if (this.recording && this.recording.length < MAX_CAPTURE) this.recording.push(entry);
  }
};

// controller/src/controls/heading.ts
function heading(config) {
  const parts = [];
  if (config.title) parts.push(element("h2", "", textOf(config.title)));
  if (config.text) parts.push(element("p", "", textOf(config.text)));
  return parts;
}

// controller/src/controls/buttons.ts
var mountButtons = (root2, api) => {
  const panel = element("div", "control");
  panel.append(...heading(api.config));
  const options = Array.isArray(api.config.options) ? api.config.options : [];
  const buttons = options.map((option) => {
    const button = element("button", "", textOf(option.label));
    button.onclick = () => {
      for (const other of buttons) other.disabled = true;
      button.classList.add("primary");
      api.event("select", { id: textOf(option.id) });
    };
    return button;
  });
  panel.append(...buttons);
  root2.append(panel);
  return () => {
  };
};

// controller/src/controls/gamepad.ts
var SEND_MS = 33;
var KEEPALIVE_MS = 150;
var REACH = 70;
var mountGamepad = (root2, api) => {
  const pad = element("div", "gamepad");
  const stick = element("div", "pad stick");
  const knob = element("div", "knob");
  const action = element("button", "action", textOf(api.config.action) || "A");
  stick.append(knob);
  pad.append(stick, action);
  root2.append(pad);
  let pointer2 = -1;
  let origin = { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  let sent = "";
  let sentAt = 0;
  const move = (event) => {
    if (event.pointerId !== pointer2) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    const scale = 1 / Math.max(REACH, Math.hypot(dx, dy));
    x = dx * scale;
    y = dy * scale;
    knob.style.transform = `translate(calc(-50% + ${x * REACH}px), calc(-50% + ${y * REACH}px))`;
  };
  const release = (event) => {
    if (event.pointerId !== pointer2) return;
    pointer2 = -1;
    x = 0;
    y = 0;
    knob.style.cssText = "";
  };
  stick.onpointerdown = (event) => {
    if (pointer2 !== -1) return;
    pointer2 = event.pointerId;
    stick.setPointerCapture(pointer2);
    origin = { x: event.clientX, y: event.clientY };
    const box = stick.getBoundingClientRect();
    knob.style.left = `${event.clientX - box.left}px`;
    knob.style.top = `${event.clientY - box.top}px`;
  };
  stick.onpointermove = move;
  stick.onpointerup = release;
  stick.onpointercancel = release;
  action.onpointerdown = () => api.event("action");
  const timer = setInterval(() => {
    const now = performance.now();
    const next = `${x.toFixed(2)},${y.toFixed(2)}`;
    if (next === sent && now - sentAt < KEEPALIVE_MS) return;
    sent = next;
    sentAt = now;
    api.state("move", { x, y });
  }, SEND_MS);
  return () => clearInterval(timer);
};

// controller/src/controls/remote/button-surface.ts
var REPEAT_DELAY_MS = 400;
var REPEAT_MS = 160;
var ARROWS = [
  { dir: "up", label: "Arriba" },
  { dir: "left", label: "Izquierda" },
  { dir: "right", label: "Derecha" },
  { dir: "down", label: "Abajo" }
];
var mountButtonSurface = (root2, api) => {
  const cross2 = element("div", "cross");
  let timer = 0;
  const stop = () => clearTimeout(timer);
  for (const { dir, label } of ARROWS) {
    const arrow = element("button", `arrow ${dir}`);
    arrow.setAttribute("aria-label", label);
    const press = (wait) => {
      api.event("nav", { dir });
      timer = window.setTimeout(() => press(REPEAT_MS), wait);
    };
    arrow.onpointerdown = () => {
      stop();
      press(REPEAT_DELAY_MS);
    };
    arrow.onpointerup = stop;
    arrow.onpointerleave = stop;
    arrow.onpointercancel = stop;
    cross2.append(arrow);
  }
  const ok = element("button", "ok", "OK");
  ok.onclick = () => api.event("ok");
  cross2.append(ok);
  root2.append(cross2);
  return stop;
};

// controller/src/controls/remote/game-choice.ts
function gameChoices(config) {
  const options = Array.isArray(config.options) ? config.options : [];
  return options.map((option) => ({
    id: textOf(option.id),
    label: textOf(option.label),
    category: textOf(option.category),
    gesture: textOf(option.gesture),
    colors: Array.isArray(option.colors) ? option.colors.map(textOf) : []
  }));
}

// controller/src/controls/remote/game-list.ts
var ALL = "Todos";
var plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
var mountGameList = (root2, api) => {
  const games = gameChoices(api.config);
  const categories = Array.isArray(api.config.categories) ? api.config.categories.map(textOf) : [ALL];
  let category = ALL;
  let shown = games;
  let focused = games.find((game) => game.id === textOf(api.config.focused)) ?? games[0];
  const search = element("input");
  search.type = "search";
  search.placeholder = "Buscar juego";
  search.setAttribute("aria-label", "Buscar juego");
  const tabs = element("div", "tabs");
  const grid = element("div", "grid");
  const stepper = element("div", "stepper");
  const previous = element("button", "", "\u2039");
  previous.setAttribute("aria-label", "Anterior");
  const gesture = element("small");
  const next = element("button", "", "\u203A");
  next.setAttribute("aria-label", "Siguiente");
  const play = element("button", "primary");
  stepper.append(previous, gesture, next);
  root2.append(search, tabs, grid, stepper, play);
  const tiles = new Map(games.map((game) => [game, tile(game, () => focus(game))]));
  const paint = () => {
    for (const [game, node] of tiles) node.classList.toggle("on", game === focused);
    const hasGames = shown.length > 0;
    stepper.hidden = !hasGames;
    gesture.textContent = hasGames ? focused.gesture : "";
    play.textContent = hasGames ? `Jugar a ${focused.label}` : "Ver todos";
  };
  const focus = (game) => {
    focused = game;
    api.event("focus", { id: game.id });
    paint();
    tiles.get(game).scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const filter = () => {
    const wanted = plain(search.value);
    shown = games.filter((game) => (category === ALL || game.category === category) && plain(game.label).includes(wanted));
    grid.replaceChildren(...shown.map((game) => tiles.get(game)));
    if (!shown.length) grid.append(element("p", "", "No encontramos ese juego."));
    for (const tab of tabs.children) tab.classList.toggle("on", tab.textContent === category);
    if (shown.length && !shown.includes(focused)) focus(shown[0]);
    else paint();
  };
  const choose = (name) => {
    category = name;
    search.value = "";
    filter();
  };
  const step = (by) => focus(shown[(shown.indexOf(focused) + by + shown.length) % shown.length]);
  tabs.append(
    ...categories.map((name) => {
      const tab = element("button", "", name);
      tab.onclick = () => choose(name);
      return tab;
    })
  );
  search.oninput = filter;
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  play.onclick = () => shown.length ? api.event("select", { id: focused.id }) : choose(ALL);
  filter();
  return () => {
  };
};
function tile(game, onPick) {
  const node = element("button", "tile");
  const art = element("img");
  art.src = `./covers/${game.id}.svg`;
  art.alt = "";
  node.style.setProperty("--light", game.colors[0] ?? "");
  node.style.setProperty("--dark", game.colors[1] ?? "");
  node.append(art, game.label);
  node.onclick = onPick;
  return node;
}

// controller/src/motion/pointer.ts
var YAW_REACH = 0.38;
var PITCH_REACH = 0.24;
var clamp = (value) => Math.max(-1, Math.min(1, value));
var wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
var Pointer = class {
  center = null;
  recenter() {
    this.center = null;
  }
  aim(orientation) {
    const [east, north, up] = qrot(orientation, [0, 1, 0]);
    const yaw = Math.atan2(east, north);
    const pitch = Math.asin(clamp(up));
    this.center ??= { yaw, pitch };
    return {
      x: clamp(wrap(yaw - this.center.yaw) / YAW_REACH),
      y: clamp((this.center.pitch - pitch) / PITCH_REACH)
    };
  }
};

// controller/src/controls/remote/point-surface.ts
var SEND_MS2 = 33;
var pointer = new Pointer();
var mountPointSurface = (root2, api) => {
  const pad = element("button", "pad", "Apunt\xE1 a la tele y toc\xE1 para elegir");
  const center = element("button", "", "Centrar");
  pad.onclick = () => api.event("ok");
  center.onclick = () => pointer.recenter();
  root2.append(pad, center);
  let position = null;
  const unsubscribe = api.motion.subscribe(({ q }) => {
    if (q) position = pointer.aim(q);
  });
  const timer = setInterval(() => {
    if (position) api.state("point", position);
    position = null;
  }, SEND_MS2);
  return () => {
    unsubscribe();
    clearInterval(timer);
  };
};

// controller/src/controls/remote/swipe-surface.ts
var STEP = 55;
var TAP_REACH = 12;
var mountSwipeSurface = (root2, api) => {
  const pad = element("div", "pad", "Desliz\xE1 para moverte y toc\xE1 para elegir");
  root2.append(pad);
  let pointer2 = -1;
  let start = { x: 0, y: 0 };
  let last = start;
  let moved = false;
  const end = (event) => {
    if (event.pointerId !== pointer2) return false;
    pointer2 = -1;
    pad.classList.remove("held");
    return true;
  };
  pad.onpointerdown = (event) => {
    if (pointer2 !== -1) return;
    pointer2 = event.pointerId;
    pad.setPointerCapture(pointer2);
    pad.classList.add("held");
    start = last = { x: event.clientX, y: event.clientY };
    moved = false;
  };
  pad.onpointermove = (event) => {
    if (event.pointerId !== pointer2) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_REACH) moved = true;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < STEP) return;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    api.event("nav", { dir: horizontal ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up" });
    last = { x: event.clientX, y: event.clientY };
  };
  pad.onpointerup = (event) => {
    if (end(event) && !moved) api.event("ok");
  };
  pad.onpointercancel = end;
  return () => {
  };
};

// controller/src/controls/remote/remote.ts
var MODE_KEY = "party-remote-mode";
var CHECK_MS = 250;
var DEFAULT_MODE = "list";
var MODES = {
  list: { label: "Juegos", mount: mountGameList },
  point: { label: "Apuntar", mount: mountPointSurface },
  swipe: { label: "Deslizar", mount: mountSwipeSurface },
  buttons: { label: "Botones", mount: mountButtonSurface }
};
var mountRemote = (root2, api) => {
  const panel = element("div", "control remote");
  const tabs = element("div", "modes");
  const surface = element("div", "surface");
  const back = element("button", "", "Volver");
  back.onclick = () => api.event("back");
  panel.append(...heading({ title: api.config.title }), tabs, surface, back);
  root2.append(panel);
  const saved = localStorage.getItem(MODE_KEY) ?? "";
  let wanted = saved in MODES ? saved : DEFAULT_MODE;
  let current = "";
  let unmount = () => {
  };
  const buttons = Object.entries(MODES).map(([id, { label }]) => {
    const button = element("button", "", label);
    button.onclick = () => {
      wanted = id;
      localStorage.setItem(MODE_KEY, id);
      refresh();
    };
    tabs.append(button);
    return { id, button };
  });
  const refresh = () => {
    const canPoint = api.motion.status === "activo";
    const mode = wanted === "point" && !canPoint ? DEFAULT_MODE : wanted;
    for (const { id, button } of buttons) {
      button.disabled = id === "point" && !canPoint;
      button.classList.toggle("on", id === mode);
    }
    if (mode === current) return;
    current = mode;
    back.hidden = mode === "list";
    unmount();
    surface.replaceChildren();
    unmount = MODES[mode].mount(surface, api);
  };
  refresh();
  const timer = setInterval(refresh, CHECK_MS);
  return () => {
    clearInterval(timer);
    unmount();
  };
};

// controller/vendor/kaleydo/bowl.ts
var clamp2 = (v, a, b) => v < a ? a : v > b ? b : v;
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
var without = (v, u) => {
  const k = dot(v, u);
  return [v[0] - k * u[0], v[1] - k * u[1], v[2] - k * u[2]];
};
function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ];
}
var qconj2 = (q) => [-q[0], -q[1], -q[2], q[3]];
var N = 256;
var ARM_LENGTH = 0.65;
var SPEED_WIN = 120;
var AXIS_WIN = 300;
var SPIN_WIN = 100;
var TWIST_DEAD = 0.8;
var TWIST_NOISE = 0.3;
var TWIST_FULL = 6;
var MAX_ANGLE = 0.2;
var MIN_LINE = 1.5;
var BACK_RATE = 1.5;
var BACK_MS = 150;
var BACK_TURN = 0.6;
var MIN_SPEED = 2.5;
var MAX_SPEED = 10.5;
var ARM_FRONT = 1.1;
var ARM_MAX = 2.2;
var PULL_MEMORY = 0.35;
var PULL_RATE = 1.8;
function ballSpeed(hand) {
  const lin = MIN_SPEED + 0.85 * Math.max(0, hand);
  const knee = 9;
  if (lin <= knee) return lin;
  const room = MAX_SPEED - knee;
  return knee + room * (1 - Math.exp(-(lin - knee) / room));
}
function twistToSpin(w) {
  const a = Math.abs(w);
  return a <= TWIST_DEAD ? 0 : Math.sign(w) * Math.min(1, (a - TWIST_DEAD) / (TWIST_FULL - TWIST_DEAD));
}
var BowlDetector = class {
  /** 0.75 = needs big swings … 1.35 = light swings roll just as fast (the remote's setting) */
  sensitivity = 1;
  /** calibrated heading of "towards the screen" in the earth frame (Orientation.heading) */
  heading = null;
  /** live horizontal angular speed (rad/s), for the swing meter */
  live = 0;
  // ring buffer: time, device-axis rates, the fused orientation, and our own
  // gyro-only orientation chain (see measure())
  T = new Float64Array(N);
  R = new Float64Array(N * 3);
  Q = new Float64Array(N * 4);
  HQ = new Uint8Array(N);
  G = new Float64Array(N * 4);
  head = 0;
  count = 0;
  lastT = 0;
  gyro = [0, 0, 0, 1];
  prevR = [0, 0, 0];
  prevWx = 0;
  prevWh = 0;
  lastQ = null;
  held = false;
  tGrip = 0;
  armAngle = 0;
  // the arm (hand → shoulder) in device axes as the swing's pull shows it,
  // summed with recent readings counting most, and how much there is of it
  fore = [0, 0, 0];
  foreW = 0;
  pulls = [];
  /**
   * Forget the motion so far: for when the detector has been left unfed (the phone was in another
   * sport) and its ring holds old motion. A fresh detector, as it were.
   */
  reset() {
    this.count = 0;
    this.head = 0;
    this.lastT = 0;
    this.gyro = [0, 0, 0, 1];
    this.prevR = [0, 0, 0];
    this.prevWx = this.prevWh = 0;
    this.live = 0;
    this.lastQ = null;
    this.held = false;
    this.tGrip = 0;
    this.armAngle = 0;
    this.fore = [0, 0, 0];
    this.foreW = 0;
    this.pulls = [];
  }
  /** the grip is down (the ball is in the hand) */
  get gripping() {
    return this.held;
  }
  /** the arm's pendulum angle while gripping, radians: 0 hanging, + forward/up, − behind */
  get arm() {
    return this.armAngle;
  }
  idx(back) {
    return (this.head - 1 - back + N * 4) % N;
  }
  /** earth → player frame (Orientation.toPlayer) */
  toPlayer(v) {
    const h = this.heading ?? 0;
    const fx = Math.sin(h), fy = Math.cos(h);
    return [v[0] * fy - v[1] * fx, v[0] * fx + v[1] * fy, v[2]];
  }
  /** the arm (hand → shoulder) in device axes, once the swing has shown it clearly */
  foreArm() {
    if (this.foreW < 0.4 || Math.hypot(...this.fore) < 0.7 * this.foreW) return null;
    return unit(this.fore);
  }
  push(s) {
    const dt = this.lastT ? clamp2((s.t - this.lastT) / 1e3, 0, 0.05) : 0;
    const mx = (s.rx + this.prevR[0]) / 2, my = (s.ry + this.prevR[1]) / 2, mz = (s.rz + this.prevR[2]) / 2;
    const w = Math.hypot(mx, my, mz);
    if (w * dt > 1e-9) {
      const sn = Math.sin(w * dt / 2) / w;
      const g = qmul(this.gyro, [mx * sn, my * sn, mz * sn, Math.cos(w * dt / 2)]);
      const l = Math.hypot(g[0], g[1], g[2], g[3]);
      this.gyro = [g[0] / l, g[1] / l, g[2] / l, g[3] / l];
    }
    this.prevR = [s.rx, s.ry, s.rz];
    let wx, wy;
    if (s.q) [wx, wy] = this.toPlayer(qrot(s.q, [s.rx, s.ry, s.rz]));
    else {
      wx = Math.hypot(s.rx, s.ry, s.rz);
      wy = 0;
    }
    if (this.held && s.q) {
      const from = Math.max(this.lastT, this.tGrip);
      const span = clamp2((s.t - from) / 1e3, 0, 0.05);
      const w0 = this.lastT && this.lastT >= this.tGrip - 50 ? this.prevWx : wx;
      this.armAngle = clamp2(this.armAngle + (w0 + wx) / 2 * span, -ARM_MAX, ARM_MAX);
      this.armFromPull(s, span);
    }
    if (s.q) this.lastQ = [s.q[0], s.q[1], s.q[2], s.q[3]];
    const i = this.head;
    this.T[i] = s.t;
    this.R.set([s.rx, s.ry, s.rz], i * 3);
    if (s.q) {
      this.Q.set(s.q, i * 4);
      this.HQ[i] = 1;
    } else this.HQ[i] = 0;
    this.G.set(this.gyro, i * 4);
    this.head = (this.head + 1) % N;
    this.count = Math.min(N, this.count + 1);
    const wh = Math.hypot(wx, wy);
    this.live = 0.6 * wh + 0.4 * this.prevWh;
    this.prevWh = wh;
    this.prevWx = wx;
    this.lastT = s.t;
  }
  /**
   * Where the arm is at the grip, from how the phone is held — a guess, which
   * the swing corrects. The screen turned up or towards the face: held out in
   * front to be looked at (the ball at the chest). Otherwise by the phone's
   * top: pointing down, it lies along the fingers and the arm follows it
   * (straight down = hanging, tipped forwards or back = the arm swung that
   * way); pointing up, it points up the arm, the same the other way round;
   * about level: held out in front.
   */
  armGuess(q) {
    const n = this.toPlayer(qrot(q, [0, 0, 1]));
    const top = this.toPlayer(qrot(q, [0, 1, 0]));
    const facing = this.heading === null ? n[2] : Math.max(n[2], (n[2] - n[1]) / Math.SQRT2);
    if (facing > 0.35 || Math.abs(top[2]) < 0.3) return ARM_FRONT;
    return clamp2(top[2] < 0 ? Math.atan2(top[1], -top[2]) : Math.atan2(-top[1], top[2]), -ARM_MAX, ARM_MAX);
  }
  /**
   * A swinging arm pulls the hand towards the shoulder (centripetal, s²·R) and
   * pushes it along as it speeds up (ṡ·R): a = R·(s²·u − ṡ·(L × u)), with L
   * the swing's axis and u the arm (hand → shoulder). So while the arm swings,
   * the accelerometer shows which way the arm runs through the phone — fixed,
   * as the phone sits rigidly in the hand — and with the orientation, where
   * the arm is. The guess from the grip gives way to it within a fraction of
   * a second of swinging.
   */
  armFromPull(s, dt) {
    const keep = Math.exp(-dt / PULL_MEMORY);
    this.fore = [this.fore[0] * keep, this.fore[1] * keep, this.fore[2] * keep];
    this.foreW *= keep;
    const q = s.q;
    if (s.ax !== void 0 && s.gx !== void 0) {
      const up = qrot(qconj2(q), [0, 0, 1]);
      const gu = s.gx * up[0] + (s.gy ?? 0) * up[1] + (s.gz ?? 0) * up[2];
      if (Math.abs(gu) > 4) {
        const sg = gu > 0 ? 1 : -1;
        this.pulls.push({ t: s.t, w: [s.rx, s.ry, s.rz], a: [sg * s.ax, sg * (s.ay ?? 0), sg * (s.az ?? 0)] });
        if (this.pulls.length > 3) this.pulls.shift();
        if (this.pulls.length === 3) this.readPull();
      }
    }
    const f = this.foreArm();
    if (f) {
      const u = this.toPlayer(qrot(q, f));
      const target = Math.atan2(-u[1], u[2]);
      const k = (1 - Math.exp(-dt / 0.05)) * Math.min(1, this.foreW / 0.4);
      const lim = (4 + 2 * Math.hypot(s.rx, s.ry, s.rz)) * dt;
      this.armAngle = clamp2(this.armAngle + clamp2((target - this.armAngle) * k, -lim, lim), -ARM_MAX, ARM_MAX);
    }
  }
  /** the middle of the last three samples: its swing axis, its pull, and (from its neighbours) how fast the swing sped up */
  readPull() {
    const [p0, p1, p2] = this.pulls;
    const f = this.foreArm();
    const swing = (w) => f ? without(w, f) : w;
    const w1 = swing(p1.w);
    const sp = Math.hypot(...w1);
    const span = (p2.t - p0.t) / 1e3;
    const am1 = Math.hypot(...p1.a);
    if (sp < PULL_RATE || span <= 0 || am1 < 1 || Math.max(Math.abs(p1.a[0]), Math.abs(p1.a[1]), Math.abs(p1.a[2])) > 70) return;
    if (Math.abs(dot(w1, p1.a)) > 0.2 * sp * am1) return;
    const L = [w1[0] / sp, w1[1] / sp, w1[2] / sp];
    const sd = (Math.hypot(...swing(p2.w)) - Math.hypot(...swing(p0.w))) / span;
    const ap = without(p1.a, L);
    const am = Math.hypot(...ap);
    const r = am / Math.hypot(sp * sp, sd);
    if (am < 2.5 || r < 0.25 || r > 1.3) return;
    const ph = Math.atan2(-sd, sp * sp);
    const ah = [ap[0] / am, ap[1] / am, ap[2] / am];
    const x = cross(L, ah);
    const c = Math.cos(ph), sn = Math.sin(ph);
    const wgt = sp * sp * (span / 2);
    for (let k = 0; k < 3; k++) this.fore[k] += (ah[k] * c - x[k] * sn) * wgt;
    this.foreW += wgt;
  }
  /** The grip went down: the ball is picked up. */
  grip(t = this.lastT) {
    this.held = true;
    this.tGrip = t;
    this.armAngle = this.lastQ ? this.armGuess(this.lastQ) : 0;
    this.fore = [0, 0, 0];
    this.foreW = 0;
    this.pulls = [];
  }
  /** Drop the grip without throwing (e.g. the game left the bowling screen). */
  cancel() {
    this.held = false;
  }
  /** The grip was let go at time t (ms): the throw. */
  release(t = this.lastT) {
    this.held = false;
    return this.measure(t);
  }
  /** What letting go at time t would throw, without changing any state. */
  measure(t = this.lastT) {
    const { T, R, Q, HQ, G } = this;
    const since = this.tGrip ? this.tGrip - 50 : -Infinity;
    const from = Math.min(t - AXIS_WIN, since);
    const all = [];
    let n = 0;
    for (let b = 0; b < this.count; b++) {
      const j = this.idx(b);
      if (T[j] > t) continue;
      if (T[j] < from) break;
      all.push(j);
      if (t - T[j] <= AXIS_WIN) n = all.length;
    }
    if (!n) return { speed: MIN_SPEED, angle: 0, spin: 0, peak: 0, twist: 0, ref: null };
    const q4 = (A, j) => [A[j * 4], A[j * 4 + 1], A[j * 4 + 2], A[j * 4 + 3]];
    const h = this.heading ?? 0;
    const turn = [0, 0, Math.sin(h / 2), Math.cos(h / 2)];
    const anchor = HQ[all[0]] ? qmul(turn, qmul(q4(Q, all[0]), qconj2(q4(G, all[0])))) : null;
    const P = [];
    const W = [];
    for (const j of all) {
      const r = [R[j * 3], R[j * 3 + 1], R[j * 3 + 2]];
      if (anchor) {
        const p = qmul(anchor, q4(G, j));
        P.push(p);
        W.push(qrot(p, r));
      } else {
        P.push([0, 0, 0, 1]);
        W.push([Math.hypot(...r), 0, 0]);
      }
    }
    let fast = 0, refX = 1, refY = 0;
    for (let i = 0; i < n; i++) {
      const m2 = Math.hypot(W[i][0], W[i][1]);
      if (m2 > fast) {
        fast = m2;
        refX = W[i][0];
        refY = W[i][1];
      }
    }
    const free = (i, arm2) => {
      const w = W[i];
      if (!arm2) return w;
      return without(w, qrot(P[i], arm2));
    };
    const weight = W.slice(0, n).map((w) => Math.min(1, Math.hypot(w[0], w[1]) / (0.5 * fast || 1)) ** 2);
    const fit = (arm2) => {
      let sx = 0, sy = 0, sz2 = 0, m00 = 0, m01 = 0, m02 = 0, m11 = 0, m12 = 0, m22 = 0;
      for (let i = 0; i < n; i++) {
        const [vx, vy, vz] = free(i, arm2);
        const k = weight[i];
        const f = (vx * refX + vy * refY >= 0 ? 1 : -1) * k;
        sx += f * vx;
        sy += f * vy;
        sz2 += f * vz;
        m00 += k * vx * vx;
        m01 += k * vx * vy;
        m02 += k * vx * vz;
        m11 += k * vy * vy;
        m12 += k * vy * vz;
        m22 += k * vz * vz;
      }
      const sl = Math.hypot(sx, sy, sz2) || 1;
      const ax = sx / sl, ay = sy / sl, az = sz2 / sl;
      const res = m00 + m11 + m22 - (ax * ax * m00 + ay * ay * m11 + az * az * m22 + 2 * (ax * ay * m01 + ax * az * m02 + ay * az * m12));
      const hl = Math.hypot(ax, ay) || 1;
      return { res, lx: ax / hl, ly: ay / hl };
    };
    const plain2 = fit(null);
    let best = plain2;
    let arm = null;
    const nw = weight.reduce((a, b) => a + b, 0);
    if (anchor && fast > 1e-3 && plain2.res > nw * TWIST_NOISE * TWIST_NOISE) {
      const back = qconj2(P[0]);
      const { lx, ly } = best;
      const at = (th, ps) => {
        const c = Math.cos(ps), sn = Math.sin(ps), st = Math.sin(th);
        return qrot(back, [c * st * ly + sn * lx, -c * st * lx + sn * ly, c * Math.cos(th)]);
      };
      const grid = [];
      for (let i = 0; i < 27; i++) for (let j = 0; j < 9; j++) grid.push({ th: -1 + i * 0.1, ps: -0.6 + j * 0.15, res: fit(at(-1 + i * 0.1, -0.6 + j * 0.15)).res });
      grid.sort((a, b) => a.res - b.res);
      const starts = [];
      for (const g of grid) {
        if (starts.length === 3) break;
        if (starts.every((s) => Math.abs(s.th - g.th) > 0.15 || Math.abs(s.ps - g.ps) > 0.2)) starts.push(g);
      }
      for (const st of starts) {
        let u = at(st.th, st.ps), cur = fit(u), h2 = 0.05;
        for (let it = 0; it < 8 && h2 > 3e-3; it++) {
          const e1 = unit(Math.abs(u[0]) < 0.9 ? [0, -u[2], u[1]] : [-u[2], 0, u[0]]);
          const e2 = cross(u, e1);
          const move = (a, b) => unit([u[0] + a * e1[0] + b * e2[0], u[1] + a * e1[1] + b * e2[1], u[2] + a * e1[2] + b * e2[2]]);
          const v = [0, 1, 2].map((i) => [0, 1, 2].map((j) => i === 1 && j === 1 ? cur.res : fit(move((i - 1) * h2, (j - 1) * h2)).res));
          const ga = (v[2][1] - v[0][1]) / (2 * h2), gb = (v[1][2] - v[1][0]) / (2 * h2);
          const haa = (v[2][1] - 2 * v[1][1] + v[0][1]) / (h2 * h2), hbb = (v[1][2] - 2 * v[1][1] + v[1][0]) / (h2 * h2), hab = (v[2][2] - v[2][0] - v[0][2] + v[0][0]) / (4 * h2 * h2);
          const det = haa * hbb - hab * hab;
          let moved = false;
          if (haa > 0 && det > 1e-12) {
            let da = -(hbb * ga - hab * gb) / det, db = -(haa * gb - hab * ga) / det;
            const len = Math.hypot(da, db);
            if (len > 3 * h2) {
              da *= 3 * h2 / len;
              db *= 3 * h2 / len;
            }
            for (let k = 1; k >= 0.25 && !moved; k /= 2) {
              const cand = move(da * k, db * k);
              const f = fit(cand);
              if (f.res < cur.res) {
                cur = f;
                u = cand;
                moved = true;
              }
            }
          }
          if (!moved) {
            let bi = 1, bj = 1;
            for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (v[i][j] < v[bi][bj]) [bi, bj] = [i, j];
            if (bi !== 1 || bj !== 1) {
              u = move((bi - 1) * h2, (bj - 1) * h2);
              cur = fit(u);
            } else h2 /= 2;
          }
        }
        if (cur.res < best.res) {
          best = cur;
          arm = u;
        }
      }
      if (best.res > 0.5 * plain2.res) {
        best = plain2;
        arm = null;
      }
    }
    const pulled = this.foreArm();
    if (arm && pulled && Math.abs(dot(arm, pulled)) < Math.cos(0.045)) {
      arm = pulled;
      best = fit(arm);
    }
    const { lx: Lx, ly: Ly } = best;
    const along = (i) => {
      const v = free(i, arm);
      return Math.abs(v[0] * Lx + v[1] * Ly);
    };
    let peak = 0, peakT = t;
    for (let i = 0; i < n && t - T[all[i]] <= SPEED_WIN; i++) {
      const s = (along(i) + along(Math.min(i + 1, n - 1))) / 2;
      if (s > peak) {
        peak = s;
        peakT = T[all[i]];
      }
    }
    let gx = 0, gy = 0;
    for (let i = 0; i < n; i++) {
      if (T[all[i]] < peakT - 25 && i > 1) break;
      const v = free(i, arm);
      const f = v[0] * Lx + v[1] * Ly >= 0 ? 1 : -1;
      gx -= f * v[1];
      gy += f * v[0];
    }
    if (Math.hypot(gx, gy) < 1e-9) {
      gx = -Ly;
      gy = Lx;
    }
    let angle = 0;
    let ref = null;
    if (anchor && peak >= MIN_LINE) {
      const backswing = (twist2) => {
        let bx2 = 0, by2 = 0, top2 = 0, first = -1, last = -1, quiet = 0;
        const vs = [];
        for (let i = 0; i < all.length && T[all[i]] >= since; i++) {
          const v = free(i, twist2);
          const s = v[0] * Lx + v[1] * Ly;
          if (s < -0.3) {
            quiet = 0;
            if (first < 0) first = i;
            last = i;
            bx2 -= v[0];
            by2 -= v[1];
            top2 = Math.max(top2, -s);
            vs.push(v);
          } else if (first >= 0 && ++quiet >= 3) break;
        }
        const bl = Math.hypot(bx2, by2) || 1;
        let res = 0;
        for (const v of vs) res += v[0] * v[0] + v[1] * v[1] + v[2] * v[2] - ((v[0] * bx2 + v[1] * by2) / bl) ** 2;
        return { bx: bx2, by: by2, top: top2, res, ms: first >= 0 ? T[all[first]] - T[all[last]] : 0 };
      };
      let bk = backswing(null);
      if (arm) {
        const b2 = backswing(arm);
        if (b2.res < 0.7 * bk.res) bk = b2;
      }
      const { bx, by, top } = bk;
      if (top >= BACK_RATE && bk.ms >= BACK_MS) {
        const d = -Math.atan2(-by * gy - bx * gx, -by * gx + bx * gy);
        if (Math.abs(d) <= BACK_TURN) {
          angle = clamp2(d, -MAX_ANGLE, MAX_ANGLE);
          ref = "backswing";
        }
      }
      if (!ref && this.heading !== null) {
        angle = clamp2(gy >= 0 ? Math.atan2(gx, gy) : Math.atan2(-gx, -gy), -MAX_ANGLE, MAX_ANGLE);
        ref = "screen";
      }
    }
    let sz = 0, m = 0;
    for (let i = 0; i < n && t - T[all[i]] <= SPIN_WIN; i++) {
      sz += W[i][2];
      m++;
    }
    const twist = m ? sz / m : 0;
    const hand = peak * ARM_LENGTH * Math.sqrt(this.sensitivity);
    return { speed: ballSpeed(hand), angle, spin: twistToSpin(twist), peak, twist, ref };
  }
};
function swipeThrow(pts) {
  const still = { speed: MIN_SPEED, angle: 0, spin: 0, peak: 0, twist: 0, ref: null };
  if (pts.length < 2) return still;
  let len = 0;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(len);
  }
  if (len < 30) return still;
  const end = pts[pts.length - 1];
  let k = pts.length - 2;
  while (k > 0 && end.t - pts[k].t < 80) k--;
  const dt = Math.max(8, end.t - pts[k].t);
  const fvx = (end.x - pts[k].x) / dt, fvy = (end.y - pts[k].y) / dt;
  const up = Math.max(0, -fvy);
  const speed = ballSpeed(up * 3);
  const p0 = pts[0];
  const cx = end.x - p0.x, cy = p0.y - end.y;
  let angle = 0;
  if (up > 0.1 && cy > 0) {
    const dir = Math.atan2(cx, cy);
    const dead2 = 0.07;
    angle = Math.abs(dir) < dead2 ? 0 : clamp2((dir - Math.sign(dir) * dead2) * 0.3, -MAX_ANGLE, MAX_ANGLE);
  }
  const at = (f) => {
    const target = f * len;
    let i = 1;
    while (i < pts.length - 1 && cum[i] < target) i++;
    const s = cum[i] - cum[i - 1] > 0 ? (target - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * s, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * s };
  };
  const p1 = at(1 / 3), p2 = at(2 / 3);
  const d1x = p1.x - p0.x, d1y = p1.y - p0.y, d2x = end.x - p2.x, d2y = end.y - p2.y;
  const turnLeft = -Math.atan2(d1x * d2y - d1y * d2x, d1x * d2x + d1y * d2y);
  const dead = 0.14, full = 0.7;
  const spin = Math.abs(turnLeft) < dead ? 0 : clamp2((turnLeft - Math.sign(turnLeft) * dead) / (full - dead), -1, 1);
  return { speed, angle, spin, peak: up, twist: turnLeft, ref: null };
}

// controller/src/controls/throw.ts
var MOTION_HELP = "Apret\xE1 ac\xE1, llev\xE1 el brazo para atr\xE1s, balancealo y solt\xE1 al pasar por abajo";
var TOUCH_HELP = "Desliz\xE1 hacia arriba y solt\xE1";
var mountThrow = (root2, api) => {
  const panel = element("div", "control");
  const pad = element("div", "pad");
  const mode = element("button");
  panel.append(...heading(api.config), pad, mode);
  root2.append(panel);
  const detector = new BowlDetector();
  const motionReady = () => api.motion.status === "activo";
  let useMotion = motionReady();
  let pointer2 = -1;
  let thrown = false;
  let points = [];
  const refresh = () => {
    pad.textContent = useMotion ? MOTION_HELP : TOUCH_HELP;
    mode.textContent = useMotion ? "Usar el dedo" : "Usar movimiento";
    mode.hidden = !motionReady();
  };
  const track = (event) => points.push({ t: performance.now(), x: event.clientX, y: event.clientY });
  const cancel = () => {
    pointer2 = -1;
    detector.cancel();
    pad.classList.remove("held");
  };
  mode.onclick = () => {
    useMotion = !useMotion;
    refresh();
  };
  pad.onpointerdown = (event) => {
    if (pointer2 !== -1 || thrown) return;
    pointer2 = event.pointerId;
    pad.setPointerCapture(pointer2);
    pad.classList.add("held");
    points = [];
    track(event);
    api.motion.mark("grip");
    detector.grip(performance.now());
  };
  pad.onpointermove = (event) => {
    if (event.pointerId === pointer2) track(event);
  };
  pad.onpointercancel = cancel;
  pad.onpointerup = (event) => {
    if (event.pointerId !== pointer2) return;
    track(event);
    api.motion.mark("release");
    const result = useMotion ? detector.release(performance.now()) : swipeThrow(points);
    cancel();
    if (result.speed <= MIN_SPEED + 0.2) {
      pad.textContent = "Muy suave. Prob\xE1 de nuevo";
      return;
    }
    thrown = true;
    pad.textContent = "\xA1Va!";
    api.event("throw", {
      power: (result.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED),
      angle: result.angle,
      spin: result.spin,
      source: useMotion ? "motion" : "touch"
    });
  };
  refresh();
  return api.motion.subscribe((motion2) => detector.push(bowlSample(motion2)));
};

// controller/src/controls/gesture-card.ts
var ICON = '<svg viewBox="0 0 60 64" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"><g class="tilting"><rect x="17" y="8" width="26" height="46" rx="6"/><path d="M27 47h6"/></g><path d="M5 19Q9 8 15 6M45 6Q52 9 55 19"/></svg>';
function gestureCard(text) {
  const card = element("div", "gesture");
  card.innerHTML = ICON;
  card.append(element("span", "", text));
  return card;
}

// controller/src/controls/wait.ts
var mountWait = (root2, api) => {
  const panel = element("div", "control");
  panel.append(...heading(api.config));
  const gesture = textOf(api.config.gesture);
  if (gesture) panel.append(gestureCard(gesture));
  root2.append(panel);
  return () => {
  };
};

// controller/src/controls/registry.ts
var CONTROLS = {
  wait: mountWait,
  buttons: mountButtons,
  gamepad: mountGamepad,
  remote: mountRemote,
  throw: mountThrow
};
async function findControl(layout) {
  if (layout.controller !== "custom") return CONTROLS[layout.controller] ?? mountWait;
  const module = await import(`./games/${layout.game}/controller.js`);
  return module.default;
}

// controller/src/diagnostics.ts
function rows(link, motion2) {
  return [
    ["Conexi\xF3n", link.transportName],
    ["Ida y vuelta", `${link.rtt} ms`],
    ["P\xE1gina segura", window.isSecureContext ? "s\xED" : "no"],
    ["Movimiento", motion2.status],
    ["Frecuencia", `${motion2.hz} Hz`],
    ["Orientaci\xF3n", motion2.front.orient.have ? "s\xED" : "no"]
  ];
}
function openDiagnostics(root2, link, motion2) {
  const panel = element("div", "panel");
  const list = element("dl");
  const record = element("button", "", "Grabar gesto");
  const close = element("button", "primary", "Volver");
  const refresh = () => {
    list.replaceChildren(
      ...rows(link, motion2).flatMap(([label, value]) => [element("dt", "", label), element("dd", "", value)])
    );
    record.textContent = motion2.recording ? `Parar y guardar (${motion2.recording.length})` : "Grabar gesto";
    record.disabled = motion2.status !== "activo" && !motion2.recording;
  };
  record.onclick = async () => {
    const entries = motion2.recording;
    motion2.recording = entries ? null : [];
    refresh();
    if (!entries) return;
    const response = await fetch("/capture", { method: "POST", body: JSON.stringify(entries) }).catch(() => null);
    note.textContent = (response == null ? void 0 : response.ok) ? `Guardado: ${await response.text()}` : "No se pudo guardar";
  };
  const note = element("p", "", "Para grabar un lanzamiento: toc\xE1 Grabar, volv\xE9, lanz\xE1 y entr\xE1 de nuevo a guardar.");
  const timer = setInterval(() => panel.isConnected ? refresh() : clearInterval(timer), 250);
  close.onclick = () => {
    clearInterval(timer);
    panel.remove();
  };
  panel.append(element("h2", "", "Diagn\xF3stico"), list, record, note, close);
  root2.append(panel);
  refresh();
}

// controller/src/face.ts
var CORNERS = [15, 23, 12, 19];
var MOUTHS = ["M19 30q6 8 12 0", "M19 30q6 4 12 0", "M15 29q10 15 20 0Z", "M23 32q2 -4 5 0"];
function faceSvg(id, color) {
  const look = (id - 1) % CORNERS.length;
  return `<svg viewBox="0 0 50 50"><rect x="2" y="3" width="46" height="44" rx="${CORNERS[look]}" fill="${color}"/><g stroke="#321233" stroke-width="4" stroke-linecap="round" fill="none"><path d="M17 19v4M33 19v4"/><path d="${MOUTHS[look]}"/></g></svg>`;
}

// controller/src/net/socket-transport.ts
var OPEN_TIMEOUT_MS = 3e3;
var SocketTransport = class {
  name = "WebSocket";
  socket;
  constructor(events) {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    let opened = false;
    this.socket = new WebSocket(`${scheme}://${location.host}/ws`);
    const timeout = setTimeout(() => this.socket.close(), OPEN_TIMEOUT_MS);
    this.socket.onopen = () => {
      opened = true;
      clearTimeout(timeout);
      events.opened();
    };
    this.socket.onmessage = (event) => events.received(JSON.parse(event.data));
    this.socket.onclose = () => {
      clearTimeout(timeout);
      events.lost(opened);
    };
  }
  send(message) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }
  close() {
    this.socket.onclose = null;
    this.socket.close();
  }
};

// controller/src/net/stream-transport.ts
var StreamTransport = class {
  name = "HTTPS";
  source;
  events;
  session;
  queue = [];
  sending = false;
  opened = false;
  closed = false;
  constructor(session, events) {
    this.session = session;
    this.events = events;
    this.source = new EventSource(`/events?session=${session}`);
    this.source.onopen = () => {
      this.opened = true;
      events.opened();
    };
    this.source.onmessage = (event) => events.received(JSON.parse(event.data));
    this.source.onerror = () => this.lose();
  }
  send(message) {
    if (message.type === "input" && message.kind === "state") {
      this.queue = this.queue.filter(
        (queued) => queued.type !== "input" || queued.kind !== "state" || queued.action !== message.action
      );
    }
    this.queue.push(message);
    void this.flush();
  }
  close() {
    this.closed = true;
    this.source.close();
  }
  lose() {
    if (this.closed) return;
    this.close();
    this.events.lost(this.opened);
  }
  async flush() {
    if (this.sending || this.closed || !this.queue.length) return;
    this.sending = true;
    const messages = this.queue;
    this.queue = [];
    try {
      const response = await fetch(`/send?session=${this.session}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(messages)
      });
      if (!response.ok) this.lose();
    } catch {
      this.lose();
    } finally {
      this.sending = false;
    }
    void this.flush();
  }
};

// controller/src/net/link.ts
var PING_MS = 2e3;
var SILENCE_MS = 8e3;
var RETRY_MS = 1e3;
function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
var Link = class {
  onMessage = () => {
  };
  onStatus = () => {
  };
  rtt = 0;
  tokenKey;
  session = randomId();
  name;
  transport = null;
  preferStream = new URLSearchParams(location.search).get("transport") === "http";
  pending = [];
  seq = 0;
  lastHeard = 0;
  finished = false;
  constructor(name) {
    this.name = name;
    this.tokenKey = `party-token-${new URLSearchParams(location.search).get("player") ?? "me"}`;
    setInterval(() => this.heartbeat(), PING_MS);
    this.connect();
  }
  get transportName() {
    var _a;
    return ((_a = this.transport) == null ? void 0 : _a.name) ?? "sin conexi\xF3n";
  }
  event(view, action, data) {
    var _a;
    const message = this.input("event", view, action, data);
    this.pending.push(message);
    (_a = this.transport) == null ? void 0 : _a.send(message);
  }
  state(view, action, data) {
    var _a;
    (_a = this.transport) == null ? void 0 : _a.send(this.input("state", view, action, data));
  }
  input(kind, view, action, data) {
    this.seq += 1;
    return { type: "input", kind, seq: this.seq, view, action, data };
  }
  connect() {
    if (this.finished) return;
    this.onStatus("connecting");
    this.lastHeard = performance.now();
    const events = {
      opened: () => this.join(),
      received: (message) => this.receive(message),
      lost: (everOpened) => this.lost(everOpened)
    };
    this.transport = this.preferStream ? new StreamTransport(this.session, events) : new SocketTransport(events);
  }
  join() {
    const token = localStorage.getItem(this.tokenKey) ?? "";
    this.send({ type: "join", name: this.name, token, session: this.session });
  }
  receive(message) {
    var _a;
    this.lastHeard = performance.now();
    if (message.type === "welcome") {
      localStorage.setItem(this.tokenKey, message.token);
      this.onStatus("online");
      for (const event of this.pending) this.send(event);
      this.ping();
    }
    if (message.type === "ack") this.pending = this.pending.filter((event) => event.seq !== message.seq);
    if (message.type === "pong") this.rtt = Math.round(performance.now() - message.t);
    if (message.type === "rejected") {
      this.finished = true;
      (_a = this.transport) == null ? void 0 : _a.close();
      this.onStatus("closed");
    }
    this.onMessage(message);
  }
  lost(everOpened) {
    if (!everOpened) this.preferStream = !this.preferStream;
    this.transport = null;
    this.onStatus("connecting");
    setTimeout(() => this.connect(), everOpened ? RETRY_MS : 100);
  }
  heartbeat() {
    if (!this.transport || this.finished) return;
    if (performance.now() - this.lastHeard > SILENCE_MS) {
      this.transport.close();
      this.lost(true);
      return;
    }
    this.ping();
  }
  ping() {
    this.send({ type: "ping", t: performance.now(), rtt: this.rtt });
  }
  send(message) {
    var _a;
    (_a = this.transport) == null ? void 0 : _a.send(message);
  }
};

// controller/src/pad.ts
var TOAST_MS = 2500;
var Pad = class {
  link;
  motion;
  avatar = element("span", "avatar");
  label = element("b");
  lead = element("em", "", "\u25CF Ten\xE9s el control");
  lesson = element("div", "lesson");
  signal = element("small");
  stage = element("div", "stage");
  toast = element("div", "toast");
  name;
  view = -1;
  toastTimer = 0;
  unmount = () => {
  };
  constructor(root2, name, motion2) {
    this.name = name;
    this.motion = motion2;
    const bar = element("div", "bar");
    const diagnostics = element("button", "", "Info");
    bar.append(this.avatar, this.label, this.lead, this.signal, diagnostics);
    root2.replaceChildren(bar, this.lesson, this.stage);
    this.lesson.hidden = true;
    this.toast.hidden = true;
    this.lead.hidden = true;
    this.link = new Link(name);
    this.link.onStatus = (status) => this.showStatus(status);
    this.link.onMessage = (message) => this.receive(message);
    diagnostics.onclick = () => openDiagnostics(root2, this.link, motion2);
    this.showStatus("connecting");
  }
  receive(message) {
    switch (message.type) {
      case "welcome":
        this.name = message.player.name;
        document.documentElement.style.setProperty("--player", message.player.color);
        this.avatar.innerHTML = faceSvg(message.player.id, message.player.color);
        this.showStatus("online");
        if (!message.hostOnline) this.waitForScreen();
        break;
      case "host":
        if (!message.online) this.waitForScreen();
        break;
      case "layout":
        void this.show(message.layout);
        break;
      case "message":
        this.notify(message.data);
        break;
      case "pong":
        this.signal.textContent = `${this.link.rtt} ms`;
        break;
      case "rejected":
        void this.show({ view: -2, controller: "wait", game: "", config: { title: message.reason } });
        break;
    }
  }
  waitForScreen() {
    const config = { title: "Esperando la pantalla", text: "Abr\xED el juego en la PC" };
    void this.show({ view: -3, controller: "wait", game: "", config });
  }
  async show(layout) {
    if (layout.view === this.view) return;
    this.view = layout.view;
    this.lead.hidden = layout.controller !== "remote";
    const mount = await findControl(layout);
    if (this.view !== layout.view) return;
    this.unmount();
    this.showLesson(layout);
    const root2 = element("div");
    root2.style.height = "100%";
    this.stage.replaceChildren(root2, this.toast);
    this.unmount = mount(root2, {
      config: layout.config,
      motion: this.motion,
      event: (action, data = {}) => this.link.event(layout.view, action, data),
      state: (action, data) => this.link.state(layout.view, action, data)
    });
  }
  showLesson({ view, config }) {
    const gesture = textOf(config.practice);
    this.lesson.hidden = !gesture;
    const leave = element("button", "", "\u2039 Juegos");
    leave.hidden = config.can_leave !== true;
    leave.onclick = () => this.link.event(view, "leave", {});
    const text = element("p", "", gesture);
    text.prepend(element("b", "", "Pr\xE1ctica"));
    this.lesson.replaceChildren(leave, text);
  }
  notify(data) {
    this.toast.textContent = textOf(data.text);
    this.toast.className = `toast ${textOf(data.tone)}`;
    this.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.hidden = true, TOAST_MS);
  }
  showStatus(status) {
    this.label.textContent = this.name;
    if (status !== "online") this.signal.textContent = status === "closed" ? "desconectado" : "reconectando\u2026";
  }
};

// controller/src/screen-lock.ts
function keepScreenOn() {
  const request = () => {
    var _a;
    if (document.visibilityState === "visible") void ((_a = navigator.wakeLock) == null ? void 0 : _a.request("screen").catch(() => {
    }));
  };
  document.addEventListener("visibilitychange", request);
  request();
}

// controller/src/shake-undo.ts
var IS_IOS = CSS.supports("-webkit-touch-callout", "none");
var INSERTIONS = ["insertText", "insertFromPaste"];
function keptBeforeDelete(text, inputType) {
  if (inputType === "deleteContentBackward") return Array.from(text).slice(0, -1).join("");
  if (inputType === "deleteWordBackward") return text.replace(/\S*\s*$/, "");
  return "";
}
function editWithoutUndo(event) {
  var _a;
  const field = event.target;
  if (!event.cancelable || !(field instanceof HTMLInputElement)) return;
  const { selectionStart: start, selectionEnd: end, value, maxLength } = field;
  if (start === null || end === null) return;
  if (INSERTIONS.includes(event.inputType)) {
    const text = (event.data ?? ((_a = event.dataTransfer) == null ? void 0 : _a.getData("text/plain")) ?? "").replace(/[\r\n]+/g, " ");
    const room = maxLength < 0 ? text.length : Math.max(0, maxLength - value.length + end - start);
    event.preventDefault();
    field.setRangeText(text.slice(0, room), start, end, "end");
  } else if (event.inputType === "deleteByCut" || event.inputType.endsWith("Backward")) {
    const from = start === end ? keptBeforeDelete(value.slice(0, start), event.inputType).length : start;
    event.preventDefault();
    field.setRangeText("", from, end, "end");
  } else {
    return;
  }
  field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: event.inputType, data: event.data }));
}
function preventShakeUndo() {
  if (IS_IOS) document.addEventListener("beforeinput", editWithoutUndo);
}

// controller/src/main.ts
var NAME_KEY = "party-name";
var root = document.getElementById("app");
var motion = new MotionSource();
function showJoin() {
  const form = element("form", "join");
  const name = element("input");
  name.placeholder = "Tu nombre";
  name.maxLength = 16;
  name.required = true;
  name.autocomplete = "off";
  name.spellcheck = false;
  name.setAttribute("autocorrect", "off");
  name.setAttribute("writingsuggestions", "false");
  name.value = new URLSearchParams(location.search).get("name") ?? localStorage.getItem(NAME_KEY) ?? "";
  form.append(logo(), name, element("button", "primary", "Entrar"));
  form.onsubmit = async (event) => {
    event.preventDefault();
    localStorage.setItem(NAME_KEY, name.value);
    await motion.start();
    keepScreenOn();
    new Pad(root, name.value, motion);
  };
  root.replaceChildren(form);
}
preventShakeUndo();
showJoin();
