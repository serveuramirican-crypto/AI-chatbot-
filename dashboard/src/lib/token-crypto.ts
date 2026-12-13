import crypto from "crypto"

export type KeyRing = Record<number, Buffer>

const ALGORITHM = "aes-256-gcm"
const IV_BYTES = 12

function parseKeyMaterial(raw: string): Buffer {
  const trimmed = raw.trim()
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex")
  }
  const b64 = Buffer.from(trimmed, "base64")
  if (b64.length === 32) {
    return b64
  }
  // Derive a 32-byte key if a passphrase was supplied
  return crypto.createHash("sha256").update(trimmed, "utf8").digest()
}

export function loadTokenKeyRingFromEnv(): {
  keys: KeyRing
  activeVersion: number
} {
  const keys: KeyRing = {}
  const jsonRaw = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEYS_JSON
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as Record<string, string>
      for (const [verStr, keyStr] of Object.entries(parsed)) {
        const ver = Number(verStr)
        if (Number.isInteger(ver) && ver > 0 && typeof keyStr === "string" && keyStr.trim()) {
          keys[ver] = parseKeyMaterial(keyStr)
        }
      }
    } catch {
      throw new Error("Invalid SHOPIFY_TOKEN_ENCRYPTION_KEYS_JSON format.")
    }
  }

  const singleKey = process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY
  if (singleKey && singleKey.trim()) {
    const singleVer = Number(process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY_VERSION || "1")
    if (!keys[singleVer]) {
      keys[singleVer] = parseKeyMaterial(singleKey)
    }
  }

  const versions = Object.keys(keys).map(Number).sort((a, b) => a - b)
  if (versions.length === 0) {
    throw new Error(
      "Missing SHOPIFY_TOKEN_ENCRYPTION_KEY (or SHOPIFY_TOKEN_ENCRYPTION_KEYS_JSON)."
    )
  }

  const explicitActive = Number(process.env.SHOPIFY_TOKEN_ENCRYPTION_KEY_VERSION || "0")
  const activeVersion =
    explicitActive > 0 && keys[explicitActive]
      ? explicitActive
      : versions[versions.length - 1]

  return { keys, activeVersion }
}

export function hasTokenEncryptionConfigured(): boolean {
  try {
    loadTokenKeyRingFromEnv()
    return true
  } catch {
    return false
  }
}

export function encryptToken(
  plaintext: string,
  override?: { keys: KeyRing; activeVersion: number }
): { encrypted: string; keyVersion: number } {
  if (!plaintext) {
    throw new Error("Cannot encrypt empty token.")
  }
  const { keys, activeVersion } = override || loadTokenKeyRingFromEnv()
  const key = keys[activeVersion]
  if (!key || key.length !== 32) {
    throw new Error(`Invalid encryption key for version ${activeVersion}.`)
  }

  const iv = crypto.randomBytes(IV_BYTES)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const encryptedBuf = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ])
  const authTag = cipher.getAuthTag()

  const payload = [
    `v${activeVersion}`,
    iv.toString("base64"),
    authTag.toString("base64"),
    encryptedBuf.toString("base64"),
  ].join(":")

  return { encrypted: payload, keyVersion: activeVersion }
}

export function decryptToken(
  payload: string,
  override?: { keys: KeyRing; activeVersion?: number }
): { plaintext: string; keyVersion: number } {
  const parts = payload.split(":")
  if (parts.length !== 4 || !parts[0].startsWith("v")) {
    throw new Error("Malformed encrypted token payload.")
  }

  const keyVersion = Number(parts[0].slice(1))
  if (!Number.isInteger(keyVersion) || keyVersion <= 0) {
    throw new Error("Invalid encrypted token key version.")
  }

  const { keys } = override || loadTokenKeyRingFromEnv()
  const key = keys[keyVersion]
  if (!key || key.length !== 32) {
    throw new Error(`Missing decryption key for version ${keyVersion}.`)
  }

  const iv = Buffer.from(parts[1], "base64")
  const authTag = Buffer.from(parts[2], "base64")
  const ciphertext = Buffer.from(parts[3], "base64")

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ])

  return { plaintext: decrypted.toString("utf8"), keyVersion }
}

export function rotateEncryptedToken(
  payload: string,
  override?: { keys: KeyRing; activeVersion: number }
): { encrypted: string; keyVersion: number; rotated: boolean } {
  const ring = override || loadTokenKeyRingFromEnv()
  const { plaintext, keyVersion } = decryptToken(payload, ring)
  if (keyVersion === ring.activeVersion) {
    return { encrypted: payload, keyVersion, rotated: false }
  }
  const next = encryptToken(plaintext, ring)
  return { ...next, rotated: true }
}
