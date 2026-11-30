#!/bin/sh
set -eu
umask 077
# Install as a root-owned Certbot deploy hook. Destination is fixed and root-owned.
[ "$(id -u)" = 0 ] && [ -n "${RENEWED_LINEAGE:-}" ] || exit 1
destination=/etc/fluffyvas/tls
[ -d "$destination" ] && [ ! -L "$destination" ] && [ "$(stat -c '%u:%a' "$destination")" = 0:750 ] || exit 1
configuration="$destination/renewal.env"
[ -f "$configuration" ] && [ ! -L "$configuration" ] && [ "$(stat -c '%u:%a' "$configuration")" = 0:600 ] || exit 1
# Root-owned configuration fixes one lineage and hostname; unrelated Certbot deploys
# must never replace this service's certificate.
. "$configuration"
[ -n "${TLS_RENEW_LINEAGE:-}" ] && [ -n "${TLS_RENEW_HOST:-}" ] || exit 1
[ "$RENEWED_LINEAGE" = "$TLS_RENEW_LINEAGE" ] || exit 0
case "$TLS_RENEW_HOST" in ''|*[!a-zA-Z0-9.-]*) exit 1;; esac
exec 8>"$destination/.renew.lock"
flock -n 8 || exit 1
# Validate a complete pair before publication. Atomic directory-pointer replacement
# ensures a reader sees one generation; the app reloads only a validated pair.
staging=$(mktemp -d "$destination/.renew-XXXXXXXX")
trap 'rm -rf "$staging"' EXIT HUP INT TERM
install -o root -g fluffyvas -m 0640 "$RENEWED_LINEAGE/fullchain.pem" "$staging/cert.pem"
install -o root -g fluffyvas -m 0640 "$RENEWED_LINEAGE/privkey.pem" "$staging/key.pem"
openssl x509 -in "$staging/cert.pem" -noout >/dev/null 2>&1
# OpenSSL 3.0 x509 -checkhost prints a mismatch but can still exit successfully.
# verify has a failing verification result. Trust this local candidate only for
# this pre-publication identity/purpose check; browser PKI trust is unchanged.
openssl verify -purpose sslserver -verify_hostname "$TLS_RENEW_HOST" -partial_chain -trusted "$staging/cert.pem" "$staging/cert.pem" >/dev/null 2>&1
not_before=$(openssl x509 -in "$staging/cert.pem" -noout -startdate)
not_after=$(openssl x509 -in "$staging/cert.pem" -noout -enddate)
now=$(date +%s)
[ "$(date -d "${not_before#notBefore=}" +%s)" -le "$now" ] && [ "$now" -lt "$(date -d "${not_after#notAfter=}" +%s)" ] || exit 1
certpub=$(openssl x509 -in "$staging/cert.pem" -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256)
keypub=$(openssl pkey -in "$staging/key.pem" -pubout -outform DER | openssl dgst -sha256)
[ "$certpub" = "$keypub" ] || exit 1
chmod 0750 "$staging"
chown root:fluffyvas "$staging"
# Retain one previous validated generation for operator rollback. A successful signal
# only acknowledges delivery, not application reload; never delete it on that basis.
previous=$(readlink "$destination/current" || true)
older=$(readlink "$destination/previous" || true)
rm -f "$destination/.next"
ln -s "$(basename "$staging")" "$destination/.next"
mv -Tf "$destination/.next" "$destination/current"
trap - EXIT HUP INT TERM
systemctl kill --kill-whom=main --signal=HUP fluffyvas.service
case "$previous" in .renew-*)
    rm -f "$destination/.previous-next"
    ln -s "$previous" "$destination/.previous-next"
    mv -Tf "$destination/.previous-next" "$destination/previous"
;; esac
if [ "$older" != "$previous" ]; then
    case "$older" in .renew-*) rm -rf "$destination/$older";; esac
fi
