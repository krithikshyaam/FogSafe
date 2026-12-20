"use strict";
const $ = (id) => document.getElementById(id);
const put = (id, value) => {
  $(id).textContent = value;
};
const valid = Number.isFinite;
const distance = (m) =>
  !valid(m) || m < 0
    ? "Unavailable"
    : m < 1000
      ? m + " m"
      : +(m / 1000).toFixed(3) + " km";
const temperature = (t) => (valid(t) ? t + "°C" : "Unavailable");
const conditions = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Dense drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  85: "Snow showers",
  86: "Snow showers",
  95: "Thunderstorm",
  96: "Storm with hail",
  99: "Storm with hail",
};
const condition = (code) => conditions[code] || "Unknown";
function stamp(iso) {
  // The server already returns local time. Avoid browser time zone conversion.
  const date = new Date(iso + "Z");
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return day + " · " + iso.slice(11, 16);
}
let data,
  request,
  requestId = 0,
  metric = "visibility",
  selected = 0;
let lastCity = "Delhi";

async function load(city, demo = false, save = false) {
  const id = ++requestId;
  if (request) request.abort();
  request = new AbortController();
  $("dashboard").hidden = true;
  $("status").hidden = false;
  put("status", demo ? "Loading simulated fog…" : "Loading " + city + "…");
  try {
    const url = demo ? "/demo/fog" : "/weather/" + encodeURIComponent(city);
    const response = await fetch(url, {
      method: save ? "POST" : "GET",
      headers: save ? {"X-FogSafe-Search":"1"} : {},
      signal: request.signal,
      cache: "no-store",
    });
    const result = await response.json();
    if (id !== requestId) return;
    if (!response.ok)
      throw new Error(result.error || "Weather data unavailable.");
    data = result;
    if (!demo) lastCity = city;
    $("city").value = "";
    selected = 0;
    $("dashboard").hidden = false;
    render();
    $("status").hidden = true;
  } catch (error) {
    if (id !== requestId) return;
    $("dashboard").hidden = true;
    put("status", error.message + " Search again or open the demo.");
    put("demo", "Try fog demo");
    data = null;
  }
}
$("search").onsubmit = (event) => {
  event.preventDefault();
  const query = $("city").value.trim();
  if (query.length >= 2) load(query, false, true);
};
$("demo").onclick = () => {
  $("city").value = "";
  load(lastCity, !data?.demo);
};

const whenIST = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
});

function showHistory(history) {
  $("history").hidden = !history;
  $("logs").replaceChildren();
  if (!history) return;
  put("historyTitle", "Recent searches · " + data.city);
  $("history").classList.toggle("problem", !!history.error);
  let status = "Saved to DynamoDB";
  if (history.error) {
    status = (history.saved ? "Saved, history unavailable" : "Save unconfirmed") +
             " · " + history.error;
  }
  put("dbStatus", status);
  $("logTable").hidden = !history.rows.length;
  for (const entry of history.rows) {
    const row = $("logs").insertRow();
    const time = new Date(entry.search_time);
    const label = Number.isNaN(time.getTime()) ? "Unknown" : whenIST.format(time);
    const location = entry.state && entry.state !== data.state ? " · " + entry.state : "";
    for (const value of [label + location, distance(entry.visibility),
                         temperature(entry.temperature), entry.fog || "Unknown"])
      row.insertCell().textContent = value;
  }
}

function render() {
  showHistory(data.history);
  const h = data.hourly,
    code = data.weather_code;
  put("place", data.city);
  put(
    "region",
    data.demo ? data.state : [data.state, "India"].filter(Boolean).join(", "),
  );
  $("source").classList.toggle("sample", !!data.demo);
  put("demo", data.demo ? "Exit demo" : "Try fog demo");
  put("condition", condition(code));
  put("temperature", temperature(data.temperature));
  put("humidity", valid(data.humidity) ? data.humidity + "%" : "Unavailable");
  put(
    "wind",
    valid(data.wind_speed) ? data.wind_speed + " km/h" : "Unavailable",
  );
  $("hour").max = h.time.length - 1;
  $("hour").value = 0;
  $("rows").replaceChildren();
  h.time.forEach((time, i) => {
    const row = $("rows").insertRow();
    for (const v of [
      stamp(time),
      distance(h.visibility[i]),
      temperature(h.temperature_2m[i]),
      condition(h.weather_code[i]),
    ])
      row.insertCell().textContent = v;
  });
  const flags = data.analysis.flagged_hours;
  const missing = h.time.filter(
    (_, i) =>
      !valid(h.visibility[i]) ||
      h.visibility[i] < 0 ||
      !valid(h.weather_code[i]),
  ).length;
  const current = data.analysis.current;
  const low = ["Very low", "Reduced"].includes(current.visibility_level);
  const message = low
    ? current.visibility_level + " visibility now"
    : current.fog;
  put(
    "alertTitle",
    message +
      " · " +
      flags.length +
      " flagged " +
      (flags.length === 1 ? "hour" : "hours") +
      (missing ? " · Incomplete forecast" : ""),
  );
  $("alerts").classList.toggle(
    "warning",
    !!(flags.length || low || missing || [45, 48].includes(code)),
  );
  $("alerts").open = false;
  put(
    "alertBody",
    "FogSafe flags forecast fog or visibility below 1 km. The first reading covers the current hour.",
  );
  for (const row of flags) {
    const line = document.createElement("p");
    line.textContent = [
      stamp(row.time),
      distance(row.visibility_m),
      row.fog,
    ].join(" · ");
    $("alertBody").append(line);
  }
  $("times").replaceChildren();
  for (const i of new Set([0, 6, 12, 18, h.time.length - 1].filter(n => n >= 0 && n < h.time.length))) {
    const tick = document.createElement("span");
    tick.textContent = h.time[i].slice(11, 16);
    $("times").append(tick);
  }
  valley?.reset();
  preview(false);
  drawChart();
}

// Scale the drawing surface for high-resolution displays.
function surface(id) {
  const canvas = $(id),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  return { ctx, w, h };
}

function drawScene() {
  const { ctx: c, w, h } = surface("scene");
  const sky = document.body.dataset.sky;
  const palettes = {
    day: [
      "#54adcb",
      "#ffe0ad",
      "#fff0b5",
      "#87b9bf",
      "#588f9b",
      "#326b80",
      "#154858",
    ],
    fog: [
      "#9eafb5",
      "#e8eddf",
      "#f4edde",
      "#b1c1c3",
      "#9badb1",
      "#738c93",
      "#49636c",
    ],
    night: [
      "#101932",
      "#55618b",
      "#fcf4d6",
      "#3f5278",
      "#304365",
      "#1b3552",
      "#10273e",
    ],
    rain: [
      "#486279",
      "#a0b6c2",
      "#cbd7df",
      "#7994a2",
      "#57748b",
      "#305068",
      "#19394c",
    ],
    cloud: [
      "#8cacc2",
      "#efdfca",
      "#ffefd8",
      "#98afbc",
      "#7b96a6",
      "#496a82",
      "#314c66",
    ],
  };
  const p = palettes[sky];
  let seed = 371;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const background = c.createLinearGradient(0, 0, 0, h * 0.78);
  background.addColorStop(0, p[0]);
  background.addColorStop(1, p[1]);
  c.fillStyle = background;
  c.fillRect(0, 0, w, h);
  if (sky === "night") {
    c.fillStyle = "#fff9";
    for (let i = 0; i < 90; i++)
      c.fillRect(rand() * w, rand() * h * 0.6, 1.4, 1.4);
  }
  const x = w * 0.79,
    y = h * 0.29,
    radius = Math.min(w * 0.082, 38);
  if (sky !== "rain" && sky !== "cloud") {
    const glow = c.createRadialGradient(x, y, radius, x, y, radius * 4);
    glow.addColorStop(0, p[2] + "88");
    glow.addColorStop(1, p[2] + "00");
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    c.fillStyle = p[2];
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
  }
  // Layered ridges, with a line of conifers on the near slopes.
  for (let layer = 0; layer < 4; layer++) {
    c.fillStyle = p[3 + layer];
    const ridge = [];
    let noise = 0;
    for (let i = 0; i <= w + 3; i += 3) {
      const t = i / w;
      noise = noise * 0.87 + (rand() - 0.5) * 4;
      const z =
        h *
          (0.51 +
            0.123 * layer +
            0.07 * Math.sin(12 * t + layer * 2) +
            0.044 * Math.sin(23 * t + layer) +
            0.017 * Math.sin(41 * t + layer * 4)) +
        noise;
      ridge.push([i, z]);
    }
    c.beginPath();
    c.moveTo(0, h);
    for (const [a, b] of ridge) c.lineTo(a, b);
    c.lineTo(w, h);
    c.fill();
    if (layer >= 2)
      for (const [a, b] of ridge) {
        const tall = (0.15 + rand()) * (layer === 3 ? 32 : 11);
        for (let j = 0; j < 3; j++) {
          const base = b + 3 - tall * 0.21 * j,
            spread = tall * (0.21 - 0.034 * j);
          c.beginPath();
          c.moveTo(a - spread, base);
          c.lineTo(a, base - tall * 0.6);
          c.lineTo(a + spread, base);
          c.fill();
        }
      }
    if (sky === "fog" || sky === "cloud" || layer < 2) {
      const mist = c.createLinearGradient(
        0,
        h * (0.38 + layer * 0.13),
        0,
        h * (0.77 + layer * 0.13),
      );
      mist.addColorStop(0, "#ffffff00");
      mist.addColorStop(0.65, sky === "fog" ? "#ffffffe0" : "#ffffff26");
      mist.addColorStop(1, "#ffffff00");
      c.fillStyle = mist;
      c.fillRect(0, 0, w, h);
    }
  }
  if (sky === "rain") {
    c.strokeStyle = "#d0e9ff66";
    c.beginPath();
    for (let i = 0; i < w / 2; i++) {
      const a = rand() * w,
        b = rand() * h;
      c.moveTo(a, b);
      c.lineTo(a - 4, b + 12);
    }
    c.stroke();
  }
}

function drawChart() {
  if (!data || $("dashboard").hidden) return;
  const h = data.hourly,
    vis = metric === "visibility";
  $("vis").setAttribute("aria-pressed", String(vis));
  $("temp").setAttribute("aria-pressed", String(!vis));
  const raw = h[metric],
    fmt = vis ? distance : temperature;
  const values = raw.map((v) =>
    !valid(v) || (vis && v < 0) ? null : vis ? v / 1000 : v,
  );
  const numbers = values.filter(valid);
  const { ctx: c, w, h: heightPx } = surface("chart");
  const left = 52,
    right = w - 22,
    bottom = heightPx - 28,
    top = 13;
  const last = values.length - 1;
  const x = (i) => left + ((right - left) * i) / Math.max(1, last);
  const i = selected;
  const reading = [
    stamp(h.time[i]) + " IST",
    distance(h.visibility[i]),
    temperature(h.temperature_2m[i]),
    condition(h.weather_code[i]),
  ].join("  ·  ");
  put("reading", reading);
  $("hour").setAttribute("aria-valuetext", reading);
  if (!numbers.length) {
    put("range", "No readings available for this variable.");
    return;
  }
  const low = Math.min(...numbers),
    high = Math.max(...numbers);
  const a = values.indexOf(low),
    b = values.indexOf(high);
  put(
    "range",
    "Low " +
      fmt(raw[a]) +
      " at " +
      h.time[a].slice(11, 16) +
      "  ·  High " +
      fmt(raw[b]) +
      " at " +
      h.time[b].slice(11, 16) +
      " IST",
  );
  const base = vis ? 0 : Math.floor(low) - 1;
  const step = Math.max(
    vis ? 0.05 : 1,
    Math.ceil(((high - base) / 4) * (vis && high < 4 ? 20 : 1)) /
      (vis && high < 4 ? 20 : 1),
  );
  const y = (v) => bottom - ((bottom - top) * (v - base)) / (4 * step);
  const style = getComputedStyle(document.body);
  const ink = style.getPropertyValue("--muted").trim(),
    line = style.getPropertyValue("--line").trim();
  const color = vis ? style.getPropertyValue("--accent").trim() : "#d67827";
  c.font = "12px Segoe UI, sans-serif";
  c.fillStyle = ink;
  c.textAlign = "right";
  for (let k = 0; k <= 4; k++) {
    const v = base + k * step;
    c.fillText(+v.toFixed(2) + (vis ? " km" : "°C"), left - 7, y(v) + 4);
    c.strokeStyle = line;
    c.beginPath();
    c.moveTo(left, y(v));
    c.lineTo(right, y(v));
    c.stroke();
  }
  c.textAlign = "center";
  for (let k = 0; k <= last; k += w < 520 ? 6 : 3)
    c.fillText(h.time[k].slice(11, 16), x(k), bottom + 20);
  const fill = c.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, color + "44");
  fill.addColorStop(1, color + "02");
  for (let k = 0; k < last; k++) {
    if (!valid(values[k]) || !valid(values[k + 1])) continue;
    c.beginPath();
    c.moveTo(x(k), bottom);
    c.lineTo(x(k), y(values[k]));
    c.lineTo(x(k + 1), y(values[k + 1]));
    c.lineTo(x(k + 1), bottom);
    c.fillStyle = fill;
    c.fill();
  }
  c.strokeStyle = color;
  c.lineWidth = 2.6;
  c.lineJoin = "round";
  c.beginPath();
  values.forEach((v, k) => {
    if (!valid(v)) return;
    if (!valid(values[k - 1])) c.moveTo(x(k), y(v));
    else c.lineTo(x(k), y(v));
  });
  c.stroke();
  c.strokeStyle = ink;
  c.lineWidth = 1;
  c.setLineDash([3, 4]);
  c.beginPath();
  c.moveTo(x(i), top);
  c.lineTo(x(i), bottom);
  c.stroke();
  c.setLineDash([]);
  values.forEach((v, k) => {
    if (!valid(v)) return;
    c.beginPath();
    c.arc(x(k), y(v), k === i ? 5 : 2.4, 0, Math.PI * 2);
    c.fillStyle = vis && v < 1 ? "#d97706" : color;
    c.fill();
    if (k === i) {
      c.strokeStyle = style.getPropertyValue("--paper");
      c.lineWidth = 2;
      c.stroke();
    }
  });
}
$("vis").onclick = () => {
  metric = "visibility";
  drawChart();
};
$("temp").onclick = () => {
  metric = "temperature_2m";
  drawChart();
};

let valley = null,
  sceneState = null;
function preview(future) {
  const h = data.hourly;
  const iso = future ? h.time[selected] : data.time;
  const hour = Number(iso.slice(11, 13));
  const metres = future ? h.visibility[selected] : data.visibility;
  const code = future ? h.weather_code[selected] : data.weather_code;
  const night =
    !future && data.is_day != null ? !data.is_day : hour < 6 || hour >= 18;
  const [number, unit] = distance(metres).split(" ");
  put("distance", number === "Unavailable" ? "—" : number);
  put("unit", unit || "");
  put(
    "source",
    (data.demo ? "Demo · " : "") +
      (future ? "Forecast visibility" : "Current visibility"),
  );
  put("sceneTime", iso.slice(11, 16) + " IST");
  put(
    "stamp",
    stamp(iso) +
      " IST   ·   " +
      condition(code) +
      "   ·   " +
      temperature(future ? h.temperature_2m[selected] : data.temperature),
  );
  $("now").setAttribute("aria-pressed", String(!future));
  $("hour").value = selected;
  $("hour").style.setProperty(
    "--pct",
    (100 * selected) / Math.max(h.time.length - 1,1) + "%",
  );
  sceneState = { code, hour, metres, night };
  const rainy =
    (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  document.body.dataset.sky = [45, 48].includes(code)
    ? "fog"
    : rainy
      ? "rain"
      : night
        ? "night"
        : code === 3
          ? "cloud"
          : "day";
  if (valley) valley.weather(sceneState);
  else drawScene();
}
function choose(i, future = true) {
  selected = i;
  preview(future);
  drawChart();
}
$("now").onclick = () => choose(0, false);
$("hour").oninput = (e) => choose(Number(e.target.value));
$("hour").onclick = (e) => choose(Number(e.target.value));
function inspect(event) {
  if (!data) return;
  const rect = $("chart").getBoundingClientRect();
  const fraction = (event.clientX - rect.left - 52) / (rect.width - 74);
  choose(
    Math.round(
      Math.max(0, Math.min(1, fraction)) * (data.hourly.time.length - 1),
    ),
  );
}
$("chart").onpointerdown = inspect;
$("chart").onpointermove = (e) => {
  if (e.buttons) inspect(e);
};
window.addEventListener("resize", () => {
  if (data && !$("dashboard").hidden) {
    if (!valley) drawScene();
    drawChart();
  }
});
function expand(on) {
  $("hero").classList.toggle("expanded", on);
  for (const selector of ["header", ".metrics", "#history", ".panel", "footer"]) {
    document.querySelector(selector).inert = on;
  }
  document.body.classList.toggle("immersive", on);
  $("expand").setAttribute("aria-pressed", String(on));
  const title = on ? "Close expanded scene" : "Expand scene";
  $("expand").title = title;
  $("expand").setAttribute("aria-label", title);
  put("expand", on ? "×" : "⛶");
}
$("expand").onclick = () => expand(!$("hero").classList.contains("expanded"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") expand(false);
});
function fallback() {
  valley = null;
  $("valley").hidden = true;
  $("viewControls").hidden = true;
  $("scene").hidden = false;
  expand(false);
  if (data) drawScene();
  put("mode", "2D view · WebGL unavailable");
}
load("Delhi", new URLSearchParams(location.search).get("demo") === "fog");
import("./valley.js")
  .then(({ createValley }) => {
    valley = createValley($("valley"));
    $("scene").hidden = true;
    $("valley").hidden = false;
    $("viewControls").hidden = false;
    if (sceneState) valley.weather(sceneState);
    $("valley").addEventListener("webglcontextlost", fallback);
  })
  .catch((error) => {
    console.warn("3D unavailable", error);
    fallback();
  });
