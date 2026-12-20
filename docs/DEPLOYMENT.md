# Deploying and running Livoriyo

## Start and stop
`./livoriyo up` / `./livoriyo down` (Linux, macOS), `livoriyo.cmd` / `livoriyo.ps1` (Windows), or `make up` / `make down`. First start generates `.env` with random secrets. The app is on http://localhost:8088.

## Accounts and administration
- The first account created is the administrator (Data & admin page). Administrators can disable accounts and grant admin; they see totals, never anyone's content.
- Set `LIFEOS_REGISTRATION_OPEN=false` in `.env` and run `./livoriyo up` again to close sign-ups once everyone has registered.
- Sign-in is limited to 8 wrong attempts per email per 15 minutes (in memory, per instance).

## Putting it on the internet
Step-by-step for a Hostinger VPS and the Android app: [`DEPLOY_HOSTINGER.md`](DEPLOY_HOSTINGER.md) (also as `Livoriyo_Deployment_Guide.docx`). In short: set `BIND_ADDR=127.0.0.1`, `DOMAIN=<your address>` and `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml` in `.env`, then `./livoriyo up` (Caddy gets the HTTPS certificate). Microphone and voice need HTTPS.

Livoriyo speaks plain HTTP on port 8088. Put it behind a reverse proxy that terminates HTTPS (Caddy, Traefik, nginx, a Cloudflare tunnel) and do not expose the database port. Keep `.env` private: `JWT_SECRET` signs sessions and, unless `LIFEOS_FILE_KEY` is set, also protects uploaded files and saved AI keys. Changing it makes stored AI keys and uploaded files unreadable.

## Backups
Back up two things together: the database (`docker compose exec db pg_dump -U lifeos lifeos > backup.sql`) and the `lifeos-files` volume (encrypted uploads), plus `.env`. The in-app export (Data & admin) is a portable JSON copy of one workspace, not a full restore.

## AI
Off until each user turns it on (AI settings). Free providers are tried first; a user's own paid keys are used only for "full power" or as an opt-in fallback. The backend container can reach a model on your own computer at `http://host.docker.internal:11434/v1` (Ollama).

## Offline
The app shell is cached so it opens without a connection; data is not available offline (see KI-023).
