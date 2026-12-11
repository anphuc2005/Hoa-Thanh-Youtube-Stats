const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Extract a normalized Base32 secret from a raw 2FA string (supports spaces,
 * dashes, lowercase, or full `otpauth://totp/...?secret=...` URIs).
 * Returns null if the input is not a valid Base32 TOTP secret (e.g. plain backup notes).
 */
export function extractBase32Secret(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;

  if (candidate.toLowerCase().startsWith("otpauth://")) {
    try {
      const parsed = new URL(candidate);
      const secretParam = parsed.searchParams.get("secret");
      if (!secretParam) return null;
      candidate = secretParam;
    } catch {
      return null;
    }
  }

  const cleaned = candidate.replace(/[\s-]+/g, "").replace(/=+$/g, "").toUpperCase();
  // Real Google Authenticator secrets are at least 16 Base32 chars (80 bits)
  if (cleaned.length < 16 || cleaned.length > 128) return null;
  for (let i = 0; i < cleaned.length; i++) {
    if (BASE32_ALPHABET.indexOf(cleaned[i]) === -1) {
      return null;
    }
  }
  return cleaned;
}

export function isValidBase32Secret(raw: string | null | undefined): boolean {
  return extractBase32Secret(raw) !== null;
}

function base32ToBytes(secret: string): Uint8Array<ArrayBuffer> {
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < secret.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(secret[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((value >>> bits) & 0xff);
    }
  }

  const buffer = new ArrayBuffer(output.length);
  const bytes = new Uint8Array(buffer);
  bytes.set(output);
  return bytes;
}

/**
 * Generate an RFC 6238 6-digit TOTP code (SHA-1, 30s period) using Web Crypto.
 */
export async function generateTotp(
  raw: string | null | undefined,
  nowMs = Date.now()
): Promise<{ code: string; secondsLeft: number } | null> {
  const secret = extractBase32Secret(raw);
  if (!secret || !globalThis.crypto?.subtle) return null;

  const period = 30;
  const epochSec = Math.floor(nowMs / 1000);
  const counter = Math.floor(epochSec / period);
  const secondsLeft = period - (epochSec % period);

  const counterBuffer = new ArrayBuffer(8);
  const counterView = new DataView(counterBuffer);
  const high = Math.floor(counter / 0x1_0000_0000);
  const low = counter >>> 0;
  counterView.setUint32(0, high, false);
  counterView.setUint32(4, low, false);

  const keyBytes = base32ToBytes(secret);
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );

  const hmacBuf = await globalThis.crypto.subtle.sign("HMAC", cryptoKey, counterBuffer);
  const hmac = new Uint8Array(hmacBuf);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const code = String(binary % 1_000_000).padStart(6, "0");
  return { code, secondsLeft };
}
