#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
PYTHON="${ELPIJI_PYTHON:-python3}"
PORT=8000
if (echo >/dev/tcp/127.0.0.1/$PORT) >/dev/null 2>&1; then PORT=8010; fi
API_URL="http://127.0.0.1:$PORT"
LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"; LAN_IP="${LAN_IP:-127.0.0.1}"
printf 'VITE_API_URL=%s\n' "$API_URL" > "$FRONTEND/.env.local"
printf '%s\n' "ELPIJI-X starting..." "Frontend http://localhost:5173" "Backend $API_URL/docs" "Android emulator http://10.0.2.2:$PORT" "Android LAN http://$LAN_IP:$PORT"
(cd "$BACKEND" && "$PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT") & BACKEND_PID=$!
(cd "$FRONTEND" && npm run dev -- --host 0.0.0.0 --port 5173) & FRONTEND_PID=$!
cleanup(){ kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
wait -n "$BACKEND_PID" "$FRONTEND_PID"
