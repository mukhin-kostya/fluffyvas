#!/bin/sh
set -eu
# Install beside cert-renew-hook.sh, both root-owned and not app-writable.
# The fixed wrapper does not replace the hostname/lineage validation in that hook.
"$(dirname "$0")/cert-renew-hook.sh"
. /etc/fluffyvas/tls/renewal.env
[ "$RENEWED_LINEAGE" = "$TLS_RENEW_LINEAGE" ] || exit 0
export TLS_RENEW_HOST
python3 - <<'PY'
import hashlib, os, socket, ssl, time
from pathlib import Path
context = ssl.create_default_context()
certificate = Path('/etc/fluffyvas/tls/current/cert.pem').read_text()
leaf = certificate.split('-----END CERTIFICATE-----', 1)[0] + '-----END CERTIFICATE-----\n'
expected = hashlib.sha256(ssl.PEM_cert_to_DER_cert(leaf)).digest()
hostname = os.environ['TLS_RENEW_HOST']
for attempt in range(20):
    try:
        with socket.create_connection(('127.0.0.1', 8443), timeout=2) as raw:
            with context.wrap_socket(raw, server_hostname=hostname) as connection:
                if hashlib.sha256(connection.getpeercert(binary_form=True)).digest() == expected:
                    break
    except (OSError, ssl.SSLError):
        pass
    time.sleep(0.1)
else:
    raise SystemExit('TLS_RELOAD_UNCONFIRMED')
PY
nginx -t
systemctl reload nginx
