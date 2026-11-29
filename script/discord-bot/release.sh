#!/bin/bash
set -euo pipefail
umask 022

base=/opt/wwm-discord-bot
state=/var/lib/wwm-discord-bot
config=/etc/wwm-discord-bot/bot.env
unit=wwm-discord-bot.service
account=wwm-discord
node_version=24.14.0
source_dir=$(cd -- "$(dirname -- "$0")" && pwd)

if [[ $EUID != 0 || $# != 2 || ! $2 =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage (as root): release.sh prepare|deploy|rollback <full commit SHA>" >&2
  exit 2
fi
action=$1
sha=$2
release=$base/releases/$sha
install -d -m 755 "$base/releases"
exec 9>"$base/release.lock"
flock -x 9

prepare() {
  if [[ -f $release/release.env ]]; then return; fi
  checkout=$(git -C "$source_dir" rev-parse --show-toplevel)
  test "$(git -C "$checkout" cat-file -t "$sha")" = commit
  if [[ $(uname -m) != x86_64 ]]; then
    echo "Use an x86_64 EC2 instance." >&2
    return 1
  fi
  if ! id "$account" >/dev/null 2>&1; then
    useradd --user-group --home-dir "$state" --shell /usr/sbin/nologin "$account"
  fi
  install -d -m 700 -o "$account" -g "$account" "$state"
  install -d -m 700 /etc/wwm-discord-bot
  staging=$(mktemp -d "$base/releases/.stage.XXXXXXXX")
  trap 'rm -rf -- "$staging"' EXIT
  chmod 755 "$staging"
  git -C "$checkout" archive "$sha:script/discord-bot" | tar -xf - -C "$staging"
  if [[ ! -f $config ]]; then install -m 600 "$staging/bot.env.example" "$config"; fi
  dist="node-v$node_version-linux-x64.tar.xz"
  mkdir "$staging/node"
  curl --proto '=https' --fail --silent --show-error "https://nodejs.org/dist/v$node_version/$dist" -o "$staging/$dist"
  curl --proto '=https' --fail --silent --show-error "https://nodejs.org/dist/v$node_version/SHASUMS256.txt" -o "$staging/SHASUMS256.txt"
  (cd "$staging" && awk -v name="$dist" '$2 == name' SHASUMS256.txt | sha256sum --check --strict)
  tar -xf "$staging/$dist" --strip-components=1 -C "$staging/node"
  rm "$staging/$dist" "$staging/SHASUMS256.txt"
  (cd "$staging" && export PATH="$staging/node/bin:$PATH" && npm ci --ignore-scripts --no-audit --no-fund && npm run check)

  printf 'WWM_RELEASE_SHA=%s\n' "$sha" > "$staging/release.env"
  mv -- "$staging" "$release"
}

activate() {
  local target=$1
  ln -sfn "$target" "$base/.next" || return
  mv -Tf "$base/.next" "$base/current" || return
  install -m 644 "$target/$unit" "/etc/systemd/system/$unit" || return
  systemctl daemon-reload
}

case "$action" in
  prepare) prepare; exit ;;
  deploy) prepare ;;
  rollback) test -f "$release/release.env" ;;
  *) echo "Unknown release action." >&2; exit 2 ;;
esac

previous=$(readlink "$base/current" || true)
if activate "$release" && systemctl restart "$unit"; then
  systemctl enable "$unit"
  printf 'Running bot release %s\n' "$sha"
  exit 0
fi

if [[ -n $previous && $previous != "$release" ]]; then
  activate "$previous"
  systemctl restart "$unit"
  echo "The new release failed to start. The previous release was restored." >&2
else
  systemctl stop "$unit"
  echo "The release failed to start. Check journalctl -u $unit." >&2
fi
exit 1
