import { webcrypto } from 'node:crypto';

function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

const keyPair = await webcrypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign', 'verify']
);

const rawPublic = new Uint8Array(await webcrypto.subtle.exportKey('raw', keyPair.publicKey));
const jwkPrivate = await webcrypto.subtle.exportKey('jwk', keyPair.privateKey);

const publicKey = toBase64Url(rawPublic);
const privateKey = jwkPrivate.d;
const subject = 'mailto:notificacoes@lp-agenda.app';

console.log('\n=== Chaves VAPID geradas (LP Agenda Web Push) ===\n');
console.log('1) Para desenvolvimento local, salve no arquivo .dev.vars na raiz do projeto:\n');
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log(`VAPID_SUBJECT=${subject}`);
console.log('\n2) Para produção na Cloudflare Workers, execute:\n');
console.log(`npx wrangler secret put VAPID_PUBLIC_KEY`);
console.log(`npx wrangler secret put VAPID_PRIVATE_KEY`);
console.log(`npx wrangler secret put VAPID_SUBJECT`);
console.log('');
