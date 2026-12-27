// Web Push without a payload: only the VAPID signature (RFC 8292) is needed. The service worker then asks the panel
// what happened, so nothing has to be encrypted and no alert text goes through the push service.
const encode = (bytes) => Buffer.from(bytes).toString('base64url');

export async function sendPush(endpoint, publicKey, privateKey, subject = 'https://gameaccess.site') {
  const point = Buffer.from(publicKey, 'base64url'); // 0x04 || x || y
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: encode(point.subarray(1, 33)), y: encode(point.subarray(33, 65)), d: privateKey },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
  );
  const header = encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(`${header}.${claims}`));
  const reply = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `vapid t=${header}.${claims}.${encode(signature)}, k=${publicKey}`, TTL: '86400', Urgency: 'high' },
  });
  return reply.status;
}
