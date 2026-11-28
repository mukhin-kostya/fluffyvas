import { sha256 } from '@noble/hashes/sha2.js';
import { LIMITS } from './constants.js';
import { utf8Length } from './validation.js';
// HTTP content-script worlds do not expose SubtleCrypto. This compatibility hash
// serves only bounded local replay comparison; certificates and transport identity
// remain browser-native. No package or executable is fetched by the extension.
export async function runtimeFrameDigest(canonical: string, native: SubtleCrypto | null = globalThis.crypto?.subtle ?? null): Promise<string> {
  utf8Length(canonical, LIMITS.codeEnvelopeBytes);
  const bytes = new TextEncoder().encode(canonical);
  const hash = native ? new Uint8Array(await native.digest('SHA-256', bytes)) : sha256(bytes);
  return Array.from(hash, value => value.toString(16).padStart(2, '0')).join('');
}
