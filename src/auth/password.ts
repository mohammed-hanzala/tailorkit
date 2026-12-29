import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

const deriveKey = promisify<string, Buffer, number, ScryptOptions, Buffer>(scrypt);

const KEY_BYTES = 32;
const SALT_BYTES = 16;

/** One of OWASP's recommended settings. It uses 32 MB per attempt, so many logins at once can't exhaust memory. */
const COST = { N: 2 ** 15, r: 8, p: 3 };
const MAX_MEMORY = 128 * 1024 * 1024;

/** Length is what makes a password strong. The upper limit stops huge inputs from wasting time. */
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters. A few random words work well.")
  .max(200, "Use at most 200 characters.");

/** Accented letters can be typed in more than one way, so they are made the same first. */
const normalize = (password: string) => password.normalize("NFKC");

/** Returns text holding everything needed to check the password later, but not the password itself. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(normalize(password), salt, KEY_BYTES, { ...COST, maxmem: MAX_MEMORY });
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const [algorithm, N, r, p, salt, key] = hash.split("$");
  if (algorithm !== "scrypt" || !salt || !key) throw new Error("Unknown password hash format");
  const expected = Buffer.from(key, "base64url");
  const actual = await deriveKey(normalize(password), Buffer.from(salt, "base64url"), expected.length, {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    maxmem: MAX_MEMORY,
  });
  return timingSafeEqual(actual, expected);
}
