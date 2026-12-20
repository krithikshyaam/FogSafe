// An illustrative mountain pass in metres, travelled along the negative Z axis.
import * as T from "./vendor/three.js";

export function createValley(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "low-power",
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 2, 0.15, 4000);
  const { sin, cos, abs, exp, max, min, PI } = Math,
    clamp = (x, lo, hi) => max(lo, min(hi, x));
  let seed = 9731;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const color = (hex) => new T.Color(hex);
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const fog = new T.FogExp2("#ffedcf", 0.0017);
  scene.fog = fog;
  const skyUniforms = {
    topSky: { value: color("#3984b3") },
    haze: { value: fog.color },
    light: { value: color("#fff0bc") },
    cloud: { value: 0 },
    night: { value: 0 },
    clock: { value: 0 },
    sun: { value: v(0.04, 0.22, -1).normalize() },
  };
  // A procedural sky, including thin cloud bands, daylight scattering and stars.
  const sky = new T.Mesh(
    new T.SphereGeometry(2900, 40, 24),
    new T.ShaderMaterial({
      uniforms: skyUniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
     void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
   varying vec3 ray;
   uniform vec3 topSky,haze,light,sun;
   uniform float clock,cloud,night;
   float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float noise(vec2 p){
     vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
     return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   void main(){
     vec3 d=normalize(ray);
     float r=length(d-normalize(sun)),e=max(d.y,0.);
     vec3 col=mix(haze,topSky,1.-exp(-5.*e));
     vec2 p=d.xz/(e+.045)*vec2(1.4,2.0)+clock*.008;
     float n=noise(p)*.53+noise(p*2.13)*.26+noise(p*4.73)*.13+noise(p*10.1)*.08;
     col=mix(col,mix(light,haze,.65),smoothstep(.51-cloud*.36,.76,n)*smoothstep(.025,.16,e)*.78);
     vec2 grid=d.xy*610.;
     col+=night*step(.997,hash(floor(grid)))*(1.-smoothstep(.04,.42,length(fract(grid)-.5)))*smoothstep(.04,.23,e);
     col+=light*(1.-cloud)*(.48*exp(-4.*r)+.55*exp(-17.*r)+.75*exp(-43.*r))*(1.-night*.89);
     col=mix(col,light*1.3,(1.-cloud)*(1.-smoothstep(.044,.046,r)));
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
   }`,
    }),
  );
  sky.renderOrder = -5;
  scene.add(sky);
  const hemi = new T.HemisphereLight(0xfffaff, 0x9d9386, 1.62);
  const key = new T.DirectionalLight(0xffe1a8, 2.25);
  key.position.set(65, 40, -62);
  scene.add(key, hemi);
  // Batch the landscape triangles to keep draw calls low on phones.
  let pos = [],
    tints = [];
  function tri(a, b, d, c) {
    pos.push(...a, ...b, ...d);
    for (let i = 0; i < 3; i++) tints.push(c.r, c.g, c.b);
  }
  function quad(a, b, d, e, c) {
    tri(a, b, d, c);
    tri(a, d, e, c);
  }
  function batch(
    mat = new T.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      side: T.DoubleSide,
    }),
  ) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tints, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, mat);
    scene.add(m);
    pos = [];
    tints = [];
    return m;
  }
  // Three broken ridgelines. Elevation and slope control the snow line.
  for (let layer = 0; layer < 3; layer++) {
    const dist = [1320, 865, 525][layer],
      base = [385, 163, 81][layer];
    let prev = [];
    for (let k = 0; k <= 27; k++) {
      const row = [];
      for (let i = -105; i <= 105; i++) {
        const f = i / 59 + (rand() - 0.5) * 0.009;
        const a = f + layer * 1.74;
        const peak =
          1 -
          0.32 * abs(sin(6.8 * a + 1.1)) -
          0.17 * abs(sin(15 * a + 1.7)) -
          0.07 * abs(sin(41 * a));
        const high = base * peak * (1.3 - 0.77 * exp(-((f - 0.04) ** 2) * 16));
        const t = k / 27,
          h = high * (1 - t * 1.24) + (rand() - 0.5) * base * 0.05;
        const forward =
          dist *
          (1 -
            t * 0.32 +
            0.026 * sin(f * 29 + 6 * t) +
            0.018 * sin(f * 53 + t * 7));
        const pt = [f * dist, h, -forward];
        row.push(pt);
        if (k && i > -105) {
          const j = row.length - 1;
          const snow = layer === 0 && h > 162 + rand() * 40 + 18 * sin(53 * f);
          const c = color(
            snow ? "#f2f7ff" : ["#547187", "#386074", "#215363"][layer],
          ).multiplyScalar(0.88 + 0.22 * rand());
          quad(prev[j - 1], prev[j], pt, row[j - 1], c);
        }
      }
      prev = row;
    }
  }
  const mountains = batch();
  // Bake tree silhouettes once, then project onto both verge and road.
  const map = document.createElement("canvas");
  map.width = 768;
  map.height = 2048;
  const pen = map.getContext("2d");
  pen.fillStyle = "white";
  pen.fillRect(0, 0, map.width, map.height);
  pen.scale(map.width / 144, map.height / 416);
  pen.translate(72, 12);
  pen.fillStyle = "#97a3baf7";
  function shade(x, s, h, w) {
    pen.save();
    pen.translate(x, s);
    pen.rotate(-2.19);
    pen.fillRect(0, -0.09, h * 1.93, 0.18);
    for (let k = 0; k < 5; k++) {
      const size = w * (1 - k * 0.15);
      const start = h * (0.34 + 0.28 * k);
      pen.beginPath();
      pen.moveTo(start, -size);
      pen.lineTo(start + h * 0.54, 0);
      pen.lineTo(start, size);
      pen.fill();
    }
    pen.restore();
  }
  const shadow = new T.CanvasTexture(map);
  shadow.flipY = false;
  function land() {
    const mesh = batch();
    const geom = mesh.geometry,
      arr = geom.attributes.position.array;
    const uv = new Float32Array((arr.length / 3) * 2);
    for (let i = 0; i < arr.length / 3; i++) {
      uv[2 * i] = (arr[3 * i] + 72) / 144;
      uv[2 * i + 1] = (12 - arr[3 * i + 2]) / 416;
    }
    geom.setAttribute("uv", new T.BufferAttribute(uv, 2));
    mesh.material.map = shadow;
    return mesh;
  }
  // A gently bending road, with sloping terrain on either side.
  const center = (s) => 5.8 * sin(s * 0.049) + 5.7 * sin(s * 0.024);
  const ground = (x, s) => {
    const d = max(0, abs(x) - 5);
    return (
      -0.12 +
      min(1, d * 0.12) *
        (0.6 * sin(s * 0.175 + x * 0.13) + 0.41 * cos(x * 0.53) + 0.78) +
      d * (0.115 + 0.089 * sin(s * 0.061 + x * 0.045) + 0.05 * cos(s * 0.13)) +
      max(0, d - 23) * 0.17
    );
  };
  function point(x, s, y = ground(x, s)) {
    return [center(s) + x, y, -s];
  }
  for (const side of [-1, 1]) {
    for (let s = -16; s < 480; s += 3) {
      for (let a = 4; a < 200;) {
        const b = a + (a < 15 ? 1.3 : a < 50 ? 3 : 7);
        const c = color(side === 1 ? "#8c995a" : "#879e65").multiplyScalar(
          0.74 + rand() * 0.29,
        );
        quad(
          point(side * a, s),
          point(side * b, s),
          point(side * b, s + 3),
          point(side * a, s + 3),
          c,
        );
        a = b;
      }
    }
  }
  land();
  function ribbon(left, right, y, tint, period = 1, len = 1) {
    const c = color(tint);
    for (let s = -12; s < 480; s += period) {
      quad(
        point(left, s, y),
        point(right, s, y),
        point(right, s + len, y),
        point(left, s + len, y),
        c,
      );
    }
  }
  ribbon(-4.85, 4.85, -0.065, "#908975");
  ribbon(-4.28, 4.28, 0, "#414b5a");
  for (const side of [-1, 1]) {
    ribbon(side * 3.86, side * 4, 0.022, "#f6efe0");
    ribbon(side * 0.055, side * 0.15, 0.025, "#ffbc4e");
    ribbon(side * 4.88, side * 4.97, 0.65, "#a9b5bb");
    for (let s = 0; s < 390; s++) {
      const x = side * 4.88;
      quad(
        point(x, s, 0.46),
        point(x, s, 0.65),
        point(x, s + 1, 0.65),
        point(x, s + 1, 0.46),
        color("#8d9fa8"),
      );
    }
  }
  const asphalt = land();
  // Trunks, irregular tiers of fir branches, roadside reflectors and grass.
  function box(x, y, z, w, h, d, c) {
    const corners = [
      [x - w, z - d],
      [x + w, z - d],
      [x + w, z + d],
      [x - w, z + d],
    ];
    for (let i = 0; i < 4; i++) {
      const [a, b] = corners[i],
        [u, l] = corners[(i + 1) % 4];
      quad([a, y, b], [a, y + h, b], [u, y + h, l], [u, y, l], c);
    }
  }
  const trunk = color("#473b36");
  for (let i = 0; i < 1110; i++) {
    const s = rand() * 410 - 12,
      offset = (rand() < 0.5 ? -1 : 1) * (6.8 + Math.pow(rand(), 1.35) * 90);
    if (s < 36 && abs(offset) < 10) continue;
    const [x, y, z] = point(offset, s);
    const height = 3 + rand() * 8.65,
      width = height * (0.125 + rand() * 0.12);
    const hue = color(
      ["#16443e", "#245747", "#0f3438", "#396749", "#18464a"][i % 5],
    );
    shade(x, s, height, width);
    if (abs(offset) < 36)
      box(x, y - 0.35, z, 0.067, height * 0.56, 0.067, trunk);
    const close = abs(offset) < 20,
      sides = close ? 7 : 4,
      tiers = close ? 4 : 2;
    for (let k = 0; k < tiers; k++) {
      const f = k / tiers,
        r = width * (1 - 0.75 * f),
        by = y + height * (0.12 + f * 0.74);
      const tip = [x, Math.min(y + height, by + height * (0.36 + 0.07 * f)), z];
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * PI * 2 + k * 3.1;
        ring.push([
          x + cos(a) * r,
          by + rand() * height * 0.055,
          z + sin(a) * r,
        ]);
      }
      for (let j = 0; j < sides; j++)
        tri(
          ring[j],
          ring[(j + 1) % sides],
          tip,
          hue.clone().multiplyScalar(0.63 + 0.75 * f + rand() * 0.2),
        );
    }
    if (i % 370 === 369) batch();
  }
  for (const side of [-1, 1]) {
    for (let s = 2; s < 400; s += 4) {
      const [x, , z] = point(side * 4.96, s);
      box(x, -0.3, z, 0.078, 0.98, 0.07, color("#545864"));
      if ((s - 2) % 12 === 0) {
        box(x, -0.08, z, 0.092, 1.16, 0.095, color("#eee8cd"));
        box(x, 0.79, z, 0.099, 0.24, 0.104, color("#242c37"));
        box(x, 0.845, z + 0.11, 0.069, 0.12, 0.01, color("#ff9c30"));
      }
    }
    for (let i = 0; i < 4600; i++) {
      const s = rand() * 312,
        x = side * (5 + rand() ** 2 * 15);
      const [u, h, z] = point(x, s);
      tri(
        [u - 0.08, h - 0.08, z],
        [u + 0.08, h - 0.08, z],
        [u + rand() * 0.16, h + 0.08 + rand() * 0.36, z],
        color(i % 3 ? "#b7aa61" : "#8b914e"),
      );
    }
  }
  batch();
  // Bend markers.
  for (const s of [20, 31, 43, 151, 161, 171, 278, 288]) {
    const [x, , z] = point(5.65, s);
    box(x, -0.15, z, 0.052, 2.33, 0.052, color("#797976"));
    function plate(w, h, a, c) {
      quad(
        [x - w, 2 - h, z + a],
        [x + w, 2 - h, z + a],
        [x + w, 2 + h, z + a],
        [x - w, 2 + h, z + a],
        color(c),
      );
    }
    plate(0.46, 0.62, 0, "#242422");
    plate(0.42, 0.58, 0.02, "#ffb42c");
    for (const dir of [-1, 1])
      quad(
        [x - 0.36, 2, z + 0.04],
        [x - 0.01, 2, z + 0.04],
        [x + 0.34, 2 + dir * 0.52, z + 0.04],
        [x, 2 + dir * 0.52, z + 0.04],
        color("#202430"),
      );
  }
  batch();
  const drops = new T.BufferGeometry(),
    particles = new Float32Array(1000 * 3);
  for (let i = 0; i < particles.length; i++) particles[i] = (rand() - 0.5) * 34;
  drops.setAttribute("position", new T.BufferAttribute(particles, 3));
  const shower = new T.Points(
    drops,
    new T.PointsMaterial({
      size: 0.046,
      color: "#eefaff",
      transparent: true,
      opacity: 0.72,
    }),
  );
  scene.add(shower);
  let oldSize = "",
    driving = false,
    travel = 0,
    yaw = 0,
    pitch = 0,
    token = 0,
    prev = 0,
    t = 0,
    visible = true,
    snow = false;
  const drive = document.querySelector("#drive");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function positionCamera() {
    const s = travel,
      x = center(s);
    const heading = Math.atan2(center(s + 14) - x, 14);
    camera.position.set(x, 2.95, -s);
    camera.rotation.order = "YXZ";
    camera.rotation.set(-0.053 + pitch, -heading - yaw, 0);
    sky.position.copy(camera.position);
    mountains.position.z = -s;
    skyUniforms.sun.value.set(0.53, skyUniforms.sun.value.y, -1);
    shower.position.copy(camera.position);
  }
  function frame(time) {
    token = 0;
    const dt = prev ? clamp((time - prev) * 0.001, 0, 0.14) : 0;
    prev = time;
    t += dt;
    if (driving) {
      travel += dt * 8.5;
      if (travel >= 242) {
        travel = 242;
        setDrive(false);
      }
    }
    positionCamera();
    skyUniforms.clock.value = t;
    if (shower.visible && !reduced.matches) {
      for (let i = 1; i < particles.length; i += 3) {
        particles[i] -= dt * (snow ? 1.7 : 14);
        if (particles[i] < -17) particles[i] += 34;
      }
      drops.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    if (driving || (!reduced.matches && shower.visible)) request();
    else prev = 0;
  }
  function request() {
    if (!token && visible && !document.hidden)
      token = requestAnimationFrame(frame);
  }
  function setDrive(on) {
    if (on && travel >= 242) travel = 0;
    driving = on;
    drive.setAttribute("aria-pressed", String(on));
    drive.textContent = on
      ? "Pause drive"
      : travel === 0
        ? "Start drive"
        : travel >= 242
          ? "Replay drive"
          : "Resume drive";
    request();
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const size = [w, h, devicePixelRatio].join("/");
    if (size === oldSize) {
      request();
      return;
    }
    oldSize = size;
    renderer.setPixelRatio(min(devicePixelRatio || 1, 1.5, 1620 / w));
    renderer.setSize(w, h, false);
    camera.setViewOffset(
      w,
      h,
      -w * (w < 600 ? 0.078 : 0.119),
      h * (w < 600 ? -0.145 : -0.045),
      w,
      h,
    );
    camera.updateProjectionMatrix();
    request();
  }
  function weather({ code, night, metres, hour }) {
    const mist = code === 45 || code === 48;
    const rain =
      (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
    snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
    const clouds = rain || snow || code === 3;
    const dusk = !night && (hour <= 7 || hour >= 17);
    const strength =
      Number.isFinite(metres) && metres >= 0
        ? clamp(1 - metres / 3200, 0, 1)
        : 0;
    fog.density = max(
      0.00078 + strength ** 3 * 0.044,
      mist ? 0.019 : clouds ? 0.0024 : 0.00078,
    );
    fog.color.set(
      mist
        ? night
          ? "#84929e"
          : "#d5dddc"
        : night
          ? "#45517a"
          : clouds
            ? "#b1c9cf"
            : dusk
              ? "#ffc18e"
              : "#ffedcf",
    );
    skyUniforms.topSky.value.set(
      mist
        ? "#68818a"
        : night
          ? "#091331"
          : clouds
            ? "#507589"
            : dusk
              ? "#755b90"
              : "#217ab3",
    );
    skyUniforms.light.value.set(night ? "#dcf8ff" : "#fff1ba");
    skyUniforms.cloud.value = mist ? 0.99 : clouds ? 0.94 : 0.04;
    skyUniforms.night.value = night ? 1 : 0;
    skyUniforms.sun.value.y = dusk ? 0.16 : 0.267;
    hemi.color.set(night ? "#829bcc" : "#fcfdff");
    hemi.intensity = night ? 0.72 : 1.85;
    key.color.set(night ? "#9cb6ff" : dusk ? "#ff9841" : "#ffdfa0");
    key.intensity = night ? 0.48 : clouds ? 0.67 : 2.38;
    shower.visible = rain || snow;
    shower.material.size = snow ? 0.095 : 0.041;
    resize();
  }
  let pointer;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer = { x: e.clientX, y: e.clientY, yaw, pitch };
  };
  canvas.onpointermove = (e) => {
    if (!pointer) return;
    yaw = clamp(pointer.yaw - (e.clientX - pointer.x) * 0.003, -0.98, 0.98);
    pitch = clamp(
      pointer.pitch + (e.clientY - pointer.y) * 0.0025,
      -0.32,
      0.36,
    );
    request();
  };
  canvas.onlostpointercapture = () => (pointer = null);
  canvas.onkeydown = (e) => {
    if (
      !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home"].includes(
        e.key,
      )
    )
      return;
    e.preventDefault();
    if (e.key === "Home") reset();
    yaw = clamp(
      yaw + ((e.key === "ArrowRight") - (e.key === "ArrowLeft")) * 0.07,
      -0.98,
      0.98,
    );
    pitch = clamp(
      pitch + ((e.key === "ArrowUp") - (e.key === "ArrowDown")) * 0.05,
      -0.32,
      0.36,
    );
    request();
  };
  function reset() {
    yaw = pitch = travel = 0;
    setDrive(false);
  }
  drive.onclick = () => setDrive(!driving);
  document.querySelector("#reset").onclick = reset;
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    prev = 0;
    if (visible) request();
  }).observe(canvas);
  document.addEventListener("visibilitychange", () => {
    prev = 0;
    request();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    resize();
    request();
  });
  return { weather, reset };
}
