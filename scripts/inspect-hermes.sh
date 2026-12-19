#!/usr/bin/env bash
set -euo pipefail

echo "=== Hermes Hub ZimaOS Pre-Flight Inspection ==="
echo

echo "1. Docker containers matching 'hermes':"
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}" | grep -i hermes || echo "  (Tidak ada container hermes yang berjalan)"
echo

echo "2. Docker networks:"
docker network ls | grep -i hermes || echo "  (Belum ada network hermes-net; buat dengan: docker network create hermes-net)"
echo

echo "3. Checking Hermes API on localhost:8642:"
if curl -sf http://127.0.0.1:8642/health >/dev/null 2>&1; then
  echo "  OK: http://127.0.0.1:8642/health merespons"
else
  echo "  WARN: Port 8642 tidak merespons di localhost (normal jika hanya terekspos di Docker network internal)"
fi
echo

DATA_DIR="${1:-/DATA/AppData/hermes}"
echo "4. Checking Hermes data directory ($DATA_DIR):"
if [ -d "$DATA_DIR" ]; then
  echo "  Directory ditemukan: $DATA_DIR"
  find "$DATA_DIR" -maxdepth 3 \( -name "jobs.json" -o -name "state.db" \) 2>/dev/null || true
else
  echo "  WARN: $DATA_DIR tidak ditemukan. Jalankan: ./scripts/inspect-hermes.sh /path/ke/data/hermes"
fi
echo

echo "5. Contoh nilai .env untuk ZimaOS:"
echo "  HERMES_MODE=live"
echo "  HERMES_API_URL=http://hermes-agent:8642"
echo "  HERMES_HOST_DATA_DIR=$DATA_DIR"
echo "  APP_ACCESS_TOKEN=$(openssl rand -hex 24 2>/dev/null || echo 'ganti-token-client-acak')"
echo "  MCP_INTERNAL_TOKEN=$(openssl rand -hex 24 2>/dev/null || echo 'ganti-token-mcp-acak')"
