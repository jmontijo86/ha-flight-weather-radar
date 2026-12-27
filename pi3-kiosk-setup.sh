#!/usr/bin/env bash
# =============================================================================
# Raspberry Pi 3 + 7" Display — Chromium Kiosk Setup Script
#
# Run this on your Raspberry Pi 3 (Raspberry Pi OS with Desktop).
# It installs unclutter (hides mouse cursor), disables screen blanking,
# and creates an autostart entry that boots straight into the 7" Radar Kiosk
# hosted by your Raspberry Pi 4 Home Assistant.
#
# Usage:
#   chmod +x pi3-kiosk-setup.sh
#   ./pi3-kiosk-setup.sh "http://homeassistant.local:8123/local/flight-weather-kiosk.html?lat=YOUR_LAT&lon=YOUR_LON&radius=35"
# =============================================================================

set -euo pipefail

RADAR_URL="${1:-http://homeassistant.local:8123/local/flight-weather-kiosk.html?radius=35}"

echo "==> Installing lightweight kiosk helpers (unclutter)..."
sudo apt-get update -y
sudo apt-get install -y unclutter

CHROMIUM_BIN="$(command -v chromium-browser || command -v chromium || true)"
if [[ -z "$CHROMIUM_BIN" ]]; then
  echo "Installing Chromium..."
  sudo apt-get install -y chromium-browser || sudo apt-get install -y chromium
  CHROMIUM_BIN="$(command -v chromium-browser || command -v chromium)"
fi

mkdir -p "$HOME/.config/autostart"

cat > "$HOME/.config/autostart/home-radar-kiosk.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Home Flight & Weather Radar Kiosk
Exec=bash -c 'sleep 6; xset s off; xset -dpms; xset s noblank; unclutter -idle 2 -root & exec ${CHROMIUM_BIN} --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --check-for-update-interval=31536000 --autoplay-policy=no-user-gesture-required "${RADAR_URL}"'
X-GNOME-Autostart-enabled=true
EOF

echo ""
echo "Done! Autostart entry created at: $HOME/.config/autostart/home-radar-kiosk.desktop"
echo "Target URL: $RADAR_URL"
echo ""
echo "Tips for Raspberry Pi 3:"
echo "  1. Enable auto-login to Desktop via: sudo raspi-config -> System Options -> Boot / Auto Login"
echo "  2. If running Wayland (Raspberry Pi OS Bookworm), switch to X11 in raspi-config -> Advanced -> Wayland"
echo "     OR add the Chromium line to ~/.config/wayfire.ini [autostart]."
echo "  3. Reboot to test: sudo reboot"
