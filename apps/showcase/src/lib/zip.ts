const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  for (let bit = 0; bit < 8; bit++) byte = (byte >>> 1) ^ (byte & 1 ? 0xedb88320 : 0)
  return byte >>> 0
})

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff]
  return (crc ^ 0xffffffff) >>> 0
}

export function buildZip(files: readonly { path: string; text: string | Uint8Array }[]): Blob {
  if (files.length > 0xffff) throw new RangeError('Too many ZIP entries')
  const encoder = new TextEncoder()
  let directoryOffset = 0
  let directorySize = 0
  const entries = files.map(({ path, text }) => {
    const name = encoder.encode(path)
    if (!name.length || name.length > 0xffff) throw new RangeError('Invalid ZIP entry name length')
    const data = typeof text === 'string' ? encoder.encode(text) : text
    const offset = directoryOffset
    directoryOffset += 30 + name.length + data.length
    directorySize += 46 + name.length
    return { name, data, offset }
  })
  const end = directoryOffset + directorySize
  if (end > 0xffffffff) throw new RangeError('ZIP exceeds the STORE archive size limit')
  const archive = new Uint8Array(end + 22)
  const view = new DataView(archive.buffer)
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true)
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true)
  const utf8 = 0x0800
  const dosDate = 0x0021
  let directory = directoryOffset
  for (const { name, data, offset } of entries) {
    const crc = crc32(data)
    u32(offset, 0x04034b50)
    u16(offset + 4, 20)
    u16(offset + 6, utf8)
    u16(offset + 12, dosDate)
    u32(offset + 14, crc)
    u32(offset + 18, data.length)
    u32(offset + 22, data.length)
    u16(offset + 26, name.length)
    archive.set(name, offset + 30)
    archive.set(data, offset + 30 + name.length)

    u32(directory, 0x02014b50)
    u16(directory + 4, 20)
    u16(directory + 6, 20)
    u16(directory + 8, utf8)
    u16(directory + 14, dosDate)
    u32(directory + 16, crc)
    u32(directory + 20, data.length)
    u32(directory + 24, data.length)
    u16(directory + 28, name.length)
    u32(directory + 42, offset)
    archive.set(name, directory + 46)
    directory += 46 + name.length
  }
  u32(end, 0x06054b50)
  u16(end + 8, entries.length)
  u16(end + 10, entries.length)
  u32(end + 12, directorySize)
  u32(end + 16, directoryOffset)
  return new Blob([archive], { type: 'application/zip' })
}
