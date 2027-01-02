// A token of the bots API, whose gateway only takes those of its own Cognito user pool. The dashboard signs in there as
// one account of its own, with SRP (the only way the pool's client accepts): the password never leaves the server.
import { createHash, createHmac, getDiffieHellman, randomBytes } from 'node:crypto';

const PRIME = getDiffieHellman('modp15').getPrime('hex');
const N = BigInt(`0x${PRIME}`);
const big = (hex) => BigInt(`0x${hex}`);
// as Cognito reads a number: whole bytes, with a zero first when it would look negative
const pad = (n) => {
  const hex = typeof n === 'bigint' ? n.toString(16) : n;
  const even = hex.length % 2 ? `0${hex}` : hex;
  return /^[89a-f]/i.test(even) ? `00${even}` : even;
};
const sha = (data) => createHash('sha256').update(data).digest('hex');
const hash = (hex) => sha(Buffer.from(hex, 'hex'));
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const pow = (base, exp) => {
  let out = 1n;
  for (let b = base % N, e = exp; e; e >>= 1n, b = (b * b) % N) if (e & 1n) out = (out * b) % N;
  return out;
};
const K = big(hash(`${pad(PRIME)}02`));

/** "Sat Jan 2 06:10:00 UTC 2027" */
const stamp = (d = new Date()) => {
  const [week, day, month, year, time] = d.toUTCString().replace(',', '').split(' ');
  return `${week} ${month} ${Number(day)} ${time} UTC ${year}`;
};

const ask = async (region, action, body) => {
  const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`cognito: ${data.__type}`);
  return data;
};

/** { token, until } for the account. */
export const signIn = async ({ pool, client, user, password }) => {
  const [region, name] = pool.split('_');
  const a = big(randomBytes(128).toString('hex'));
  const A = pow(2n, a);
  const { ChallengeParameters: c } = await ask(region, 'InitiateAuth', { AuthFlow: 'USER_SRP_AUTH', ClientId: client, AuthParameters: { USERNAME: user, SRP_A: A.toString(16) } });
  const B = big(c.SRP_B);
  const u = big(hash(pad(A) + pad(B)));
  const x = big(hash(pad(c.SALT) + sha(`${name}${c.USER_ID_FOR_SRP}:${password}`)));
  const S = pow((((B - K * pow(2n, x)) % N) + N) % N, a + u * x);
  const key = hmac(hmac(Buffer.from(pad(u), 'hex'), Buffer.from(pad(S), 'hex')), 'Caldera Derived Key\x01').subarray(0, 16);
  const time = stamp();
  const { AuthenticationResult: r } = await ask(region, 'RespondToAuthChallenge', {
    ClientId: client,
    ChallengeName: 'PASSWORD_VERIFIER',
    ChallengeResponses: {
      USERNAME: c.USER_ID_FOR_SRP,
      PASSWORD_CLAIM_SECRET_BLOCK: c.SECRET_BLOCK,
      TIMESTAMP: time,
      PASSWORD_CLAIM_SIGNATURE: hmac(key, Buffer.concat([Buffer.from(name + c.USER_ID_FOR_SRP), Buffer.from(c.SECRET_BLOCK, 'base64'), Buffer.from(time)])).toString('base64'),
    },
  });
  return { token: r.IdToken, until: Date.now() + r.ExpiresIn * 1000 };
};
