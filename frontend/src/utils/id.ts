const UUID_BYTES = 16
const VERSION_INDEX = 6
const VARIANT_INDEX = 8
const VERSION_MASK = 0x0f
const VERSION_4 = 0x40
const VARIANT_MASK = 0x3f
const VARIANT_RFC4122 = 0x80
const HEX = 16
const GROUPS = [8, 4, 4, 4, 12]

/** RFC 4122 v4 UUID. Falls back to getRandomValues where randomUUID is unavailable (non-secure origins). */
export function newActionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(UUID_BYTES))
  bytes[VERSION_INDEX] = (bytes[VERSION_INDEX] & VERSION_MASK) | VERSION_4
  bytes[VARIANT_INDEX] = (bytes[VARIANT_INDEX] & VARIANT_MASK) | VARIANT_RFC4122
  const hex = Array.from(bytes, (b) => b.toString(HEX).padStart(2, '0')).join('')
  let offset = 0
  return GROUPS.map((length) => {
    const part = hex.slice(offset, offset + length)
    offset += length
    return part
  }).join('-')
}
