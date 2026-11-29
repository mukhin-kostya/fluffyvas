#!/bin/sh
set -eu
umask 077
# Install as a root-owned Certbot deploy hook. Destination is fixed and root-owned.
[ "$(id -u)" = 0 ] && [ -n "${RENEWED_LINEAGE:-}" ] || exit 1
destination=/etc/fluffyvas/tls
[ -d "$destination" ] && [ ! -L "$destination" ] && [ "$(stat -c '%u:%a' "$destination")" = 0:750 ] || exit 1
exec 8>"$destination/.renew.lock"
flock -n 8 || exit 1
# Validate a complete pair before publication. Atomic directory-pointer replacement
# ensures a reader sees one generation; the app reloads only a validated pair.
staging=$(mktemp -d "$destination/.renew-XXXXXXXX")
trap 'rm -rf "$staging"' EXIT HUP INT TERM
install -o root -g fluffyvas -m 0640 "$RENEWED_LINEAGE/fullchain.pem" "$staging/cert.pem"
install -o root -g fluffyvas -m 0640 "$RENEWED_LINEAGE/privkey.pem" "$staging/key.pem"
openssl x509 -in "$staging/cert.pem" -noout >/dev/null 2>&1
certpub=$(openssl x509 -in "$staging/cert.pem" -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256)
keypub=$(openssl pkey -in "$staging/key.pem" -pubout -outform DER | openssl dgst -sha256)
[ "$certpub" = "$keypub" ] || exit 1
chmod 0750 "$staging"
chown root:fluffyvas "$staging"
# Immutable generations remain outside state; remove the previous copy after reload.
previous=$(readlink "$destination/current" || true)
rm -f "$destination/.next"
ln -s "$(basename "$staging")" "$destination/.next"
mv -Tf "$destination/.next" "$destination/current"
trap - EXIT HUP INT TERM
systemctl kill --kill-whom=main --signal=HUP fluffyvas.service
case "$previous" in .renew-*) rm -rf "$destination/$previous";; esac
