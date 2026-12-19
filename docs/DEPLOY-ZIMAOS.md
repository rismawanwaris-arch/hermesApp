# Panduan Deploy Hermes Hub di ZimaOS

## 1. Pra-pemeriksaan di ZimaOS
Jalankan skrip inspeksi untuk memverifikasi lokasi data `hermes-agent`, network Docker, dan menghasilkan contoh token acak:
```bash
chmod +x scripts/inspect-hermes.sh
./scripts/inspect-hermes.sh
```
Pastikan Docker network `hermes-net` sudah dibuat dan container `hermes-agent` terhubung ke dalamnya:
```bash
docker network create hermes-net || true
docker network connect hermes-net hermes-agent || true
```

## 2. Konfigurasi `.env` & Deploy Docker Compose
Salin `.env.example` menjadi `.env` dan isi nilai token serta `TS_AUTHKEY`:
```bash
cp .env.example .env
```
Jalankan stack (atau import `docker-compose.yml` via **ZimaOS Custom App**):
```bash
docker compose up -d --build
```
Setelah berjalan, Hermes Hub dapat diakses secara privat melalui Tailscale HTTPS:
`https://hermes-hub.<tailnet-anda>.ts.net`

## 3. Registrasi MCP Server di Hermes Agent
Tambahkan konfigurasi berikut ke `~/.hermes/config.yaml` milik `hermes-agent`:
```yaml
mcp_servers:
  hermes_hub:
    url: "http://hermes-hub:3000/mcp"
    headers:
      Authorization: "Bearer <MCP_INTERNAL_TOKEN>"
    timeout: 30
```
Lalu muat ulang dan uji koneksi MCP:
```bash
# Di sesi Hermes atau CLI
/reload-mcp
hermes mcp test hermes_hub
```

## 4. Build & Install APK Android
Untuk membangun APK tanpa Android Studio:
```bash
chmod +x scripts/build-apk-docker.sh
./scripts/build-apk-docker.sh
```
File `dist-apk/hermes-hub-debug.apk` dapat langsung di-sideload ke perangkat Android Anda (pastikan Tailscale aktif di Android, lalu masukkan URL `https://hermes-hub.<tailnet>.ts.net` dan `APP_ACCESS_TOKEN` pada layar Onboarding).

## 5. Debugging
- Gunakan **Pengaturan → Tes Koneksi** di aplikasi untuk diagnostik 5 lapis (Hub, Token, Hermes API, Volume `:ro`, dan MCP).
- Untuk inspeksi WebView Android dari laptop: aktifkan USB Debugging dan buka `chrome://inspect` di Chrome.
