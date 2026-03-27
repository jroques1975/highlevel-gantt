# Deployment

## Server

| | |
|---|---|
| **IP** | `45.55.82.142` |
| **User** | `root` |
| **SSH key** | `~/.ssh/id_ed25519` (no passphrase) |
| **Web root** | `/var/www/gantt/` |
| **URL** | http://45.55.82.142 |

## Stack

Nginx serves the static Vite build directly from `/var/www/gantt/`. No Docker, no PM2, no Node process at runtime.

Nginx config: `/etc/nginx/sites-enabled/` — SPA fallback (`try_files ... /index.html`), 1-year cache on `/assets/`.

## Deploy steps

```bash
# 1. Build
npm run build

# 2. Push to server (old files are cleaned up automatically)
rsync -avz --delete -e "ssh -i ~/.ssh/id_ed25519" dist/ root@45.55.82.142:/var/www/gantt/
```

That's it. Nginx picks up the new files immediately — no restart needed.

## Credentials

SSH key: `~/.ssh/id_ed25519`

All other project secrets live in `/Users/javierroques/AppDevelopment/.secrets/`.
