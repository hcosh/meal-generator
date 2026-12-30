#!/bin/sh
# Run on the Raspberry Pi: sh install.sh   (safe to run again after an update)
set -eu
cd "$(dirname "$0")"
[ "$(id -u)" -ne 0 ] || { echo "Run this as your normal user, without sudo."; exit 1; }
command -v systemctl >/dev/null || { echo "This needs a system with systemd, such as Raspberry Pi OS."; exit 1; }
command -v python3 >/dev/null || { echo "Python 3 is missing. Run: sudo apt install python3"; exit 1; }
python3 -c 'import sys, sqlite3; sys.exit(sys.version_info < (3, 7))' || { echo "Python 3.7 or newer is needed. Update Raspberry Pi OS first."; exit 1; }
[ -f public/index.html ] || { echo "public/index.html is missing. Run 'node web/build.js' on your computer and copy the pi folder again."; exit 1; }

UNIT=/etc/systemd/system/maltid-maker.service
# Keep the port from last time. Stop our own copy first, so that only another program can be found on it.
OLD=$(sed -n 's/^Environment=MM_PORT=//p' "$UNIT" 2>/dev/null || true)
[ ! -f "$UNIT" ] || sudo systemctl stop maltid-maker
PORT=$(python3 - "${MM_PORT:-${OLD:-8080}}" <<'PY'
import socket, sys
first = int(sys.argv[1])
for port in [first] + list(range(8090, 8100)):
    try:
        socket.create_connection(("127.0.0.1", port), timeout=2).close()
        continue
    except OSError:
        pass
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        s.bind(("127.0.0.1", port))
        s.listen(1)
    except OSError:
        continue
    finally:
        s.close()
    print(port)
    break
PY
)
[ -n "$PORT" ] || { echo "No free port was found. Choose one yourself, for example: MM_PORT=8200 sh install.sh"; exit 1; }
[ "$PORT" = "${MM_PORT:-${OLD:-8080}}" ] || echo "Port ${MM_PORT:-${OLD:-8080}} is used by another program, so Maltid Maker will use $PORT."

APP="$HOME/maltid-maker"
mkdir -p "$APP/public"
if [ "$(pwd -P)" != "$(cd "$APP" && pwd -P)" ]; then
  cp server.py install.sh "$APP/"
  cp public/* "$APP/public/"
fi
sudo tee "$UNIT" >/dev/null <<UNIT
[Unit]
Description=Maltid Maker
After=network-online.target
Wants=network-online.target

[Service]
User=$(id -un)
Environment="MM_DATA=$HOME/maltid-data"
Environment=MM_PORT=$PORT
ExecStart=$(command -v python3) "$APP/server.py"
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable maltid-maker
sudo systemctl restart maltid-maker
sleep 3
if python3 -c 'import urllib.request, sys; urllib.request.urlopen("http://127.0.0.1:" + sys.argv[1] + "/api/state", timeout=5)' "$PORT"; then
  echo "Maltid Maker is running and will start by itself when the Pi does."
  echo "Next: sudo tailscale serve --bg $PORT"
else
  echo "It didn't start. See why with: journalctl -u maltid-maker -n 30"; exit 1
fi
