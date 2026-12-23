#!/bin/zsh
set -eu
cd "${0:A:h}/../.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
label=local.haotian.boardgamemenu
url=http://localhost:3721
shelf_running() {
  curl -fsS --max-time 2 "$url/api/health" 2>/dev/null | grep -q boardgamemenu
}
if ! shelf_running; then
  if ! command -v node >/dev/null; then
    echo "请先安装 Node.js 22.13 或更高版本。"
    exit 1
  fi
  [[ -d node_modules ]] || npm ci
  [[ -f dist/index.html ]] || npm run build
  mkdir -p data
  if launchctl list "$label" >/dev/null 2>&1; then launchctl remove "$label"; fi
  launchctl submit -l "$label" -o "$PWD/data/server.log" -e "$PWD/data/error.log" -- "$(command -v node)" "$PWD/server.js"
  for attempt in {1..30}; do
    if shelf_running; then break; fi
    sleep 0.3
  done
  if ! shelf_running; then
    echo "启动失败，请检查 3721 端口和 data/error.log。"
    tail -n 10 data/error.log || true
    exit 1
  fi
fi
echo "半日闲已运行。关闭此窗口不会停止服务。"
echo "本机访问 $url"
if lan=$(ipconfig getifaddr en0 2>/dev/null); then echo "电视访问 http://$lan:3721/tv"; fi
if [[ "${1:-}" != --no-open ]]; then open "$url"; fi
