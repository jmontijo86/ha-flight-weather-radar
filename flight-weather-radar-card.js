/**
 * Home Assistant Custom Lovelace Card: Flight Tracker & Weather Radar
 *
 * Drop this file into `/config/www/flight-weather-radar-card.js`
 * Register resource: `/local/flight-weather-radar-card.js` (JavaScript Module)
 *
 * Features:
 * - Auto-centers on Home Assistant's configured home coordinates (hass.config.latitude / longitude)
 * - Formatted specifically for XZE ATM0700D4 7.0" TFT LCD (800x480 / 5:3 widescreen) full-screen display
 * - 35-mile default radius (70-mile diameter) with proportional concentric rings (5 / 15 / 25 / 35 mi)
 * - Upper-right Time, Date & Live Weather HUD over dark glass; zero right sidebar; tap any plane for telemetry
 * - TV-grade >=20 dBZ clutter-filtered NEXRAD radar + broadcast emerald-green Doppler sweep + Esri dark map
 * - Multi-source ADS-B flight tracking (HA sensor -> local dump1090 -> OpenSky -> SIM Demo)
 */

const CARD_VERSION = "1.10.1";
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EARTH_RADIUS_MI = 3958.7613;
const MI_TO_NM = 0.868976;

const IEM_NEXRAD_LAYERS = [
  { id: "nexrad-n0q-900913-m45m", label: "-45m" },
  { id: "nexrad-n0q-900913-m40m", label: "-40m" },
  { id: "nexrad-n0q-900913-m35m", label: "-35m" },
  { id: "nexrad-n0q-900913-m30m", label: "-30m" },
  { id: "nexrad-n0q-900913-m25m", label: "-25m" },
  { id: "nexrad-n0q-900913-m20m", label: "-20m" },
  { id: "nexrad-n0q-900913-m15m", label: "-15m" },
  { id: "nexrad-n0q-900913-m10m", label: "-10m" },
  { id: "nexrad-n0q-900913-m05m", label: "-5m" },
  { id: "nexrad-n0q-900913", label: "LIVE" },
];

const THEMES = {
  modern: {
    name: "Modern",
    bg: "#040810",
    scopeBg: "#06101e",
    panel: "#0a1220",
    border: "rgba(56, 189, 248, 0.25)",
    ring: "rgba(56, 189, 248, 0.28)",
    ringOuter: "rgba(56, 189, 248, 0.82)",
    crosshair: "rgba(56, 189, 248, 0.14)",
    tick: "rgba(125, 211, 252, 0.48)",
    sweepRgb: "16, 138, 66",
    sweepBeam: "#179e52",
    home: "#38bdf8",
    text: "#e6eef8",
    muted: "#849bb8",
    accent: "#38bdf8",
    tileFilter: "sepia(0.30) hue-rotate(176deg) saturate(1.85) brightness(0.78) contrast(1.14)",
    roadFilter: "sepia(1) saturate(3.2) hue-rotate(4deg) brightness(1.06) contrast(1.12)",
    labelFilter: null,
  },
  atc: {
    name: "ATC Green",
    bg: "#020a05",
    scopeBg: "#04140a",
    panel: "#06150b",
    border: "rgba(34, 197, 94, 0.28)",
    ring: "rgba(34, 197, 94, 0.32)",
    ringOuter: "rgba(74, 222, 128, 0.85)",
    crosshair: "rgba(34, 197, 94, 0.16)",
    tick: "rgba(134, 239, 172, 0.50)",
    sweepRgb: "20, 145, 72",
    sweepBeam: "#22a85a",
    home: "#4ade80",
    text: "#dcfce7",
    muted: "#6ea881",
    accent: "#4ade80",
    tileFilter: "brightness(0.76) sepia(1) hue-rotate(85deg) saturate(1.5) contrast(1.12)",
    roadFilter: "sepia(1) hue-rotate(78deg) saturate(2.4) brightness(0.95)",
    labelFilter: null,
  },
  amber: {
    name: "Amber",
    bg: "#0c0702",
    scopeBg: "#150e04",
    panel: "#181005",
    border: "rgba(245, 158, 11, 0.28)",
    ring: "rgba(245, 158, 11, 0.32)",
    ringOuter: "rgba(251, 191, 36, 0.85)",
    crosshair: "rgba(245, 158, 11, 0.16)",
    tick: "rgba(253, 224, 71, 0.48)",
    sweepRgb: "180, 118, 18",
    sweepBeam: "#c98516",
    home: "#fbbf24",
    text: "#fef3c7",
    muted: "#b5955a",
    accent: "#fbbf24",
    tileFilter: "brightness(0.80) sepia(1) hue-rotate(5deg) saturate(1.5) contrast(1.12)",
    roadFilter: "sepia(1) hue-rotate(8deg) saturate(2.8) brightness(1.05)",
    labelFilter: null,
  },
};

function haversineMiles(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.sqrt(a));
}

function bearingDeg(lat1, lon1, lat2, lon2) {
  const y = Math.sin((lon2 - lon1) * DEG2RAD) * Math.cos(lat2 * DEG2RAD);
  const x =
    Math.cos(lat1 * DEG2RAD) * Math.sin(lat2 * DEG2RAD) -
    Math.sin(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.cos((lon2 - lon1) * DEG2RAD);
  return (Math.atan2(y, x) * RAD2DEG + 360) % 360;
}

function compassLabel(deg) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

function altitudeColor(altFt, themeKey) {
  if (themeKey === "atc") {
    if (altFt == null || altFt < 5000) return "#fde047";
    if (altFt < 15000) return "#86efac";
    return "#4ade80";
  }
  if (themeKey === "amber") {
    if (altFt == null || altFt < 5000) return "#fb7185";
    if (altFt < 15000) return "#fde047";
    return "#fbbf24";
  }
  if (altFt == null || altFt <= 0) return "#94a3b8";
  if (altFt < 5000) return "#f97316";
  if (altFt < 12000) return "#facc15";
  if (altFt < 25000) return "#4ade80";
  if (altFt < 35000) return "#38bdf8";
  return "#c084fc";
}

function inferCategory(typeCode, category, gs) {
  const cat = String(category || "").toUpperCase();
  const t = String(typeCode || "").toUpperCase();
  if (cat === "A7" || /^(EC|H1|H2|H4|H6|B06|B407|B412|B429|S76|S92|AW1|R22|R44|R66|AS35|AS50|UH|MH|CH47)/.test(t)) {
    return "heli";
  }
  if (cat === "A5" || /^(B74|B76|B77|B78|A33|A34|A35|A38|MD11|DC10|C17|C5|KC)/.test(t)) {
    return "heavy";
  }
  if (cat === "A1" || /^(C15|C17|C18|C20|PA2|PA3|PA4|SR2|BE3|BE5|DA4|M20|PC12)/.test(t) || (gs && gs > 40 && gs < 165)) {
    return "prop";
  }
  return "jet";
}

function drawAircraftIcon(ctx, cat, col) {
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  if (cat === "heli") {
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 4); ctx.lineTo(0, 9);
    ctx.moveTo(-2.5, 8.5); ctx.lineTo(2.5, 8.5);
    ctx.moveTo(-7, -5); ctx.lineTo(7, 5);
    ctx.moveTo(7, -5); ctx.lineTo(-7, 5);
    ctx.stroke();
  } else if (cat === "prop") {
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(1.5, -2); ctx.lineTo(7.5, -1); ctx.lineTo(7.5, 1);
    ctx.lineTo(1.5, 1); ctx.lineTo(1.2, 5.5); ctx.lineTo(3.5, 6.5); ctx.lineTo(3.5, 7.8);
    ctx.lineTo(0, 6.8); ctx.lineTo(-3.5, 7.8); ctx.lineTo(-3.5, 6.5); ctx.lineTo(-1.2, 5.5);
    ctx.lineTo(-1.5, 1); ctx.lineTo(-7.5, 1); ctx.lineTo(-7.5, -1); ctx.lineTo(-1.5, -2);
    ctx.closePath();
    ctx.fill();
  } else if (cat === "heavy") {
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.lineTo(2.2, -3); ctx.lineTo(10, 1.5); ctx.lineTo(10, 3.6);
    ctx.lineTo(2.2, 1.8); ctx.lineTo(1.7, 7); ctx.lineTo(4.8, 8.8); ctx.lineTo(4.8, 10.2);
    ctx.lineTo(0, 8.8); ctx.lineTo(-4.8, 10.2); ctx.lineTo(-4.8, 8.8); ctx.lineTo(-1.7, 7);
    ctx.lineTo(-2.2, 1.8); ctx.lineTo(-10, 3.6); ctx.lineTo(-10, 1.5); ctx.lineTo(-2.2, -3);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -8.5); ctx.lineTo(1.8, -2); ctx.lineTo(8.5, 1.5); ctx.lineTo(8.5, 3.3);
    ctx.lineTo(1.8, 1.5); ctx.lineTo(1.4, 6); ctx.lineTo(4, 7.5); ctx.lineTo(4, 9);
    ctx.lineTo(0, 7.5); ctx.lineTo(-4, 9); ctx.lineTo(-4, 7.5); ctx.lineTo(-1.4, 6);
    ctx.lineTo(-1.8, 1.5); ctx.lineTo(-8.5, 3.3); ctx.lineTo(-8.5, 1.5); ctx.lineTo(-1.8, -2);
    ctx.closePath();
    ctx.fill();
  }
}

const DEFAULT_US_AIRPORTS = [
  { code: "ATL", name: "Hartsfield-Jackson Atlanta Intl", lat: 33.6367, lon: -84.4281, tower: true, major: true },
  { code: "AUS", name: "Austin-Bergstrom Intl", lat: 30.1945, lon: -97.6699, tower: true, major: true },
  { code: "BNA", name: "Nashville Intl", lat: 36.1245, lon: -86.6782, tower: true, major: true },
  { code: "BOS", name: "Boston Logan Intl", lat: 42.3656, lon: -71.0096, tower: true, major: true },
  { code: "BWI", name: "Baltimore/Washington Intl", lat: 39.1754, lon: -76.6683, tower: true, major: true },
  { code: "CLT", name: "Charlotte Douglas Intl", lat: 35.2140, lon: -80.9431, tower: true, major: true },
  { code: "DCA", name: "Reagan National", lat: 38.8512, lon: -77.0402, tower: true, major: true },
  { code: "DEN", name: "Denver Intl", lat: 39.8561, lon: -104.6737, tower: true, major: true },
  { code: "DFW", name: "Dallas/Fort Worth Intl", lat: 32.8998, lon: -97.0403, tower: true, major: true },
  { code: "DTW", name: "Detroit Metro", lat: 42.2124, lon: -83.3534, tower: true, major: true },
  { code: "EWR", name: "Newark Liberty Intl", lat: 40.6895, lon: -74.1745, tower: true, major: true },
  { code: "IAD", name: "Washington Dulles Intl", lat: 38.9531, lon: -77.4565, tower: true, major: true },
  { code: "IAH", name: "Houston Bush Intercontinental", lat: 29.9902, lon: -95.3368, tower: true, major: true },
  { code: "IND", name: "Indianapolis Intl", lat: 39.7173, lon: -86.2944, tower: true, major: true },
  { code: "JFK", name: "John F. Kennedy Intl", lat: 40.6413, lon: -73.7781, tower: true, major: true },
  { code: "LAS", name: "Harry Reid Intl", lat: 36.0840, lon: -115.1537, tower: true, major: true },
  { code: "LAX", name: "Los Angeles Intl", lat: 33.9416, lon: -118.4085, tower: true, major: true },
  { code: "LGA", name: "LaGuardia", lat: 40.7769, lon: -73.8740, tower: true, major: true },
  { code: "MCI", name: "Kansas City Intl", lat: 39.2976, lon: -94.7139, tower: true, major: true },
  { code: "MCO", name: "Orlando Intl", lat: 28.4312, lon: -81.3081, tower: true, major: true },
  { code: "MDW", name: "Chicago Midway Intl", lat: 41.7868, lon: -87.7522, tower: true, major: true },
  { code: "MIA", name: "Miami Intl", lat: 25.7959, lon: -80.2870, tower: true, major: true },
  { code: "MKE", name: "Milwaukee Mitchell Intl", lat: 42.9469, lon: -87.8971, tower: true, major: true },
  { code: "MSP", name: "Minneapolis-St. Paul Intl", lat: 44.8848, lon: -93.2223, tower: true, major: true },
  { code: "ORD", name: "Chicago O'Hare Intl", lat: 41.9769, lon: -87.9081, tower: true, major: true },
  { code: "PDX", name: "Portland Intl", lat: 45.5898, lon: -122.5951, tower: true, major: true },
  { code: "PHL", name: "Philadelphia Intl", lat: 39.8744, lon: -75.2424, tower: true, major: true },
  { code: "PHX", name: "Phoenix Sky Harbor Intl", lat: 33.4373, lon: -112.0078, tower: true, major: true },
  { code: "SAN", name: "San Diego Intl", lat: 32.7338, lon: -117.1933, tower: true, major: true },
  { code: "SEA", name: "Seattle-Tacoma Intl", lat: 47.4502, lon: -122.3088, tower: true, major: true },
  { code: "SFO", name: "San Francisco Intl", lat: 37.6213, lon: -122.3790, tower: true, major: true },
  { code: "SLC", name: "Salt Lake City Intl", lat: 40.7899, lon: -111.9791, tower: true, major: true },
  { code: "STL", name: "St. Louis Lambert Intl", lat: 38.7487, lon: -90.3700, tower: true, major: true },
  { code: "TPA", name: "Tampa Intl", lat: 27.9755, lon: -82.5332, tower: true, major: true },
];

function drawAirportMarker(ctx, x, y, apt, themeName) {
  const isMajor = Boolean(apt.major);
  const isTower = Boolean(apt.tower || isMajor);
  // FAA VFR Sectional colors: aviation cyan/blue for towered airports, aviation magenta for non-towered GA fields
  const col =
    themeName === "atc"
      ? (isTower ? "#86efac" : "#4ade80")
      : themeName === "amber"
      ? (isTower ? "#fde047" : "#fb923c")
      : isMajor
      ? "#38bdf8"
      : isTower
      ? "#60a5fa"
      : "#e879f9";

  const r = isMajor ? 10.5 : isTower ? 8.0 : 6.8;

  ctx.save();
  ctx.translate(x, y);

  // Subtle dark halo behind symbol for readability over golden highways
  ctx.fillStyle = "rgba(4, 8, 16, 0.82)";
  ctx.beginPath();
  ctx.arc(0, 0, r + 3.0, 0, Math.PI * 2);
  ctx.fill();

  // Outer airport circle + 4 FAA sectional ticks (N/E/S/W)
  ctx.strokeStyle = col;
  ctx.lineWidth = isMajor ? 2.5 : 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  if (isTower) {
    const tOut = r + 3.8;
    ctx.lineWidth = isMajor ? 2.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(0, -tOut);
    ctx.moveTo(0, r); ctx.lineTo(0, tOut);
    ctx.moveTo(-r, 0); ctx.lineTo(-tOut, 0);
    ctx.moveTo(r, 0); ctx.lineTo(tOut, 0);
    ctx.stroke();
  }

  // Crossed runway bars inside airport circle
  ctx.strokeStyle = isMajor ? "#ffffff" : col;
  ctx.lineWidth = isMajor ? 2.0 : 1.6;
  const rw = r * 0.62;
  ctx.beginPath();
  ctx.moveTo(-rw, -rw * 0.35); ctx.lineTo(rw, rw * 0.35);
  if (isMajor) {
    ctx.moveTo(rw * 0.25, -rw); ctx.lineTo(-rw * 0.25, rw);
  }
  ctx.stroke();

  // Bold IATA/FAA airport code pill (+ compact airport name for major hubs)
  const code = String(apt.code || "").toUpperCase();
  if (code) {
    const shortName = isMajor && apt.name
      ? String(apt.name).replace(/\bInternational\b/gi, "Intl").replace(/\bRegional\b/gi, "Reg").slice(0, 22)
      : "";
    ctx.font = isMajor
      ? "800 14px ui-monospace, SFMono-Regular, Menlo, monospace"
      : "800 12.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const codeW = ctx.measureText(code).width;
    let nameW = 0;
    if (shortName) {
      ctx.font = "700 10.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      nameW = ctx.measureText(shortName).width;
    }
    const pillW = Math.ceil(Math.max(codeW, nameW)) + 10;
    const py = r + 5.0;
    const ph = shortName ? 32 : (isMajor ? 18 : 16);
    ctx.fillStyle = "rgba(4, 8, 16, 0.88)";
    ctx.fillRect(-pillW / 2, py - 1.5, pillW, ph);
    ctx.strokeStyle = isMajor ? col : "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = isMajor ? 1.2 : 0.9;
    ctx.strokeRect(-pillW / 2, py - 1.5, pillW, ph);
    ctx.font = isMajor
      ? "800 14px ui-monospace, SFMono-Regular, Menlo, monospace"
      : "800 12.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = isMajor ? "#ffffff" : col;
    ctx.fillText(code, 0, py + 1);
    if (shortName) {
      ctx.font = "700 10.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      ctx.fillStyle = col;
      ctx.fillText(shortName, 0, py + 17);
    }
  }
  ctx.restore();
}

const DEFAULT_US_PLACES = [
  { name: "Atlanta", lat: 33.749, lon: -84.388, tier: 1 },
  { name: "Austin", lat: 30.2672, lon: -97.7431, tier: 1 },
  { name: "Baltimore", lat: 39.2904, lon: -76.6122, tier: 1 },
  { name: "Boston", lat: 42.3601, lon: -71.0589, tier: 1 },
  { name: "Charlotte", lat: 35.2271, lon: -80.8431, tier: 1 },
  { name: "Chicago", lat: 41.8781, lon: -87.6298, tier: 1 },
  { name: "Dallas", lat: 32.7767, lon: -96.797, tier: 1 },
  { name: "Denver", lat: 39.7392, lon: -104.9903, tier: 1 },
  { name: "Detroit", lat: 42.3314, lon: -83.0458, tier: 1 },
  { name: "Houston", lat: 29.7604, lon: -95.3698, tier: 1 },
  { name: "Indianapolis", lat: 39.7684, lon: -86.1581, tier: 1 },
  { name: "Kansas City", lat: 39.0997, lon: -94.5786, tier: 1 },
  { name: "Las Vegas", lat: 36.1699, lon: -115.1398, tier: 1 },
  { name: "Los Angeles", lat: 34.0522, lon: -118.2437, tier: 1 },
  { name: "Madison", lat: 43.0731, lon: -89.4012, tier: 1 },
  { name: "Miami", lat: 25.7617, lon: -80.1918, tier: 1 },
  { name: "Milwaukee", lat: 43.0389, lon: -87.9065, tier: 1 },
  { name: "Minneapolis", lat: 44.9778, lon: -93.265, tier: 1 },
  { name: "Nashville", lat: 36.1627, lon: -86.7816, tier: 1 },
  { name: "New York", lat: 40.7128, lon: -74.006, tier: 1 },
  { name: "Orlando", lat: 28.5383, lon: -81.3792, tier: 1 },
  { name: "Philadelphia", lat: 39.9526, lon: -75.1652, tier: 1 },
  { name: "Phoenix", lat: 33.4484, lon: -112.074, tier: 1 },
  { name: "Portland", lat: 45.5152, lon: -122.6784, tier: 1 },
  { name: "Salt Lake City", lat: 40.7608, lon: -111.891, tier: 1 },
  { name: "San Diego", lat: 32.7157, lon: -117.1611, tier: 1 },
  { name: "San Francisco", lat: 37.7749, lon: -122.4194, tier: 1 },
  { name: "Seattle", lat: 47.6062, lon: -122.3321, tier: 1 },
  { name: "St. Louis", lat: 38.627, lon: -90.1994, tier: 1 },
  { name: "Tampa", lat: 27.9506, lon: -82.4572, tier: 1 },
  { name: "Washington", lat: 38.9072, lon: -77.0369, tier: 1 },
];

function drawPlaceLabel(ctx, x, y, place, themeName, placedBoxes) {
  const tier = Number(place.tier) || 2;
  const rawName = String(place.name || "").trim();
  if (!rawName) return false;
  const text = tier === 1 ? rawName.toUpperCase() : rawName;
  const font =
    tier === 1
      ? "800 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      : tier === 2
      ? "700 13.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      : "700 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  const h = tier === 1 ? 18 : tier === 2 ? 16 : 14;

  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const pad = 4;
  const box = {
    x0: rx - tw / 2 - pad,
    y0: ry - h - 4,
    x1: rx + tw / 2 + pad,
    y1: ry + 4,
  };

  if (placedBoxes) {
    for (const b of placedBoxes) {
      if (box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0) {
        ctx.restore();
        return false;
      }
    }
    placedBoxes.push(box);
  }

  const fillCol =
    themeName === "atc"
      ? (tier === 1 ? "#dcfce7" : tier === 2 ? "#bbf7d0" : "#86efac")
      : themeName === "amber"
      ? (tier === 1 ? "#fef3c7" : tier === 2 ? "#fde68a" : "#fcd34d")
      : tier === 1
      ? "#f8fafc"
      : tier === 2
      ? "#e2e8f0"
      : "#cbd5e1";

  ctx.fillStyle = tier === 1 ? fillCol : "rgba(203, 213, 225, 0.85)";
  ctx.beginPath();
  ctx.arc(rx, ry, tier === 1 ? 3 : 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = tier === 1 ? 4.5 : 3.8;
  ctx.strokeStyle = "rgba(4, 8, 16, 0.94)";
  ctx.strokeText(text, rx, ry - 4);
  ctx.fillStyle = fillCol;
  ctx.fillText(text, rx, ry - 4);
  ctx.restore();
  return true;
}

function latLonToTileFloat(lat, lon, z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const latRad = lat * DEG2RAD;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

class FlightWeatherRadarCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._aircraft = [];
    this._trails = new Map();
    this._selectedHex = null;
    this._tileCache = new Map();
    this._radarCache = new Map();
    this._radarFrameIdx = IEM_NEXRAD_LAYERS.length - 1;
    this._radarPlaying = true;
    this._showWeather = true;
    this._showBasemap = true;
    this._showSweep = true;
    this._showAirports = true;
    this._showLabels = true;
    this._airports = DEFAULT_US_AIRPORTS;
    this._places = DEFAULT_US_PLACES;
    this._dpr = 1;
    this._sweepAngle = -Math.PI / 2;
    this._lastFrameTs = 0;
    this._lastPollTs = 0;
    this._lastRadarTick = 0;
    this._lastRadarCacheBust = Math.floor(Date.now() / 300000);
    this._feedSource = "INIT";
    this._feedError = null;
    this._rafId = null;
    this._pollTimer = null;
    this._resizeObserver = null;
    this._rendered = false;
    this._demoMode = false;
    this._demoPlanes = null;
    this._theme = "modern";
    this._radiusMiles = 35; // 35-mile radius (70-mile diameter) default
    this._mapStyle = "dark"; // "dark" (Esri dark base + roads + vector city labels), "streets", or "off"
    this._displayShape = "rect"; // "rect" (full-bleed XZE ATM0700D4 800x480) or "scope"
    this._showSidebar = false;
    this._showHeader = true;
    this._userPickedHex = false;
    this._units = "mi";
  }

  static getStubConfig() {
    return {
      title: "Home Airspace & Weather",
      radius_miles: 35,
      units: "mi",
      theme: "modern",
      map_style: "dark",
      display_shape: "rect",
      show_sidebar: false,
      show_header: true,
      show_airports: true,
      entity: "sensor.nearby_flights",
      weather_entity: "weather.forecast_home",
      show_weather_radar: true,
      show_basemap: true,
      show_sweep: true,
      poll_interval: 15,
    };
  }

  setConfig(config) {
    this._config = {
      title: "Home Radar",
      radius_miles: 35,
      units: "mi",
      theme: "modern",
      map_style: "dark",
      display_shape: "rect",
      show_sidebar: false,
      show_header: true,
      show_airports: true,
      show_weather_radar: true,
      show_basemap: true,
      show_sweep: true,
      show_labels: true,
      poll_interval: 15,
      height: null,
      ...config,
    };
    this._radiusMiles = Number(this._config.radius_miles) || 35;
    this._units = this._config.units === "nm" ? "nm" : "mi";
    this._theme = THEMES[this._config.theme] ? this._config.theme : "modern";
    this._displayShape = this._config.display_shape === "scope" ? "scope" : "rect";
    this._showSidebar = Boolean(this._config.show_sidebar);
    this._showHeader = this._config.show_header !== false;
    this._showAirports = this._config.show_airports !== false;
    this._airports = Array.isArray(this._config.airports) && this._config.airports.length > 0
      ? this._config.airports
      : DEFAULT_US_AIRPORTS;
    this._places = Array.isArray(this._config.places) && this._config.places.length > 0
      ? this._config.places
      : DEFAULT_US_PLACES;
    this._showWeather = this._config.show_weather_radar !== false;
    this._showBasemap = this._config.show_basemap !== false;
    this._mapStyle = !this._showBasemap
      ? "off"
      : ["dark", "streets", "off"].includes(this._config.map_style)
      ? this._config.map_style
      : "dark";
    this._showSweep = this._config.show_sweep !== false;
    this._showLabels = this._config.show_labels !== false;
    this._demoMode = Boolean(this._config.demo_mode);

    if (this._rendered) {
      this._applyTheme();
      this._updateControlsUI();
      this._fetchFlights();
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._rendered) {
      this._renderShell();
    }
    this._syncFromHass();
  }

  getCardSize() {
    return 7;
  }

  connectedCallback() {
    if (!this._rendered) {
      this._renderShell();
    }
    this._startLoops();
  }

  disconnectedCallback() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._pollTimer) clearInterval(this._pollTimer);
    if (this._wxTimer) clearInterval(this._wxTimer);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    this._rafId = null;
    this._pollTimer = null;
    this._wxTimer = null;
  }

  _getHomeCoords() {
    const lat = this._config.latitude ?? this._hass?.config?.latitude ?? 43.0389;
    const lon = this._config.longitude ?? this._hass?.config?.longitude ?? -87.9065;
    return { lat: Number(lat), lon: Number(lon) };
  }

  _getTheme() {
    return THEMES[this._theme] || THEMES.modern;
  }

  _renderShell() {
    this._rendered = true;
    const hCfg = this._config.height;
    const isKiosk = hCfg === "100vh" || hCfg === "7in" || hCfg === "kiosk" || !this._showHeader;
    const heightCss =
      hCfg === "100vh"
        ? "100vh"
        : hCfg === "full"
        ? "calc(100vh - 58px)"
        : typeof hCfg === "string" && hCfg.trim()
        ? hCfg.trim()
        : Number(hCfg) > 0
        ? `${Number(hCfg)}px`
        : "auto";

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
          --r-bg: #040810;
          --r-panel: #0a1220;
          --r-border: rgba(56, 189, 248, 0.28);
          --r-text: #e6eef8;
          --r-muted: #8ca4c0;
          --r-accent: #38bdf8;
        }
        /* Formatted for XZE ATM0700D4 7.0" TFT LCD (800x480 / 5:3 landscape) */
        .card {
          background: var(--r-bg);
          color: var(--r-text);
          border: ${isKiosk ? "none" : "1px solid var(--r-border)"};
          border-radius: ${isKiosk ? "0" : "var(--ha-card-border-radius, 10px)"};
          overflow: hidden;
          display: flex;
          flex-direction: column;
          width: 100%;
          max-width: ${isKiosk ? "100vw" : "calc((100vh - 58px) * 800 / 480)"};
          aspect-ratio: 800 / 480;
          height: ${heightCss};
          max-height: ${isKiosk ? "100vh" : "calc(100vh - 58px)"};
          margin: 0 auto;
          min-height: 320px;
          box-sizing: border-box;
          user-select: none;
        }
        /* Native 800x480 XZE ATM0700D4 fullscreen fit */
        @media (max-width: 820px) and (max-height: 500px) {
          .card {
            max-width: 100vw;
            width: 100vw;
            height: 100vh;
            max-height: 100vh;
            border: none;
            border-radius: 0;
          }
        }
        .topbar {
          display: ${this._showHeader ? "flex" : "none"};
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 4px 8px;
          background: var(--r-panel);
          border-bottom: 1px solid var(--r-border);
          flex-shrink: 0;
        }
        .title-group { display: flex; align-items: center; gap: 6px; min-width: 0; }
        .live-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: #22c55e; box-shadow: 0 0 8px #22c55e; flex-shrink: 0;
        }
        .live-dot.demo { background: #f59e0b; box-shadow: 0 0 8px #f59e0b; }
        .live-dot.err { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
        .title {
          font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em;
          text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .badge {
          font-size: 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          padding: 1.5px 6px; border-radius: 999px; border: 1px solid var(--r-border);
          color: var(--r-accent); background: rgba(255,255,255,0.04); white-space: nowrap;
        }
        .controls { display: flex; align-items: center; gap: 4px; overflow-x: auto; }
        button {
          background: rgba(255,255,255,0.05); color: var(--r-muted);
          border: 1px solid var(--r-border); border-radius: 6px; padding: 3px 7px;
          min-height: 24px; font-size: 10px; font-weight: 700; cursor: pointer;
          white-space: nowrap; touch-action: manipulation;
        }
        button:hover { color: var(--r-text); }
        button.active { color: var(--r-bg); background: var(--r-accent); border-color: var(--r-accent); }
        .main {
          display: grid;
          grid-template-columns: ${this._showSidebar ? "1fr 224px" : "1fr"};
          flex: 1;
          min-height: 0;
        }
        .scope-wrap { position: relative; min-width: 0; min-height: 0; background: var(--r-bg); overflow: hidden; }
        canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }

        /* Crisp high-contrast HUD overlays tuned for XZE ATM0700D4 800x480 TFT */
        .scope-hud-tl, .scope-hud-tr, .scope-hud-bl, .scope-hud-br {
          position: absolute; pointer-events: none;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          text-shadow: 0 1px 3px rgba(0,0,0,0.95);
        }
        .scope-hud-tl {
          top: 10px; left: 10px; color: var(--r-text);
          font-size: 13px; font-weight: 700; line-height: 1.35;
          background: rgba(4, 8, 16, 0.84); border: 1px solid var(--r-border);
          padding: 7px 11px; border-radius: 9px; backdrop-filter: blur(5px);
          display: flex; align-items: center; gap: 8px;
        }
        .hud-dot {
          width: 9px; height: 9px; border-radius: 50%;
          background: #22c55e; box-shadow: 0 0 8px #22c55e; flex-shrink: 0;
        }
        .hud-dot.demo { background: #f59e0b; box-shadow: 0 0 8px #f59e0b; }
        .hud-dot.err { background: #ef4444; box-shadow: 0 0 8px #ef4444; }

        /* Upper-Right Time, Date & Weather HUD Card (large high-contrast for 7" ATM0700D4) */
        .scope-hud-tr {
          top: 10px; right: 10px; text-align: right;
          background: rgba(4, 8, 16, 0.86); border: 1px solid var(--r-border);
          padding: 10px 14px; border-radius: 11px; backdrop-filter: blur(6px);
          min-width: 205px;
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
        }
        .hud-time {
          font-size: 36px; font-weight: 800; color: #f8fafc; line-height: 1.02;
          letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        .hud-date {
          font-size: 14px; font-weight: 700; color: var(--r-accent);
          letter-spacing: 0.05em; text-transform: uppercase; margin-top: 3px;
        }
        .hud-div {
          height: 1px; background: var(--r-border); margin: 7px 0;
        }
        .hud-wx-top {
          display: flex; align-items: baseline; justify-content: flex-end; gap: 9px;
        }
        .hud-temp {
          font-size: 32px; font-weight: 800; color: var(--r-accent);
          font-variant-numeric: tabular-nums; line-height: 1;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        .hud-cond {
          font-size: 15px; font-weight: 700; color: var(--r-text);
          text-transform: capitalize;
        }
        .hud-wx-sub {
          font-size: 12.5px; font-weight: 600; color: var(--r-muted); margin-top: 4px;
        }
        @media (max-width: 820px) and (max-height: 500px) {
          .scope-hud-tr { padding: 8px 12px; min-width: 185px; }
          .hud-time { font-size: 32px; }
          .hud-date { font-size: 13px; }
          .hud-temp { font-size: 28px; }
          .hud-cond { font-size: 14px; }
          .hud-wx-sub { font-size: 11.5px; }
        }

        .scope-hud-bl {
          bottom: 10px; left: 10px; display: flex; align-items: center; gap: 7px;
          font-size: 11.5px; font-weight: 700;
          background: rgba(4,8,16,0.85); padding: 5px 10px; border-radius: 8px;
          border: 1px solid var(--r-border); backdrop-filter: blur(4px);
        }
        .scope-hud-br {
          bottom: 10px; right: 10px; display: flex; align-items: center; gap: 8px;
          background: rgba(4,8,16,0.85); padding: 5px 10px; border-radius: 8px;
          border: 1px solid var(--r-border); backdrop-filter: blur(4px);
          font-size: 11.5px; font-weight: 700;
        }
        .alt-key { display: inline-flex; align-items: center; gap: 4px; color: var(--r-text); }
        .alt-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
        .dbz-bar {
          width: 68px; height: 8px; border-radius: 4px;
          background: linear-gradient(90deg, #00e400, #00a800, #ffff00, #ff8c00, #ff0000, #c800ff);
        }

        /* Bold tap-to-inspect selected aircraft / airport telemetry chip (bottom-center) */
        .ac-chip {
          position: absolute; bottom: 44px; left: 50%; transform: translateX(-50%);
          display: none; align-items: center; gap: 10px;
          background: rgba(4, 10, 20, 0.92); border: 1.5px solid var(--r-accent);
          border-radius: 10px; padding: 8px 14px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; font-weight: 700;
          color: var(--r-text); white-space: nowrap; box-shadow: 0 6px 20px rgba(0,0,0,0.65);
          z-index: 4;
        }
        .ac-chip.visible { display: flex; }
        .ac-chip-cs { font-weight: 800; color: var(--r-accent); font-size: 16px; }
        .ac-chip-close {
          background: transparent; border: none; color: var(--r-muted);
          padding: 0 4px; min-height: auto; font-size: 16px; cursor: pointer;
        }

        .sidebar {
          display: ${this._showSidebar ? "flex" : "none"};
          background: var(--r-panel); border-left: 1px solid var(--r-border);
          flex-direction: column; min-height: 0; overflow: hidden;
        }
        .detail-box {
          padding: 7px 10px; border-bottom: 1px solid var(--r-border);
          background: rgba(255,255,255,0.025); flex-shrink: 0;
        }
        .detail-head { display: flex; align-items: baseline; justify-content: space-between; gap: 4px; margin-bottom: 4px; }
        .callsign { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; font-weight: 800; color: var(--r-accent); }
        .ac-type { font-size: 10px; color: var(--r-muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
        .detail-grid {
          display: grid; grid-template-columns: 1fr 1fr; gap: 4px 8px;
          font-size: 10.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        .detail-grid span.lbl { color: var(--r-muted); display: block; font-size: 8.5px; text-transform: uppercase; }
        .detail-grid span.val { color: var(--r-text); font-weight: 600; }
        .list-header {
          padding: 5px 10px; font-size: 9.5px; font-weight: 700; letter-spacing: 0.06em;
          text-transform: uppercase; color: var(--r-muted); border-bottom: 1px solid var(--r-border);
          display: flex; justify-content: space-between; flex-shrink: 0;
        }
        .flight-list { flex: 1; overflow-y: auto; min-height: 0; }
        .flight-row {
          padding: 5px 10px; border-bottom: 1px solid rgba(255,255,255,0.04);
          display: flex; align-items: center; justify-content: space-between; gap: 6px;
          cursor: pointer; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px;
        }
        .flight-row:hover { background: rgba(255,255,255,0.04); }
        .flight-row.selected { background: rgba(56, 189, 248, 0.14); border-left: 3px solid var(--r-accent); padding-left: 7px; }
        .row-left { display: flex; flex-direction: column; min-width: 0; }
        .row-cs { font-weight: 700; color: var(--r-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .row-sub { font-size: 9.5px; color: var(--r-muted); }
        .row-right { text-align: right; flex-shrink: 0; }
        .row-alt { font-weight: 700; }
        .row-dist { font-size: 9.5px; color: var(--r-muted); }
        .empty { padding: 14px 10px; text-align: center; font-size: 11px; color: var(--r-muted); }
      </style>
      <div class="card">
        <div class="topbar">
          <div class="title-group">
            <span class="live-dot" id="liveDot"></span>
            <span class="title" id="cardTitle">Home Radar</span>
            <span class="badge" id="rangeBadge">35 mi RAD</span>
          </div>
          <div class="controls">
            <button id="btnRange" title="Cycle range radius">35 mi</button>
            <button id="btnMap" class="active" title="Cycle map underlay (Dark / Streets / Off)">MAP</button>
            <button id="btnAirports" class="active" title="Toggle airport markers">APT</button>
            <button id="btnWx" class="active" title="Toggle weather radar">WX</button>
            <button id="btnSweep" class="active" title="Toggle Doppler sweep">SWP</button>
            <button id="btnTheme" title="Switch radar theme">THM</button>
            <button id="btnSim" title="Toggle simulated demo flights">SIM</button>
          </div>
        </div>
        <div class="main">
          <div class="scope-wrap" id="scopeWrap">
            <canvas id="radarCanvas"></canvas>
            <div class="scope-hud-tl">
              <span class="hud-dot" id="hudDot"></span>
              <span id="hudTL">INITIALIZING</span>
            </div>
            <div class="scope-hud-tr" id="hudTR">
              <div class="hud-time" id="hudClock">--:--</div>
              <div class="hud-date" id="hudDate">---</div>
              <div class="hud-div"></div>
              <div class="hud-wx-top">
                <span class="hud-cond" id="wxCond">--</span>
                <span class="hud-temp" id="wxTemp">--°</span>
              </div>
              <div class="hud-wx-sub" id="wxSub">Wind --</div>
            </div>
            <div class="ac-chip" id="acChip">
              <span class="ac-chip-cs" id="chipCs">--</span>
              <span id="chipInfo">--</span>
              <button class="ac-chip-close" id="chipClose" title="Dismiss">✕</button>
            </div>
            <div class="scope-hud-bl" id="hudBL">
              <span id="radarTime">NEXRAD LIVE</span>
              <div class="dbz-bar"></div>
              <span>dBZ</span>
            </div>
            <div class="scope-hud-br" id="hudBR">
              <span class="alt-key"><span class="alt-dot" style="background:#f97316"></span>&lt;5k</span>
              <span class="alt-key"><span class="alt-dot" style="background:#facc15"></span>&lt;12k</span>
              <span class="alt-key"><span class="alt-dot" style="background:#4ade80"></span>&lt;25k</span>
              <span class="alt-key"><span class="alt-dot" style="background:#38bdf8"></span>&lt;35k</span>
              <span class="alt-key"><span class="alt-dot" style="background:#c084fc"></span>35k+</span>
            </div>
          </div>
          <div class="sidebar">
            <div class="detail-box" id="detailBox">
              <div class="detail-head">
                <span class="callsign" id="dCallsign">SCANNING</span>
                <span class="ac-type" id="dType">--</span>
              </div>
              <div class="detail-grid" id="dGrid">
                <div><span class="lbl">ALT</span><span class="val">--</span></div>
                <div><span class="lbl">SPD</span><span class="val">--</span></div>
                <div><span class="lbl">DIST</span><span class="val">--</span></div>
                <div><span class="lbl">HDG</span><span class="val">--</span></div>
              </div>
            </div>
            <div class="list-header">
              <span>NEAREST TRAFFIC</span>
              <span id="acCount">0 ACFT</span>
            </div>
            <div class="flight-list" id="flightList">
              <div class="empty">Waiting for aircraft feed…</div>
            </div>
          </div>
        </div>
      </div>
    `;

    this._canvas = this.shadowRoot.getElementById("radarCanvas");
    this._ctx = this._canvas.getContext("2d");
    this._scopeWrap = this.shadowRoot.getElementById("scopeWrap");

    this.shadowRoot.getElementById("chipClose").addEventListener("click", (e) => {
      e.stopPropagation();
      this._userPickedHex = false;
      this._selectedHex = null;
      this.shadowRoot.getElementById("acChip")?.classList.remove("visible");
    });

    this.shadowRoot.getElementById("btnRange").addEventListener("click", () => {
      const steps = [15, 35, 60, 120];
      const idx = steps.indexOf(this._radiusMiles);
      this._radiusMiles = steps[(idx + 1) % steps.length];
      this._tileCache.clear();
      this._radarCache.clear();
      this._updateControlsUI();
      this._fetchFlights();
    });

    this.shadowRoot.getElementById("btnMap").addEventListener("click", () => {
      const modes = ["dark", "streets", "off"];
      this._mapStyle = modes[(modes.indexOf(this._mapStyle) + 1) % modes.length];
      this._showBasemap = this._mapStyle !== "off";
      this._tileCache.clear();
      this._updateControlsUI();
    });

    this.shadowRoot.getElementById("btnAirports").addEventListener("click", () => {
      this._showAirports = !this._showAirports;
      this._updateControlsUI();
    });

    this.shadowRoot.getElementById("btnWx").addEventListener("click", () => {
      this._showWeather = !this._showWeather;
      this._updateControlsUI();
    });

    this.shadowRoot.getElementById("btnSweep").addEventListener("click", () => {
      this._showSweep = !this._showSweep;
      this._updateControlsUI();
    });

    this.shadowRoot.getElementById("btnTheme").addEventListener("click", () => {
      const keys = Object.keys(THEMES);
      this._theme = keys[(keys.indexOf(this._theme) + 1) % keys.length];
      this._applyTheme();
    });

    this.shadowRoot.getElementById("btnSim").addEventListener("click", () => {
      this._demoMode = !this._demoMode;
      this._trails.clear();
      if (!this._demoMode) {
        this._aircraft = [];
        this._demoPlanes = null;
      }
      this._updateControlsUI();
      this._fetchFlights();
    });

    this._canvas.addEventListener("click", (e) => this._handleCanvasClick(e));

    this._resizeObserver = new ResizeObserver(() => this._resizeCanvas());
    this._resizeObserver.observe(this._scopeWrap);

    this._applyTheme();
    this._updateControlsUI();
    this._resizeCanvas();
  }

  _applyTheme() {
    const t = this._getTheme();
    this.style.setProperty("--r-bg", t.bg);
    this.style.setProperty("--r-panel", t.panel);
    this.style.setProperty("--r-border", t.border);
    this.style.setProperty("--r-text", t.text);
    this.style.setProperty("--r-muted", t.muted);
    this.style.setProperty("--r-accent", t.accent);
  }

  _updateControlsUI() {
    if (!this._rendered) return;
    const unit = this._units;
    const displayR = unit === "nm" ? Math.round(this._radiusMiles * MI_TO_NM) : this._radiusMiles;
    this.shadowRoot.getElementById("cardTitle").textContent = this._config.title || "Home Radar";
    this.shadowRoot.getElementById("rangeBadge").textContent = `${displayR} ${unit} RAD`;
    this.shadowRoot.getElementById("btnRange").textContent = `${displayR} ${unit}`;
    const mapBtn = this.shadowRoot.getElementById("btnMap");
    mapBtn.classList.toggle("active", this._mapStyle !== "off");
    mapBtn.textContent = this._mapStyle === "streets" ? "STR" : "MAP";
    const aptBtn = this.shadowRoot.getElementById("btnAirports");
    if (aptBtn) aptBtn.classList.toggle("active", this._showAirports);
    this.shadowRoot.getElementById("btnWx").classList.toggle("active", this._showWeather);
    this.shadowRoot.getElementById("btnSweep").classList.toggle("active", this._showSweep);
    const simBtn = this.shadowRoot.getElementById("btnSim");
    if (simBtn) simBtn.classList.toggle("active", this._demoMode);
    this.shadowRoot.getElementById("hudBL").style.display = this._showWeather ? "flex" : "none";
  }

  _resizeCanvas() {
    if (!this._canvas || !this._scopeWrap) return;
    const rect = this._scopeWrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this._dpr = dpr;
    this._w = Math.max(1, Math.round(rect.width));
    this._h = Math.max(1, Math.round(rect.height));
    this._canvas.width = Math.round(this._w * dpr);
    this._canvas.height = Math.round(this._h * dpr);
    this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _syncFromHass() {
    if (!this._hass) return;
    const wxId = this._config.weather_entity;
    const wxState = wxId && this._hass.states[wxId];
    if (wxState) {
      const temp = wxState.attributes?.temperature;
      const unit = wxState.attributes?.temperature_unit || "°F";
      const wind = wxState.attributes?.wind_speed;
      const windBearing = wxState.attributes?.wind_bearing;
      const windUnit = wxState.attributes?.wind_speed_unit || "mph";
      const humidity = wxState.attributes?.humidity;
      const cond = String(wxState.state || "").replace(/-/g, " ").replace(/partlycloudy/i, "partly cloudy");
      const tempEl = this.shadowRoot.getElementById("wxTemp");
      const condEl = this.shadowRoot.getElementById("wxCond");
      const subEl = this.shadowRoot.getElementById("wxSub");
      if (tempEl) tempEl.textContent = temp != null ? `${Math.round(temp)}${unit}` : "--°";
      if (condEl) condEl.textContent = cond || "Local";
      if (subEl) {
        const parts = [];
        if (wind != null) {
          const dir = windBearing != null ? `${compassLabel(Number(windBearing))} ` : "Wind ";
          parts.push(`${dir}${Math.round(wind)} ${windUnit}`);
        }
        if (humidity != null) parts.push(`${Math.round(humidity)}% RH`);
        subEl.textContent = parts.join(" · ") || "Local";
      }
    }

    const entityId = this._config.entity;
    const flightState = entityId && this._hass.states[entityId];
    if (flightState && !this._demoMode) {
      const acRaw =
        flightState.attributes?.aircraft ||
        flightState.attributes?.ac ||
        flightState.attributes?.flights;
      if (Array.isArray(acRaw)) {
        this._ingestAircraft(acRaw, "HA LIVE");
      }
    }
  }

  _startLoops() {
    this._fetchFlights();
    this._fetchLocalWeather();
    const pollSec = Math.max(5, Number(this._config.poll_interval) || 15);
    this._pollTimer = setInterval(() => this._fetchFlights(), pollSec * 1000);
    this._wxTimer = setInterval(() => this._fetchLocalWeather(), 10 * 60 * 1000);

    const tick = (ts) => {
      if (ts - this._lastFrameTs >= 40) {
        const dt = Math.min(0.2, (ts - (this._lastFrameTs || ts)) / 1000);
        this._lastFrameTs = ts;
        this._stepSimulation(dt, ts);
        this._draw();
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  async _fetchFlights() {
    if (this._demoMode) {
      this._ensureDemoPlanes();
      this._feedSource = "SIM DEMO";
      this._feedError = null;
      this._updateStatusDot();
      return;
    }

    const entityId = this._config.entity;
    const flightState = entityId && this._hass?.states?.[entityId];
    const haList =
      flightState?.attributes?.aircraft ||
      flightState?.attributes?.ac ||
      flightState?.attributes?.flights;
    if (Array.isArray(haList)) {
      this._ingestAircraft(haList, "HA LIVE");
      return;
    }

    const { lat, lon } = this._getHomeCoords();

    if (this._config.local_adsb_url) {
      try {
        const res = await fetch(this._config.local_adsb_url, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          this._ingestAircraft(data.aircraft || data.ac || [], "LOCAL ADS-B");
          return;
        }
      } catch (err) {
        this._feedError = `Local ADS-B: ${err.message}`;
      }
    }

    // Direct OpenSky Network bounding box (respects 60s cooldown on HTTP 429)
    const now = Date.now();
    if (!this._openskyBackoffUntil || now >= this._openskyBackoffUntil) {
      try {
        const rDegLat = (this._radiusMiles * 1.1) / 69.0;
        const rDegLon = rDegLat / Math.max(0.2, Math.cos(lat * DEG2RAD));
        const url = `https://opensky-network.org/api/states/all?lamin=${(lat - rDegLat).toFixed(4)}&lomin=${(lon - rDegLon).toFixed(4)}&lamax=${(lat + rDegLat).toFixed(4)}&lomax=${(lon + rDegLon).toFixed(4)}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const states = Array.isArray(data.states) ? data.states : [];
          const normalized = states
            .filter((s) => s[5] != null && s[6] != null)
            .map((s) => ({
              hex: s[0],
              flight: (s[1] || s[0] || "").trim(),
              lon: s[5],
              lat: s[6],
              alt_baro: s[7] != null ? Math.round(s[7] * 3.28084) : null,
              gs: s[9] != null ? Math.round(s[9] * 1.94384) : null,
              track: s[10] != null ? Math.round(s[10]) : 0,
              baro_rate: s[11] != null ? Math.round(s[11] * 196.85) : 0,
              squawk: s[14] || "",
              t: "",
              r: "",
            }));
          this._ingestAircraft(normalized, "OPENSKY LIVE");
          return;
        } else if (res.status === 429) {
          this._openskyBackoffUntil = now + 60000;
          this._feedError = "OpenSky rate-limited (429). Add sensor.nearby_flights in configuration.yaml for unlimited 15s adsb.lol updates.";
          this._feedSource = "RATE LIMIT";
        } else {
          this._feedError = `OpenSky HTTP ${res.status}`;
          this._feedSource = `HTTP ${res.status}`;
        }
      } catch (err) {
        this._openskyBackoffUntil = now + 45000;
        this._feedError = "Browser blocked OpenSky (CORS/network). Add sensor.nearby_flights in configuration.yaml — or tap SIM to preview.";
        this._feedSource = "NO FEED";
      }
    }

    this._updateStatusDot();
    if (this._aircraft.length === 0) {
      const listEl = this.shadowRoot.getElementById("flightList");
      if (listEl && this._feedError) {
        listEl.innerHTML = `<div class="empty">${this._feedError}</div>`;
      }
    }
  }

  async _fetchLocalWeather() {
    // Prefer Home Assistant weather entity when present
    const wxId = this._config.weather_entity;
    if (wxId && this._hass?.states?.[wxId]) return;

    const { lat, lon } = this._getHomeCoords();
    // 1. Try official NOAA / National Weather Service nearest ASOS station
    try {
      const ptRes = await fetch(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
      if (ptRes.ok) {
        const pt = await ptRes.json();
        const stUrl = pt.properties?.observationStations;
        if (stUrl) {
          const stRes = await fetch(stUrl);
          const stData = stRes.ok ? await stRes.json() : null;
          const stationId = stData?.features?.[0]?.properties?.stationIdentifier;
          if (stationId) {
            const obsRes = await fetch(`https://api.weather.gov/stations/${stationId}/observations/latest`);
            if (obsRes.ok) {
              const props = (await obsRes.json()).properties || {};
              const tempC = props.temperature?.value;
              const windKmh = props.windSpeed?.value;
              const gustKmh = props.windGust?.value;
              const windDir = props.windDirection?.value;
              const desc = props.textDescription || stationId;
              if (tempC != null) {
                const tempF = Math.round((tempC * 9) / 5 + 32);
                const wMph = windKmh != null ? Math.round(windKmh * 0.621371) : null;
                const gMph = gustKmh != null ? Math.round(gustKmh * 0.621371) : null;
                const rh = props.relativeHumidity?.value != null ? Math.round(props.relativeHumidity.value) : null;
                const wParts = [];
                if (wMph != null) wParts.push(`${compassLabel(windDir || 0)} ${wMph}${gMph ? "G" + gMph : ""} mph`);
                if (rh != null) wParts.push(`${rh}% RH`);
                const tempEl = this.shadowRoot.getElementById("wxTemp");
                const condEl = this.shadowRoot.getElementById("wxCond");
                const subEl = this.shadowRoot.getElementById("wxSub");
                if (tempEl) tempEl.textContent = `${tempF}°F`;
                if (condEl) condEl.textContent = desc;
                if (subEl) subEl.textContent = wParts.join(" · ") || stationId;
                return;
              }
            }
          }
        }
      }
    } catch { /* fall through to Open-Meteo */ }

    // 2. Fallback: Open-Meteo current observations
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m&temperature_unit=fahrenheit&wind_speed_unit=mph`;
      const res = await fetch(url);
      if (!res.ok) return;
      const d = await res.json();
      const cur = d.current;
      if (cur) {
        const tempEl = this.shadowRoot.getElementById("wxTemp");
        const condEl = this.shadowRoot.getElementById("wxCond");
        const subEl = this.shadowRoot.getElementById("wxSub");
        const gust = cur.wind_gusts_10m ? `G${Math.round(cur.wind_gusts_10m)}` : "";
        const rh = cur.relative_humidity_2m != null ? ` · ${Math.round(cur.relative_humidity_2m)}% RH` : "";
        if (tempEl) tempEl.textContent = `${Math.round(cur.temperature_2m)}°F`;
        if (condEl) condEl.textContent = "Current";
        if (subEl) subEl.textContent = `${compassLabel(cur.wind_direction_10m || 0)} ${Math.round(cur.wind_speed_10m)}${gust} mph${rh}`;
      }
    } catch { /* silent */ }
  }

  _ingestAircraft(rawList, source) {
    const { lat: hLat, lon: hLon } = this._getHomeCoords();
    const now = Date.now();
    const parsed = [];

    for (const a of rawList) {
      const lat = Number(a.lat);
      const lon = Number(a.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const distMi = haversineMiles(hLat, hLon, lat, lon);
      if (distMi > this._radiusMiles * 1.85) continue;
      const hex = String(a.hex || a.icao || a.id || `${lat}_${lon}`).toUpperCase();
      const callsign = String(a.flight || a.callsign || a.r || hex).trim() || hex;
      const alt = a.alt_baro === "ground" ? 0 : Number(a.alt_baro ?? a.alt ?? a.altitude ?? 0);
      const gs = Number(a.gs ?? a.speed ?? 0);
      const track = Number(a.track ?? a.heading ?? 0);
      const vrate = Number(a.baro_rate ?? a.geom_rate ?? a.vrate ?? 0);
      const type = a.t || a.type || "";

      const trail = this._trails.get(hex) || [];
      const last = trail[trail.length - 1];
      if (!last || Math.abs(last.lat - lat) > 0.001 || Math.abs(last.lon - lon) > 0.001) {
        trail.push({ lat, lon, ts: now });
        if (trail.length > 18) trail.shift();
        this._trails.set(hex, trail);
      }

      parsed.push({
        hex,
        callsign,
        lat,
        lon,
        alt: Number.isFinite(alt) ? Math.round(alt) : null,
        gs: Number.isFinite(gs) ? Math.round(gs) : null,
        track: Number.isFinite(track) ? track : 0,
        vrate: Number.isFinite(vrate) ? Math.round(vrate) : 0,
        type,
        cat: inferCategory(type, a.category, gs),
        reg: a.r || a.reg || "",
        squawk: a.squawk || "",
        distMi,
        bearing: bearingDeg(hLat, hLon, lat, lon),
        updatedAt: now,
      });
    }

    parsed.sort((a, b) => a.distMi - b.distMi);
    this._aircraft = parsed;
    this._feedSource = source;
    this._feedError = null;
    this._lastPollTs = now;

    if (this._selectedHex && !parsed.some((p) => p.hex === this._selectedHex)) {
      this._selectedHex = this._showSidebar ? (parsed[0]?.hex || null) : null;
      this._userPickedHex = false;
    } else if (!this._selectedHex && this._showSidebar) {
      this._selectedHex = parsed[0]?.hex || null;
    }

    this._updateStatusDot();
    this._renderSidebarList();
  }

  _ensureDemoPlanes() {
    if (this._demoPlanes) return;
    const { lat, lon } = this._getHomeCoords();
    const samples = [
      { hex: "A51D02", flight: "UAL428", t: "B738", r: "N37267", alt_baro: 14200, gs: 335, track: 62, baro_rate: 1400, squawk: "3214", dLat: -0.14, dLon: -0.22 },
      { hex: "A19F44", flight: "DAL1192", t: "A321", r: "N315DN", alt_baro: 28400, gs: 455, track: 245, baro_rate: 0, squawk: "4521", dLat: 0.24, dLon: 0.28 },
      { hex: "A88B11", flight: "SWA204", t: "B38M", r: "N8712L", alt_baro: 9800, gs: 278, track: 138, baro_rate: -900, squawk: "1420", dLat: 0.18, dLon: -0.20 },
      { hex: "A44C90", flight: "LIFE1", t: "EC35", r: "N911LF", alt_baro: 1850, gs: 128, track: 18, baro_rate: 0, squawk: "1200", dLat: -0.06, dLon: 0.08 },
      { hex: "A72E03", flight: "FDX812", t: "B763", r: "N142FE", alt_baro: 36000, gs: 492, track: 285, baro_rate: 0, squawk: "6104", dLat: -0.26, dLon: 0.30 },
      { hex: "A33C18", flight: "N428SP", t: "C172", r: "N428SP", alt_baro: 4200, gs: 112, track: 320, baro_rate: 250, squawk: "1200", dLat: -0.10, dLon: 0.19 },
      { hex: "A91F20", flight: "SKW5410", t: "E75L", r: "N192SY", alt_baro: 17600, gs: 365, track: 196, baro_rate: -1100, squawk: "2215", dLat: 0.31, dLon: -0.09 },
      { hex: "A62B71", flight: "AAL2215", t: "A320", r: "N678AW", alt_baro: 22400, gs: 410, track: 108, baro_rate: 800, squawk: "3512", dLat: 0.06, dLon: -0.34 },
      { hex: "A77D19", flight: "UPS2914", t: "B752", r: "N412UP", alt_baro: 31000, gs: 468, track: 350, baro_rate: 0, squawk: "5210", dLat: -0.32, dLon: -0.05 },
      { hex: "A24E55", flight: "N804PA", t: "SR22", r: "N804PA", alt_baro: 6500, gs: 158, track: 78, baro_rate: 0, squawk: "1200", dLat: 0.11, dLon: 0.14 },
    ];
    this._demoPlanes = samples.map((s) => ({ ...s, lat: lat + s.dLat, lon: lon + s.dLon }));
  }

  _stepSimulation(dt, ts) {
    if (this._showSweep) {
      // Smooth local TV Doppler sweep (~16.5 sec per full 360° revolution)
      this._sweepAngle = (this._sweepAngle + dt * 0.38) % (Math.PI * 2);
    }

    if (this._showWeather && this._radarPlaying) {
      const hold = this._radarFrameIdx === IEM_NEXRAD_LAYERS.length - 1 ? 2200 : 900;
      if (ts - this._lastRadarTick > hold) {
        this._lastRadarTick = ts;
        this._radarFrameIdx = (this._radarFrameIdx + 1) % IEM_NEXRAD_LAYERS.length;
        const lbl = IEM_NEXRAD_LAYERS[this._radarFrameIdx].label;
        const el = this.shadowRoot.getElementById("radarTime");
        if (el) el.textContent = `NEXRAD ${lbl}`;
        const bucket = Math.floor(Date.now() / 300000);
        if (bucket !== this._lastRadarCacheBust) {
          this._lastRadarCacheBust = bucket;
          this._radarCache.clear();
        }
      }
    }

    const { lat: hLat, lon: hLon } = this._getHomeCoords();
    if (this._demoMode && this._demoPlanes) {
      const simScale = Math.max(6, this._radiusMiles / 4);
      for (const p of this._demoPlanes) {
        const mph = p.gs * 1.15078;
        const distMi = (mph / 3600) * dt * simScale;
        const rad = p.track * DEG2RAD;
        p.lat += (distMi * Math.cos(rad)) / 69.0;
        p.lon += (distMi * Math.sin(rad)) / (69.0 * Math.cos(hLat * DEG2RAD));
        if (haversineMiles(hLat, hLon, p.lat, p.lon) > this._radiusMiles * 1.02) {
          p.lat = hLat - (p.lat - hLat) * 0.85;
          p.lon = hLon - (p.lon - hLon) * 0.85;
          this._trails.delete(p.hex);
        }
      }
      this._ingestAircraft(this._demoPlanes, "SIM DEMO");
    } else if (this._aircraft.length > 0) {
      for (const p of this._aircraft) {
        if (!p.gs || p.gs < 20) continue;
        const mph = p.gs * 1.15078;
        const distMi = (mph / 3600) * dt;
        const rad = p.track * DEG2RAD;
        p.lat += (distMi * Math.cos(rad)) / 69.0;
        p.lon += (distMi * Math.sin(rad)) / (69.0 * Math.cos(hLat * DEG2RAD));
        p.distMi = haversineMiles(hLat, hLon, p.lat, p.lon);
      }
    }
  }

  _updateStatusDot() {
    for (const id of ["liveDot", "hudDot"]) {
      const dot = this.shadowRoot.getElementById(id);
      if (!dot) continue;
      dot.classList.remove("demo", "err");
      if (this._demoMode) dot.classList.add("demo");
      else if (this._feedError && this._aircraft.length === 0) dot.classList.add("err");
    }
  }

  _renderSidebarList() {
    const listEl = this.shadowRoot.getElementById("flightList");
    const countEl = this.shadowRoot.getElementById("acCount");
    const unit = this._units;
    const conv = unit === "nm" ? MI_TO_NM : 1;
    const inRange = this._aircraft.filter((a) => a.distMi <= this._radiusMiles);
    if (countEl) countEl.textContent = `${inRange.length} ACFT`;

    const sel = this._aircraft.find((a) => a.hex === this._selectedHex) || (this._showSidebar ? inRange[0] : null) || null;
    this._renderDetailBox(sel);

    if (!listEl || !this._showSidebar) return;

    if (inRange.length === 0) {
      const msg = this._feedError || `No aircraft within ${Math.round(this._radiusMiles * conv)} ${unit}`;
      listEl.innerHTML = `<div class="empty">${msg}</div>`;
      return;
    }

    listEl.innerHTML = inRange
      .slice(0, 24)
      .map((a) => {
        const col = altitudeColor(a.alt, this._theme);
        const arrow = a.vrate > 250 ? "▲" : a.vrate < -250 ? "▼" : "•";
        const altStr = a.alt != null ? `${a.alt.toLocaleString()} ft` : "--";
        const distStr = `${(a.distMi * conv).toFixed(1)} ${unit} ${compassLabel(a.bearing)}`;
        const activeCls = a.hex === this._selectedHex ? "selected" : "";
        return `
          <div class="flight-row ${activeCls}" data-hex="${a.hex}">
            <div class="row-left">
              <span class="row-cs">${a.callsign}</span>
              <span class="row-sub">${a.type || a.hex}${a.reg ? ` · ${a.reg}` : ""}</span>
            </div>
            <div class="row-right">
              <div class="row-alt" style="color:${col}">${arrow} ${altStr}</div>
              <div class="row-dist">${distStr}</div>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll(".flight-row").forEach((el) => {
      el.addEventListener("click", () => {
        this._selectedHex = el.dataset.hex;
        this._userPickedHex = true;
        this._renderSidebarList();
      });
    });
  }

  _renderDetailBox(ac) {
    // Update tap-to-inspect bottom telemetry chip (shown only when user tapped an aircraft in sidebar-free mode)
    const chip = this.shadowRoot.getElementById("acChip");
    if (chip) {
      if (!this._showSidebar && this._userPickedHex && ac) {
        const unit = this._units;
        const dist = (ac.distMi * (unit === "nm" ? MI_TO_NM : 1)).toFixed(1);
        const altStr = ac.alt != null ? `${ac.alt.toLocaleString()} ft` : "--";
        const spdStr = ac.gs != null ? `${ac.gs} kt` : "--";
        const typeStr = ac.type ? `${ac.type} · ` : "";
        this.shadowRoot.getElementById("chipCs").textContent = ac.callsign;
        this.shadowRoot.getElementById("chipInfo").textContent =
          `${typeStr}${altStr} · ${spdStr} · ${dist} ${unit} ${compassLabel(ac.bearing)} · HDG ${Math.round(ac.track)}°`;
        chip.classList.add("visible");
      } else {
        chip.classList.remove("visible");
      }
    }

    const csEl = this.shadowRoot.getElementById("dCallsign");
    const typeEl = this.shadowRoot.getElementById("dType");
    const gridEl = this.shadowRoot.getElementById("dGrid");
    if (!csEl || !gridEl) return;

    if (!ac) {
      csEl.textContent = "CLEAR SKY";
      typeEl.textContent = this._feedSource;
      gridEl.innerHTML = `
        <div><span class="lbl">RADIUS</span><span class="val">${this._radiusMiles} mi</span></div>
        <div><span class="lbl">FEED</span><span class="val">${this._feedSource}</span></div>
      `;
      return;
    }

    const unit = this._units;
    const dist = (ac.distMi * (unit === "nm" ? MI_TO_NM : 1)).toFixed(1);
    const vr = ac.vrate ? `${ac.vrate > 0 ? "+" : ""}${ac.vrate} fpm` : "LVL";
    csEl.textContent = ac.callsign;
    typeEl.textContent = [ac.type, ac.reg].filter(Boolean).join(" · ") || ac.hex;
    gridEl.innerHTML = `
      <div><span class="lbl">ALT / V/S</span><span class="val">${ac.alt != null ? ac.alt.toLocaleString() + " ft" : "--"} (${vr})</span></div>
      <div><span class="lbl">SPEED</span><span class="val">${ac.gs != null ? ac.gs + " kts" : "--"}</span></div>
      <div><span class="lbl">DISTANCE</span><span class="val">${dist} ${unit} ${compassLabel(ac.bearing)}</span></div>
      <div><span class="lbl">HEADING</span><span class="val">${Math.round(ac.track)}° ${ac.squawk ? "SQ " + ac.squawk : ""}</span></div>
    `;
  }

  _latLonToPixel(lat, lon, cx, cy, pxPerMile) {
    const { lat: hLat, lon: hLon } = this._getHomeCoords();
    const dyMi = (lat - hLat) * 69.0;
    const dxMi = (lon - hLon) * 69.0 * Math.cos(hLat * DEG2RAD);
    return { x: cx + dxMi * pxPerMile, y: cy - dyMi * pxPerMile };
  }

  _handleCanvasClick(e) {
    const rect = this._canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cx = this._w / 2;
    const cy = this._h / 2;
    const outerR = Math.min(this._w, this._h) * (this._displayShape === "scope" ? 0.415 : 0.46);
    const pxPerMile = outerR / this._radiusMiles;

    let best = null;
    let bestD = 30;
    for (const ac of this._aircraft) {
      const pt = this._latLonToPixel(ac.lat, ac.lon, cx, cy, pxPerMile);
      const d = Math.hypot(pt.x - mx, pt.y - my);
      if (d < bestD) { bestD = d; best = ac; }
    }
    if (best) {
      this._selectedHex = best.hex;
      this._userPickedHex = true;
      this._renderSidebarList();
      return;
    }

    // Check if user tapped an airport marker
    if (this._showAirports && Array.isArray(this._airports)) {
      let bestApt = null;
      let bestAptD = 24;
      for (const apt of this._airports) {
        const pt = this._latLonToPixel(apt.lat, apt.lon, cx, cy, pxPerMile);
        const d = Math.hypot(pt.x - mx, pt.y - my);
        if (d < bestAptD) { bestAptD = d; bestApt = apt; }
      }
      if (bestApt) {
        const { lat: hLat, lon: hLon } = this._getHomeCoords();
        const distMi = haversineMiles(hLat, hLon, bestApt.lat, bestApt.lon);
        const brg = compassLabel(bearingDeg(hLat, hLon, bestApt.lat, bestApt.lon));
        const unit = this._units;
        const distVal = (distMi * (unit === "nm" ? MI_TO_NM : 1)).toFixed(1);
        const chip = this.shadowRoot.getElementById("acChip");
        if (chip) {
          this._selectedHex = null;
          this._userPickedHex = false;
          this.shadowRoot.getElementById("chipCs").textContent = bestApt.code;
          this.shadowRoot.getElementById("chipInfo").textContent =
            `${bestApt.name || "Airport"} · ${bestApt.tower || bestApt.major ? "Towered" : "Non-Towered"} · ${distVal} ${unit} ${brg}`;
          chip.classList.add("visible");
        }
        return;
      }
    }

    if (!this._showSidebar) {
      this._userPickedHex = false;
      this._selectedHex = null;
      this.shadowRoot.getElementById("acChip")?.classList.remove("visible");
      this._renderSidebarList();
    }
  }

  _getTileImage(cache, key, url, filterClutter = false) {
    let entry = cache.get(key);
    if (!entry) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      entry = { img, loaded: false, error: false };
      img.onload = () => {
        if (filterClutter) {
          try {
            const w = img.naturalWidth || 256;
            const h = img.naturalHeight || 256;
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const cx2 = c.getContext("2d", { willReadFrequently: true });
            cx2.drawImage(img, 0, 0);
            const id = cx2.getImageData(0, 0, w, h);
            const d = id.data;
            const mask = new Uint8Array(w * h);
            // TV-grade >=20 dBZ precipitation whitelist: keep only vivid green, yellow, orange, red & magenta echoes
            // (eliminates all <20 dBZ clear-air olive, tan, gray & steel-blue ground clutter around radar domes)
            for (let p = 0; p < w * h; p++) {
              const i = p * 4;
              if (d[i + 3] === 0) continue;
              const r = d[i], g = d[i + 1], b = d[i + 2];
              const isGreen = g >= 95 && (g - r) >= 40 && (g - b) >= 35;
              const isYellowOrange = r >= 185 && g >= 95 && b <= 85 && (r - b) >= 110;
              const isRed = r >= 145 && (r - g) >= 75 && (r - b) >= 75;
              const isMagenta = r >= 135 && b >= 135 && g <= 115 && (r - g) >= 45 && (b - g) >= 45;
              if (isGreen || isYellowOrange || isRed || isMagenta) {
                mask[p] = 1;
              } else {
                d[i + 3] = 0;
              }
            }
            // 3x3 despeckle pass: remove isolated 1-2px radar glitches while keeping real showers & storm cells
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const idx = y * w + x;
                if (!mask[idx]) continue;
                let nbrs = 0;
                for (let dy = -1; dy <= 1; dy++) {
                  const ny = y + dy;
                  if (ny < 0 || ny >= h) continue;
                  for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx;
                    if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
                    if (mask[ny * w + nx]) nbrs++;
                  }
                }
                if (nbrs < 2) d[idx * 4 + 3] = 0;
              }
            }
            cx2.putImageData(id, 0, 0);
            entry.img = c;
          } catch {
            // Fall back to unfiltered image if canvas read is restricted
          }
        }
        entry.loaded = true;
      };
      img.onerror = () => { entry.error = true; };
      img.src = url;
      cache.set(key, entry);
    }
    return entry;
  }

  _drawTileLayer(ctx, cx, cy, outerR, urlBuilder, cache, filter, alpha, filterClutter = false, maxZoom = 11, extraZoom = 0) {
    const { lat, lon } = this._getHomeCoords();
    const milesPerPixel = this._radiusMiles / outerR;
    const metersPerPixel = milesPerPixel * 1609.344;
    const idealZoom = Math.log2(
      (156543.03392 * Math.cos(lat * DEG2RAD)) / Math.max(1, metersPerPixel)
    );
    const physZoom = idealZoom + Math.log2(Math.max(1, this._dpr || 1));
    // Choose native physical-pixel zoom so Esri tiles are never upscaled/fuzzy on Retina or 7" displays
    const z = filterClutter
      ? Math.max(4, Math.min(10, Math.round(idealZoom)))
      : Math.max(4, Math.min(maxZoom, Math.ceil(physZoom + extraZoom)));
    const tileMetersPerPx = (156543.03392 * Math.cos(lat * DEG2RAD)) / 2 ** z;
    const tilePxOnCanvas = 256 * (tileMetersPerPx / metersPerPixel);
    const centerTile = latLonToTileFloat(lat, lon, z);
    const tilesNeeded = Math.ceil((Math.max(this._w, this._h) / tilePxOnCanvas) / 2) + 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (filter) ctx.filter = filter;

    const minTx = Math.floor(centerTile.x) - tilesNeeded;
    const maxTx = Math.floor(centerTile.x) + tilesNeeded;
    const minTy = Math.floor(centerTile.y) - tilesNeeded;
    const maxTy = Math.floor(centerTile.y) + tilesNeeded;
    const maxIdx = 2 ** z;

    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty >= maxIdx) continue;
        const wx = ((tx % maxIdx) + maxIdx) % maxIdx;
        const url = urlBuilder(z, wx, ty);
        const entry = this._getTileImage(cache, url, url, filterClutter);
        if (entry.loaded) {
          const dx = cx + (tx - centerTile.x) * tilePxOnCanvas;
          const dy = cy + (ty - centerTile.y) * tilePxOnCanvas;
          const x0 = Math.floor(dx);
          const y0 = Math.floor(dy);
          const x1 = Math.ceil(dx + tilePxOnCanvas);
          const y1 = Math.ceil(dy + tilePxOnCanvas);
          ctx.drawImage(entry.img, x0, y0, x1 - x0, y1 - y0);
        }
      }
    }
    ctx.restore();
  }

  _draw() {
    const ctx = this._ctx;
    if (!ctx || !this._w || !this._h) return;
    const t = this._getTheme();
    const isScope = this._displayShape === "scope";
    const cx = this._w / 2;
    const cy = this._h / 2;
    const outerR = Math.min(this._w, this._h) * (isScope ? 0.415 : 0.46);
    const maxR = isScope ? outerR : Math.hypot(cx, cy);
    const pxPerMile = outerR / this._radiusMiles;
    const now = performance.now();

    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, this._w, this._h);

    if (isScope) {
      // Outer ambient bezel halo (circular scope mode only)
      const halo = ctx.createRadialGradient(cx, cy, outerR * 0.85, cx, cy, outerR * 1.14);
      halo.addColorStop(0, `rgba(${t.sweepRgb}, 0.14)`);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, this._w, this._h);
    }

    // Map & radar viewport (full-bleed rectangular by default, circular only if display_shape: "scope")
    ctx.save();
    if (isScope) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.clip();
    }

    const scopeGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR);
    scopeGrad.addColorStop(0, t.scopeBg);
    scopeGrad.addColorStop(0.85, t.bg);
    scopeGrad.addColorStop(1, "#02050a");
    ctx.fillStyle = scopeGrad;
    ctx.fillRect(0, 0, this._w, this._h);

    if (this._mapStyle !== "off") {
      if (this._mapStyle === "streets") {
        this._drawTileLayer(
          ctx, cx, cy, outerR,
          (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`,
          this._tileCache, "brightness(0.76) contrast(1.08)", 0.94, false, 11, 0
        );
      } else {
        // Watermark-free Esri ArcGIS HiDPI dark basemap (extraZoom 0.35 keeps built-in county borders hairline-thin)
        this._drawTileLayer(
          ctx, cx, cy, outerR,
          (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
          this._tileCache, t.tileFilter, 0.96, false, 11, 0.35
        );
        // Crisp highways & route shields (capped at z=10 to keep side streets uncluttered)
        this._drawTileLayer(
          ctx, cx, cy, outerR,
          (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${y}/${x}`,
          this._tileCache, t.roadFilter, 0.74, false, 10, 0
        );
        // Only load borderless Esri dark-gray reference labels when custom vector places aren't configured
        if (!Array.isArray(this._config.places) || this._config.places.length === 0) {
          this._drawTileLayer(
            ctx, cx, cy, outerR,
            (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/${z}/${y}/${x}`,
            this._tileCache, null, 0.85, false, 10, 0
          );
        }
      }
    }

    if (this._showWeather) {
      const layer = IEM_NEXRAD_LAYERS[this._radarFrameIdx].id;
      const bust = this._lastRadarCacheBust;
      this._drawTileLayer(
        ctx, cx, cy, outerR,
        (z, x, y) => `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/${layer}/${z}/${x}/${y}.png?t=${bust}`,
        this._radarCache, null, 0.72, true
      );
    }

    // Subtle Darkened Broadcast TV Doppler Radar Sweep (deep emerald wedge + sleek beam)
    if (this._showSweep) {
      const beamCol = t.sweepBeam || t.accent;
      ctx.save();
      ctx.translate(cx, cy);
      if (typeof ctx.createConicGradient === "function") {
        const grad = ctx.createConicGradient(this._sweepAngle - 1.15, 0, 0);
        grad.addColorStop(0, `rgba(${t.sweepRgb}, 0)`);
        grad.addColorStop(0.08, `rgba(${t.sweepRgb}, 0.015)`);
        grad.addColorStop(0.16, `rgba(${t.sweepRgb}, 0.08)`);
        grad.addColorStop(0.181, `rgba(${t.sweepRgb}, 0.25)`);
        grad.addColorStop(0.185, `rgba(${t.sweepRgb}, 0)`);
        grad.addColorStop(1, `rgba(${t.sweepRgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, maxR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.rotate(this._sweepAngle);
      ctx.strokeStyle = beamCol;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = beamCol;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(maxR, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle edge vignette
    const edgeGrad = ctx.createRadialGradient(cx, cy, maxR * 0.72, cx, cy, maxR);
    edgeGrad.addColorStop(0, "rgba(0,0,0,0)");
    edgeGrad.addColorStop(1, isScope ? "rgba(0,0,0,0.42)" : "rgba(0,0,0,0.34)");
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, this._w, this._h);

    ctx.restore(); // unclip (if scope mode)

    // Radial spokes & proportional concentric range rings
    ctx.save();
    ctx.strokeStyle = t.crosshair;
    ctx.lineWidth = 1;
    const spokeR = isScope ? outerR : maxR;
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg - 90) * DEG2RAD;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * 10, cy + Math.sin(rad) * 10);
      ctx.lineTo(cx + Math.cos(rad) * spokeR, cy + Math.sin(rad) * spokeR);
      ctx.stroke();
    }

    const unit = this._units;
    const conv = unit === "nm" ? MI_TO_NM : 1;
    const rings =
      this._radiusMiles === 35 ? [5, 15, 25, 35] :
      this._radiusMiles === 15 ? [5, 10, 15] :
      this._radiusMiles === 60 ? [15, 30, 45, 60] :
      this._radiusMiles === 120 ? [30, 60, 90, 120] :
      [this._radiusMiles * 0.25, this._radiusMiles * 0.5, this._radiusMiles * 0.75, this._radiusMiles];

    ctx.font = "800 12.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    rings.forEach((mi, idx) => {
      const r = (mi / this._radiusMiles) * outerR;
      const isOuter = idx === rings.length - 1;
      const distVal = Math.round(mi * conv);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = isOuter ? t.ringOuter : t.ring;
      ctx.lineWidth = isOuter ? 1.8 : 1.05;
      ctx.setLineDash(isOuter ? [] : [4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Place distance labels along the upper-north spoke (shifted down slightly at outer ring if near top edge)
      const labelY = Math.max(28, cy - r);
      const lbl = `${distVal}${unit}`;
      const lw = Math.max(46, ctx.measureText(lbl).width + 10);
      ctx.fillStyle = "rgba(4,8,16,0.86)";
      ctx.fillRect(cx - lw / 2, labelY - 8.5, lw, 17);
      ctx.fillStyle = isOuter ? t.accent : t.text;
      ctx.fillText(lbl, cx, labelY);
    });

    // In full-bleed rectangular mode, add subtle extended range rings into the wide left/right margins
    if (!isScope) {
      const stepMi = this._radiusMiles === 15 ? 5 : this._radiusMiles === 35 ? 10 : this._radiusMiles === 60 ? 15 : 30;
      const maxEdgeMi = Math.hypot(cx, cy) / pxPerMile;
      for (let extMi = this._radiusMiles + stepMi; extMi < maxEdgeMi; extMi += stepMi) {
        const r = extMi * pxPerMile;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = t.crosshair;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        // Put extended distance pill on right horizontal axis if it fits cleanly
        if (cx + r < this._w - 34) {
          const distVal = Math.round(extMi * conv);
          const lbl = `${distVal}${unit}`;
          const lw = Math.max(44, ctx.measureText(lbl).width + 10);
          ctx.fillStyle = "rgba(4,8,16,0.80)";
          ctx.fillRect(cx + r - lw / 2, cy - 8.5, lw, 17);
          ctx.fillStyle = t.muted;
          ctx.fillText(lbl, cx + r, cy);
        }
      }

      // Subtle compass ticks right on the primary range ring + N/E/S/W edge frame badges
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg - 90) * DEG2RAD;
        const isMajor = deg % 30 === 0;
        const inner = outerR - (isMajor ? 5 : 3);
        ctx.strokeStyle = isMajor ? t.ringOuter : t.tick;
        ctx.lineWidth = isMajor ? 1.3 : 0.9;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
        ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
        ctx.stroke();
      }

      const cardinals = [
        { lbl: "N", x: cx, y: 12 },
        { lbl: "S", x: cx, y: this._h - 12 },
        { lbl: "W", x: 14, y: cy },
        { lbl: "E", x: this._w - 14, y: cy },
      ];
      ctx.font = "800 13px ui-monospace, monospace";
      for (const c of cardinals) {
        ctx.fillStyle = "rgba(4,8,16,0.86)";
        ctx.fillRect(c.x - 11, c.y - 9, 22, 18);
        ctx.strokeStyle = t.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(c.x - 11, c.y - 9, 22, 18);
        ctx.fillStyle = t.accent;
        ctx.fillText(c.lbl, c.x, c.y);
      }
    } else {
      // Graduated 5° / 15° / 30° outer azimuth bezel (circular scope mode)
      for (let deg = 0; deg < 360; deg += 5) {
        const rad = (deg - 90) * DEG2RAD;
        const isMajor = deg % 30 === 0;
        const isMid = deg % 15 === 0;
        const outer = outerR + (isMajor ? 7 : isMid ? 4.5 : 2.5);
        ctx.strokeStyle = isMajor ? t.ringOuter : t.tick;
        ctx.lineWidth = isMajor ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
        ctx.lineTo(cx + Math.cos(rad) * outer, cy + Math.sin(rad) * outer);
        ctx.stroke();

        if (isMajor) {
          const labelR = outerR + 16.5;
          const isCard = deg % 90 === 0;
          const lbl = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : deg === 270 ? "W" : String(deg).padStart(3, "0");
          ctx.font = isCard ? "800 13px ui-monospace, monospace" : "700 10.5px ui-monospace, monospace";
          ctx.fillStyle = isCard ? t.accent : t.muted;
          ctx.fillText(lbl, cx + Math.cos(rad) * labelR, cy + Math.sin(rad) * labelR);
        }
      }
    }

    // Expanding home ping + diamond crosshair
    const pingFrac = (now % 2800) / 2800;
    ctx.beginPath();
    ctx.arc(cx, cy, 4 + pingFrac * 22, 0, Math.PI * 2);
    ctx.strokeStyle = t.home;
    ctx.globalAlpha = (1 - pingFrac) * 0.55;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = t.home;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy); ctx.lineTo(cx - 4.5, cy);
    ctx.moveTo(cx + 4.5, cy); ctx.lineTo(cx + 11, cy);
    ctx.moveTo(cx, cy - 11); ctx.lineTo(cx, cy - 4.5);
    ctx.moveTo(cx, cy + 4.5); ctx.lineTo(cx, cy + 11);
    ctx.stroke();
    ctx.fillStyle = t.home;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5); ctx.lineTo(cx + 5, cy);
    ctx.lineTo(cx, cy + 5); ctx.lineTo(cx - 5, cy);
    ctx.closePath();
    ctx.fill();

    // Crisp HiDPI native vector city/town labels (drawn beneath airports & aircraft; zero raster blur)
    if (this._mapStyle !== "off" && Array.isArray(this._places)) {
      const placedBoxes = [
        { x0: 0, y0: 0, x1: 240, y1: 72 }, // top-left traffic HUD
        { x0: this._w - 245, y0: 0, x1: this._w, y1: 160 }, // top-right clock/weather HUD
        { x0: 0, y0: this._h - 46, x1: this._w, y1: this._h }, // bottom legends
        { x0: cx - 36, y0: cy - 20, x1: cx + 36, y1: cy + 20 }, // home crosshair
      ];
      if (this._showAirports && Array.isArray(this._airports)) {
        for (const apt of this._airports) {
          if (!Number.isFinite(Number(apt.lat)) || !Number.isFinite(Number(apt.lon))) continue;
          const aptPt = this._latLonToPixel(Number(apt.lat), Number(apt.lon), cx, cy, pxPerMile);
          if (aptPt.x < 10 || aptPt.x > this._w - 10 || aptPt.y < 10 || aptPt.y > this._h - 10) continue;
          const bw = apt.major ? 78 : 34;
          const bh = apt.major ? 50 : 34;
          placedBoxes.push({ x0: aptPt.x - bw, y0: aptPt.y - 16, x1: aptPt.x + bw, y1: aptPt.y + bh });
        }
      }
      const maxTier = this._radiusMiles > 60 ? 2 : 3;
      for (let tier = 1; tier <= maxTier; tier++) {
        for (const pl of this._places) {
          if ((Number(pl.tier) || 2) !== tier) continue;
          if (!Number.isFinite(Number(pl.lat)) || !Number.isFinite(Number(pl.lon))) continue;
          const pt = this._latLonToPixel(Number(pl.lat), Number(pl.lon), cx, cy, pxPerMile);
          if (isScope) {
            if (Math.hypot(pt.x - cx, pt.y - cy) > outerR - 20) continue;
          } else {
            if (pt.x < 32 || pt.x > this._w - 32 || pt.y < 28 || pt.y > this._h - 44) continue;
          }
          drawPlaceLabel(ctx, pt.x, pt.y, pl, this._theme, placedBoxes);
        }
      }
    }

    // FAA sectional-style airport markers (drawn beneath live aircraft)
    if (this._showAirports && Array.isArray(this._airports)) {
      for (const apt of this._airports) {
        if (!Number.isFinite(Number(apt.lat)) || !Number.isFinite(Number(apt.lon))) continue;
        const pt = this._latLonToPixel(Number(apt.lat), Number(apt.lon), cx, cy, pxPerMile);
        if (isScope) {
          if (Math.hypot(pt.x - cx, pt.y - cy) > outerR - 8) continue;
        } else {
          if (pt.x < 18 || pt.x > this._w - 18 || pt.y < 18 || pt.y > this._h - 22) continue;
        }
        drawAirportMarker(ctx, Math.round(pt.x), Math.round(pt.y), apt, this._theme);
      }
    }

    // Aircraft blips with sweep bloom, velocity vectors & corner-bracket reticle
    for (const ac of this._aircraft) {
      const pt = this._latLonToPixel(ac.lat, ac.lon, cx, cy, pxPerMile);
      if (isScope) {
        if (ac.distMi > this._radiusMiles * 1.03) continue;
      } else {
        if (pt.x < -16 || pt.x > this._w + 16 || pt.y < -16 || pt.y > this._h + 16) continue;
      }
      const col = altitudeColor(ac.alt, this._theme);
      const isSelected = ac.hex === this._selectedHex;

      const acAngle = Math.atan2(pt.y - cy, pt.x - cx);
      let delta = (this._sweepAngle - acAngle) % (Math.PI * 2);
      if (delta < 0) delta += Math.PI * 2;
      const bloom = this._showSweep && delta < 0.7 ? 1 - delta / 0.7 : 0;

      const trail = this._trails.get(ac.hex);
      if (trail && trail.length > 1) {
        ctx.beginPath();
        trail.forEach((tp, idx) => {
          const p = this._latLonToPixel(tp.lat, tp.lon, cx, cy, pxPerMile);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = col;
        ctx.globalAlpha = isSelected ? 0.82 : 0.40 + bloom * 0.25;
        ctx.lineWidth = isSelected ? 2.4 : 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Velocity leader vector
      if (ac.gs && ac.gs > 40) {
        const hdgRad = (ac.track || 0) * DEG2RAD;
        const vecLen = Math.min(28, Math.max(11, (ac.gs / 500) * 24));
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.68;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + Math.sin(hdgRad) * vecLen, pt.y - Math.cos(hdgRad) * vecLen);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (bloom > 0.15) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10 + (1 - bloom) * 14, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.globalAlpha = bloom * 0.65;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (isSelected) {
        const s = 18, b = 6;
        ctx.strokeStyle = t.accent;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(pt.x - s, pt.y - s + b); ctx.lineTo(pt.x - s, pt.y - s); ctx.lineTo(pt.x - s + b, pt.y - s);
        ctx.moveTo(pt.x + s - b, pt.y - s); ctx.lineTo(pt.x + s, pt.y - s); ctx.lineTo(pt.x + s, pt.y - s + b);
        ctx.moveTo(pt.x + s, pt.y + s - b); ctx.lineTo(pt.x + s, pt.y + s); ctx.lineTo(pt.x + s - b, pt.y + s);
        ctx.moveTo(pt.x - s + b, pt.y + s); ctx.lineTo(pt.x - s, pt.y + s); ctx.lineTo(pt.x - s, pt.y + s - b);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate((ac.track || 0) * DEG2RAD);
      ctx.scale(1.42, 1.42);
      ctx.shadowColor = col;
      ctx.shadowBlur = isSelected ? 12 : 5 + 7 * bloom;
      drawAircraftIcon(ctx, ac.cat, col);
      ctx.restore();

      if (this._showLabels || isSelected) {
        const trend = ac.vrate > 300 ? "↑" : ac.vrate < -300 ? "↓" : "";
        const line1 = `${ac.callsign}${trend ? " " + trend : ""}`;
        const altStr =
          ac.alt == null ? "--"
          : ac.alt >= 10000 ? `${(ac.alt / 1000).toFixed(1)}k`
          : `${ac.alt.toLocaleString()}ft`;
        const spdStr = ac.gs != null ? `${ac.gs}kt` : "";
        const line2 = spdStr ? `${altStr} · ${spdStr}` : altStr;

        const f1 = isSelected
          ? "800 14px ui-monospace, SFMono-Regular, Menlo, monospace"
          : "800 13px ui-monospace, SFMono-Regular, Menlo, monospace";
        const f2 = isSelected
          ? "700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace"
          : "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.font = f1;
        const w1 = ctx.measureText(line1).width;
        ctx.font = f2;
        const w2 = ctx.measureText(line2).width;
        const boxW = Math.ceil(Math.max(w1, w2)) + 12;
        const boxH = isSelected ? 34 : 31;
        const gap = 16;
        const flipLeft = pt.x + gap + boxW + 6 > this._w;
        const lx = Math.round(flipLeft ? Math.max(4, pt.x - gap - boxW) : Math.min(this._w - boxW - 4, pt.x + gap));
        const ly = Math.round(Math.max(6, Math.min(this._h - boxH - 6, pt.y - boxH / 2 - 4)));

        // Leader line from aircraft to ATC data block
        ctx.strokeStyle = isSelected ? t.accent : "rgba(148,163,184,0.58)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(flipLeft ? pt.x - 8 : pt.x + 8, pt.y - 3);
        ctx.lineTo(flipLeft ? lx + boxW : lx, ly + boxH / 2);
        ctx.stroke();

        // High-contrast dark data block
        ctx.fillStyle = "rgba(4, 8, 16, 0.90)";
        ctx.fillRect(lx, ly, boxW, boxH);
        ctx.strokeStyle = isSelected ? t.accent : "rgba(148,163,184,0.40)";
        ctx.lineWidth = isSelected ? 1.4 : 1;
        ctx.strokeRect(lx + 0.5, ly + 0.5, boxW - 1, boxH - 1);

        // Line 1: Bold callsign + climb/descent indicator
        ctx.font = f1;
        ctx.fillStyle = isSelected ? "#ffffff" : col;
        ctx.fillText(line1, lx + 6, ly + 3);

        // Line 2: Altitude + groundspeed
        ctx.font = f2;
        ctx.fillStyle = isSelected ? t.accent : "#e2e8f0";
        ctx.fillText(line2, lx + 6, ly + (isSelected ? 19 : 17));
      }
    }

    ctx.restore();

    const hud = this.shadowRoot.getElementById("hudTL");
    if (hud) {
      const inRange = this._aircraft.filter((a) => a.distMi <= this._radiusMiles).length;
      const totalVis = this._aircraft.length;
      hud.innerHTML = `<strong>${inRange}</strong> IN ${this._radiusMiles}${this._units.toUpperCase()} · ${totalVis} TRACKED<br><span style="color:var(--r-muted)">${this._feedSource}</span>`;
    }
    const nowDate = new Date();
    const clk = this.shadowRoot.getElementById("hudClock");
    if (clk) {
      clk.textContent = nowDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    const dtEl = this.shadowRoot.getElementById("hudDate");
    if (dtEl) {
      dtEl.textContent = nowDate.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    }
  }
}

if (!customElements.get("flight-weather-radar-card")) {
  customElements.define("flight-weather-radar-card", FlightWeatherRadarCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c && c.type === "flight-weather-radar-card")) {
  window.customCards.push({
    type: "flight-weather-radar-card",
    name: "Flight Tracker & Weather Radar Card",
    description: "Full-bleed 7-inch widescreen home airspace radar with Esri dark maps, phosphor sweep, live ADS-B traffic, and clutter-filtered NEXRAD weather.",
    preview: true,
  });
}

console.info(
  `%c FLIGHT-WEATHER-RADAR-CARD %c v${CARD_VERSION} `,
  "color:#040810;background:#38bdf8;font-weight:700;padding:2px 6px;border-radius:4px 0 0 4px;",
  "color:#e6eef8;background:#0a1220;font-weight:600;padding:2px 6px;border-radius:0 4px 4px 0;"
);
