// Minimal browser-side NBT binary parser & Anvil (.mca) region header inspector
// Supports big-endian Java Edition NBT (GZip/Deflate via native DecompressionStream)
// and little-endian Bedrock Edition NBT inspection.

export interface NbtParseResult {
  rootName: string;
  data: Record<string, unknown>;
}

const textDecoder = new TextDecoder('utf-8');

class NbtReader {
  private view: DataView;
  private bytes: Uint8Array;
  private pos = 0;
  private littleEndian: boolean;

  constructor(buf: ArrayBuffer | Uint8Array, littleEndian = false) {
    this.bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
    this.littleEndian = littleEndian;
  }

  private remaining() {
    return this.bytes.length - this.pos;
  }

  readByte(): number {
    if (this.remaining() < 1) throw new Error('NBT unexpected EOF');
    return this.view.getInt8(this.pos++);
  }

  readUByte(): number {
    if (this.remaining() < 1) throw new Error('NBT unexpected EOF');
    return this.view.getUint8(this.pos++);
  }

  readShort(): number {
    if (this.remaining() < 2) throw new Error('NBT unexpected EOF');
    const v = this.view.getInt16(this.pos, this.littleEndian);
    this.pos += 2;
    return v;
  }

  readInt(): number {
    if (this.remaining() < 4) throw new Error('NBT unexpected EOF');
    const v = this.view.getInt32(this.pos, this.littleEndian);
    this.pos += 4;
    return v;
  }

  readLong(): bigint {
    if (this.remaining() < 8) throw new Error('NBT unexpected EOF');
    const v = this.view.getBigInt64(this.pos, this.littleEndian);
    this.pos += 8;
    return v;
  }

  readFloat(): number {
    if (this.remaining() < 4) throw new Error('NBT unexpected EOF');
    const v = this.view.getFloat32(this.pos, this.littleEndian);
    this.pos += 4;
    return v;
  }

  readDouble(): number {
    if (this.remaining() < 8) throw new Error('NBT unexpected EOF');
    const v = this.view.getFloat64(this.pos, this.littleEndian);
    this.pos += 8;
    return v;
  }

  readString(): string {
    const len = this.view.getUint16(this.pos, this.littleEndian);
    this.pos += 2;
    if (len < 0 || this.remaining() < len) throw new Error('NBT invalid string length');
    const s = textDecoder.decode(this.bytes.subarray(this.pos, this.pos + len));
    this.pos += len;
    return s;
  }

  readTag(type: number, depth = 0): unknown {
    if (depth > 24) throw new Error('NBT max nesting depth exceeded');
    switch (type) {
      case 0: return null;
      case 1: return this.readByte();
      case 2: return this.readShort();
      case 3: return this.readInt();
      case 4: return this.readLong().toString();
      case 5: return this.readFloat();
      case 6: return this.readDouble();
      case 7: {
        const len = Math.max(0, Math.min(this.readInt(), this.remaining()));
        const arr = Array.from(this.bytes.subarray(this.pos, this.pos + len));
        this.pos += len;
        return arr;
      }
      case 8: return this.readString();
      case 9: {
        const elemType = this.readUByte();
        const count = this.readInt();
        if (count < 0 || count > 262144) throw new Error('NBT invalid list length');
        const out: unknown[] = [];
        for (let i = 0; i < count; i++) out.push(this.readTag(elemType, depth + 1));
        return out;
      }
      case 10: {
        const obj: Record<string, unknown> = {};
        let guard = 0;
        while (this.pos < this.bytes.length && guard++ < 16384) {
          const t = this.readUByte();
          if (t === 0) break;
          const k = this.readString();
          obj[k] = this.readTag(t, depth + 1);
        }
        return obj;
      }
      case 11: {
        const count = this.readInt();
        if (count < 0 || count * 4 > this.remaining()) throw new Error('NBT invalid int array');
        const out: number[] = [];
        for (let i = 0; i < count; i++) out.push(this.readInt());
        return out;
      }
      case 12: {
        const count = this.readInt();
        if (count < 0 || count * 8 > this.remaining()) throw new Error('NBT invalid long array');
        const out: string[] = [];
        for (let i = 0; i < count; i++) out.push(this.readLong().toString());
        return out;
      }
      default:
        throw new Error(`Unsupported NBT tag type ${type}`);
    }
  }
}

export async function decompressStream(bytes: Uint8Array, format: 'gzip' | 'deflate'): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    writer.write(copy).catch(() => {});
    writer.close().catch(() => {});
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function parseNbtAuto(raw: Uint8Array, bedrock = false): Promise<NbtParseResult | null> {
  try {
    let bytes = raw;
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const dec = await decompressStream(bytes, 'gzip');
      if (dec) bytes = dec;
    } else if (bedrock && bytes.length > 8) {
      // Bedrock level.dat has an 8-byte header (version uint32 LE + payload length uint32 LE)
      bytes = bytes.subarray(8);
    }
    const reader = new NbtReader(bytes, bedrock);
    const rootType = reader.readUByte();
    if (rootType !== 10) return null;
    const rootName = reader.readString();
    const data = reader.readTag(10, 0) as Record<string, unknown>;
    return { rootName, data };
  } catch {
    return null;
  }
}

export interface McaSummary {
  presentChunks: number;
  sampleBiomes: string[];
  hasSections: boolean;
}

export async function inspectAnvilMca(raw: Uint8Array): Promise<McaSummary> {
  if (raw.length < 8192) return { presentChunks: 0, sampleBiomes: [], hasSections: false };
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let presentChunks = 0;
  let hasSections = false;
  const biomes = new Set<string>();

  for (let i = 0; i < 1024; i++) {
    const entry = view.getUint32(i * 4, false);
    const sectorOffset = entry >>> 8;
    const sectorCount = entry & 0xff;
    if (sectorOffset === 0 || sectorCount === 0) continue;
    presentChunks++;

    if (presentChunks <= 3) {
      const byteOff = sectorOffset * 4096;
      if (byteOff + 5 < raw.length) {
        const len = view.getUint32(byteOff, false);
        const compression = raw[byteOff + 4];
        if (len > 1 && len < 1024 * 512 && byteOff + 4 + len <= raw.length) {
          const payload = raw.subarray(byteOff + 5, byteOff + 4 + len);
          const format = compression === 1 ? 'gzip' : compression === 2 ? 'deflate' : null;
          if (format) {
            const dec = await decompressStream(payload, format);
            if (dec) {
              const nbt = await parseNbtAuto(dec, false);
              if (nbt && nbt.data) {
                if (Array.isArray(nbt.data.sections) || Array.isArray((nbt.data.Level as Record<string, unknown> | undefined)?.Sections)) {
                  hasSections = true;
                }
                const str = JSON.stringify(nbt.data).slice(0, 6000);
                const matches = str.match(/minecraft:(plains|desert|forest|taiga|mountains|ocean|swamp|savanna|badlands|jungle|nether_wastes|the_end)/g);
                matches?.forEach((m) => biomes.add(m.replace('minecraft:', '')));
              }
            }
          }
        }
      }
    }
  }

  return {
    presentChunks,
    sampleBiomes: Array.from(biomes).slice(0, 6),
    hasSections,
  };
}
