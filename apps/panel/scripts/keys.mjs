// Prints a new pair of push keys (VAPID). Run once; changing them means turning alerts on again on the phone.
//   node scripts/keys.mjs
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
console.log('VAPID_PUBLIC =', Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url'));
console.log('VAPID_PRIVATE =', (await crypto.subtle.exportKey('jwk', privateKey)).d);
