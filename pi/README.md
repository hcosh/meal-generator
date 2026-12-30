# Måltid Maker on a Raspberry Pi

Works on any Raspberry Pi running Raspberry Pi OS with Python 3.7 or newer. There is nothing else to install except Tailscale.

## Set up (about 20 minutes)

You need the Pi switched on, on your Wi-Fi, with SSH turned on. Replace `pi@raspberrypi.local` with your own user and Pi name.

1. **Build, on your Mac**, from the project folder:

   ```bash
   node web/build.js
   ```

2. **Copy it to the Pi:**

   ```bash
   scp -r pi pi@raspberrypi.local:maltid-setup
   ```

3. **Sign in to the Pi:**

   ```bash
   ssh pi@raspberrypi.local
   ```

4. **Install the app, on the Pi:**

   ```bash
   sh maltid-setup/install.sh
   ```

5. **Install Tailscale, on the Pi**, then open the link the second command prints and sign in:

   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   ```

   ```bash
   sudo tailscale up
   ```

6. **Give the app its private address.** The first time, this may print a link asking you to turn on HTTPS. It then shows an address ending in `.ts.net`. Use the port the installer printed, if it wasn't 8080:

   ```bash
   sudo tailscale serve --bg 8080
   ```

7. **On your iPhone:** install the Tailscale app, sign in to the same account and leave it connected. Open the `.ts.net` address in Safari, then tap Share and Add to Home Screen.
8. **Stop the Pi being signed out:** in the Tailscale admin console, open Machines, find the Pi and choose Disable key expiry. Otherwise it disconnects after about 180 days.

Turning on HTTPS puts the Pi's name and your tailnet name in a public certificate list. The app stays private, but give the Pi a name you don't mind being seen. Use `tailscale serve`, never `tailscale funnel`: Funnel would open the app to the internet.

## Move your data from the Claude page

1. On the Claude page: For you, My taste, Back up or move my data, Copy my data.
2. In the Pi app, open the same place, paste it and tap Load data.

Do this from the Home Screen icon. The two copies don't stay in step afterwards, so use only the Pi app from then on.

## Update the app

On your Mac, from the project folder, run these one at a time. Use the same user and Pi name as in the setup. Your saved data is kept separately in `~/maltid-data`.

```bash
node web/build.js
```

```bash
ssh pi@raspberrypi.local 'rm -rf maltid-setup'
```

```bash
scp -r pi pi@raspberrypi.local:maltid-setup
```

```bash
ssh -t pi@raspberrypi.local 'sh maltid-setup/install.sh'
```

## Backups

The Pi keeps a copy for each of the last 30 days it was on, in `~/maltid-data/backups`. These are on the same memory card, so also use Copy my data now and then and keep the result elsewhere.

To restore a day, on the Pi (change the date):

```bash
sudo systemctl stop maltid-maker && cp ~/maltid-data/backups/maltid-2026-12-28.db ~/maltid-data/maltid.db && sudo systemctl start maltid-maker
```

## If something is wrong

| Problem | Try |
| --- | --- |
| The installer says another program uses the port | It picks a free one and prints the matching `tailscale serve` command. Check `tailscale serve status` first if you share other apps that way |
| The app doesn't open | Check that Tailscale is connected on the iPhone and the Pi is on |
| "Couldn't sync just now" | Carry on. Changes are kept on the phone and sent when the Pi is back |
| It still doesn't work | On the Pi: `journalctl -u maltid-maker -n 30` and `tailscale serve status` |
| Port 8080 is taken | `MM_PORT=8090 sh maltid-setup/install.sh`, then use 8090 in step 6 |

## How it works

- `server.py` serves the app, saves to SQLite and reads recipe links. It only listens on the Pi itself; Tailscale is the only way in. Anyone on your tailnet can open the app and shares the same recipes and list.
- `shell.js` connects the app to that server. `web/build.js` adds it to the page.
- Link reading uses the recipe data sites publish for search engines. Sites that refuse automated readers need their text pasted instead.
- `public/index.html` is ignored by git because it contains recipes adapted from a cookbook. Copy the folder with `scp`, not from GitHub.

## Finding recipes online

Recipes, then Find online, searches the websites you trust. The Pi reads each site's own list of pages, so the first search of a site can take up to 20 seconds and later ones that day are quick. It follows each site's `robots.txt` and never works around a site that refuses.
