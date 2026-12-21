#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"
command -v codex >/dev/null || npm install --prefix "$HOME/.local" -g @openai/codex
command -v t3 >/dev/null || npm install --prefix "$HOME/.local" -g t3@latest
codex login status || codex login --device-auth
exec t3 serve --host 127.0.0.1 --port 3773
