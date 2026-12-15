# Deployment

## Backend
`seals-server` binds a Unix socket at `/home/magmek/run/temple-seals.sock` by default. Flags:

| Flag | Effect |
|---|---|
| `--local`, `-l` | Run on TCP `0.0.0.0:5050` instead (the old behavior; use this for development). |
| `--port`, `-p` | TCP port for `--local` (default `$TEMPLE_PORT` or 5050). |
| `--socket-name`, `-s` | Socket file name in `/home/magmek/run` (directory via `$TEMPLE_SOCKET_DIR`) (default `temple-seals.sock`; also `$TEMPLE_SOCKET_NAME`). |

## Persistent state
Every state change is saved to a named slot under the user state dir (`~/.local/state/temple-seals/<name>/`) and restored on start.

| Flag | Effect |
|---|---|
| `--state-name`, `-n` | Slot name (default `default_state`, or `$TEMPLE_STATE_NAME`). |
| `--state-file`, `-f` | JSON/YAML state file used to **seed the slot only if it has no saved state** (or `$TEMPLE_STATE_FILE`). Safe to leave on across restarts. |
| `--force-from-file` | Re-import `--state-file` even if the slot has state (overwrites progress). |

To restore a game exported from the browser (`console.log(sync.state())`): save it as JSON, then start once with
`--state-name session1 --state-file /path/to/state.json`. If a model change makes a saved snapshot invalid, a copy is kept under
the `temple_state_invalid` key and the server starts fresh instead of crashing.

`TEMPLE_DEBUG=1` enables debug logging. The server creates the socket directory if needed, removes a stale socket from a
crash on startup, and runs as a single process (game state is in memory, so do not add workers).

## Server steps
1. **Frontend:** `cd temple-seals && npm ci && npx ng build`, then copy `dist/temple-seals/browser/*` to `/var/www/temple-seals`.
2. **Backend:** install with `poetry install` in `seals-backend` on the server; find the venv with `poetry env info -p`.
3. **Supervisor:** edit and copy `supervisor/temple-seals.conf`, create `/var/log/temple-seals`, then `supervisorctl reread && supervisorctl update`.
4. **nginx:** copy `nginx/a_temple-seals.conf` into the magmek repo's `deployment/nginx/servers/`, run `certbot --nginx`, then `nginx -t && systemctl reload nginx`.
5. **Check:** `curl --unix-socket /home/magmek/run/temple-seals.sock http://x/health`, then `curl https://<host>/health`.

Socket permissions: uvicorn creates the socket mode `0666`, so nginx only needs to be able to traverse `/home/magmek` and `/home/magmek/run`.
If nginx logs `connect() ... failed (13: Permission denied)`, run `chmod o+x /home/magmek`.
