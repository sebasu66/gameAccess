// Passkeys (WebAuthn): the phone's fingerprint or Windows Hello instead of the password. The browser hands over the
// public key already in SPKI form (getPublicKey), so there is no CBOR to read; node:crypto checks ES256 and RS256 alike.
import { createHash, createPublicKey, verify } from 'node:crypto';

const sha256 = (data) => createHash('sha256').update(data).digest();
const bytes = (text) => Buffer.from(String(text || ''), 'base64url');

/** The challenge a browser answered, when the answer is for this site and of the expected kind; null otherwise. */
export function clientChallenge(clientDataJSON, type, origin) {
  try {
    const data = JSON.parse(bytes(clientDataJSON).toString('utf8'));
    return data.type === type && data.origin === origin ? String(data.challenge) : null;
  } catch {
    return null;
  }
}

/** True when `signature` is that of the registered key, for this site, with the person verified (finger, face or PIN). */
export function signatureOk({ publicKey, authenticatorData, clientDataJSON, signature }, host) {
  const data = bytes(authenticatorData);
  if (data.length < 37 || !data.subarray(0, 32).equals(sha256(host))) return false;
  const flags = data[32];
  if ((flags & 0x05) !== 0x05) return false; // user present and verified
  try {
    const key = createPublicKey({ key: bytes(publicKey), format: 'der', type: 'spki' });
    return verify('sha256', Buffer.concat([data, sha256(bytes(clientDataJSON))]), key, bytes(signature));
  } catch {
    return false;
  }
}
