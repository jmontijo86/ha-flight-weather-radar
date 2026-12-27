# Flight Tracker & Weather Radar Card for Home Assistant

A self-contained, zero-API-key **Home Assistant Custom Lovelace Card** and **7" Raspberry Pi Kiosk Display** centered automatically on your Home Assistant home coordinates.

## Features
- **Auto-centered on Home Assistant (`hass.config.latitude` / `longitude`)** — zero hardcoded coordinates.
- **Tactical Radar Scope** with graduated 5°/15°/30° azimuth bezel, smooth conic phosphor sweep with blip bloom, expanding home ping & crosshair, velocity vectors, corner-bracket target lock, and category-distinct aircraft silhouettes (heavy / jet / prop / helicopter).
- **35-Mile Default Radius (70-Mile Diameter)** with proportional concentric rings (`5 / 15 / 25 / 35 mi`) and one-tap cycling (`15 / 35 / 60 / 120 mi`).
- **Crisp Cartographic Map Underlay (`MAP`)** cycling **Dark Street Map** → **Voyager Color Street Map** → **Off**.
- **Live Looping NOAA / IEM NEXRAD Weather Radar** (`WX` toggle) + **Official NOAA/NWS Nearest ASOS Station Weather** (with Home Assistant `weather_entity` priority and Open-Meteo fallback).
- **Multi-Source ADS-B Traffic**: Home Assistant `sensor.nearby_flights` (`adsb.lol`), local `dump1090`/`tar1090`, or direct keyless OpenSky Network fallback.
- **Raspberry Pi 3 Friendly**: ~25 FPS cached HTML5 Canvas loop tailored for `800×480` and `1024×600` 7" displays.

---

## Install via HACS (Recommended)

1. Open **HACS** in Home Assistant.
2. Click the **⋮ menu (top-right) → Custom repositories**.
3. Paste this repository URL, choose Category **Dashboard** *(or **Lovelace** on older HACS)*, and click **Add**.
4. Search for **Flight Tracker & Weather Radar Card** in HACS and click **Download**.
5. Reload your browser and add the card to any dashboard:

```yaml
type: custom:flight-weather-radar-card
title: Home Airspace & Weather
entity: sensor.nearby_flights
weather_entity: weather.forecast_home
radius_miles: 35
map_style: dark
theme: modern
show_weather_radar: true
```

## Optional: Zero-CORS Live ADS-B Sensor (`adsb.lol`)
Paste `ha-configuration-snippet.yaml` into `/config/configuration.yaml` and restart Home Assistant to populate `sensor.nearby_flights` automatically around your `zone.home` location every 15 seconds.

## Standalone 7" Raspberry Pi 3 Kiosk Display
Copy `flight-weather-kiosk.html` to `/config/www/flight-weather-kiosk.html` and run `pi3-kiosk-setup.sh` on your Raspberry Pi 3 to boot directly into fullscreen Chromium kiosk mode.
