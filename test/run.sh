#!/usr/bin/env bash
# Loads the packaged plugin into SnappyMail 3.3.3 with a throwaway Dovecot; screenshots land in $WORK/shots.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export WORK=${WORK:-/tmp/snappymail-themes-engine-test}
DOCKER_UID=$(id -u) DOCKER_GID=$(id -g)
export DOCKER_UID DOCKER_GID
compose() { docker compose -f "$here/compose.yml" "$@"; }
cleanup() { compose down -v >/dev/null 2>&1 || true; rm -rf "$WORK/snappymail"; }
trap cleanup EXIT

mkdir -p "$WORK/snappymail" "$WORK/shots"
curl -sSfLo "$WORK/sm.tgz" https://github.com/the-djmaze/snappymail/releases/download/v3.3.3/snappymail-3.3.3.tar.gz
echo "fc94480050e3d8a4dea4911561444a09ca881f17a46e527fa75ff830217ab88d  $WORK/sm.tgz" | sha256sum -c --quiet
tar xzf "$WORK/sm.tgz" -C "$WORK/snappymail"
rm "$WORK/sm.tgz"

"$here/../scripts/package.sh" 0.0.0

compose up -d web dovecot
sleep 3
compose exec -T web curl -s -o /dev/null http://127.0.0.1:8000/
D="$WORK/snappymail/data/_data_/_default_"
cat > "$D/domains/default.json" <<'EOF'
{"IMAP":{"host":"dovecot","port":993,"type":1,"shortLogin":false,"sasl":["PLAIN","LOGIN"],"ssl":{"verify_peer":false,"verify_peer_name":false,"allow_self_signed":true}},
"SMTP":{"host":"dovecot","port":25,"type":0,"useAuth":false,"ssl":{"verify_peer":false}},
"Sieve":{"host":"dovecot","port":4190,"type":0,"enabled":false,"ssl":{"verify_peer":false}},"whiteList":""}
EOF
# a minimal theme that declares an option, plus names the plugin must ignore
mkdir -p "$WORK/snappymail/themes/probe"
cat > "$WORK/snappymail/themes/probe/styles.css" <<'EOF'
:root {
	color-scheme: light dark;
	--engine-options: "density Bad<name single";
	--engine-option-density: "comfortable compact x\"y";
	--engine-option-single: "only";
	--engine-marks: "folder selection sender";
	--engine-group-min: "3";
}
html[data-engine-density="compact"] body { outline: 3px solid red; }
EOF
sed -i '/^\[webmail\]/,/^\[/{s/^theme = .*/theme = "probe@custom"/}' "$D/configs/application.ini"
mkdir -p "$D/plugins"
tar xzf "$here/../dist/themes-engine-0.0.0.tgz" -C "$D/plugins"
sed -i '/^\[plugins\]/,/^\[/{s/^enable = .*/enable = On/;s/^enabled_list = .*/enabled_list = "themes-engine"/}' "$D/configs/application.ini"

compose exec -T dovecot doveadm mailbox create -u test@example.test -s Trash
# days old: one each today, yesterday and 3 days, then three 10 days old
for age in 0 1 3 10 10 10; do
	printf 'Date: %s\r\nFrom: Anna <anna@example.test>\r\nTo: test@example.test\r\nSubject: %s days old\r\n\r\nPlease look.\r\n' \
		"$(LC_ALL=C date -R -d "$age days ago")" "$age" |
		compose exec -T dovecot doveadm save -u test@example.test -m INBOX
done

timeout 120 docker compose -f "$here/compose.yml" run --rm -T browser
