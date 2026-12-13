export interface MetadataInfo {
  format: "jpeg" | "png" | "unknown";
  hasExif: boolean;
  camera?: string;
  datetime?: string;
  removedChunks: string[];
}

function u16be(bytes: Uint8Array, i: number) { return ((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0); }
function u32be(bytes: Uint8Array, i: number) {
  return (((bytes[i] ?? 0) << 24) | ((bytes[i + 1] ?? 0) << 16) | ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0)) >>> 0;
}

export function stripJpegMetadata(input: Uint8Array): Uint8Array {
  if (input[0] !== 0xff || input[1] !== 0xd8) throw new Error("not a JPEG");
  const out: number[] = [0xff, 0xd8];
  let i = 2;
  while (i + 1 < input.length) {
    if (input[i] !== 0xff) { out.push(input[i]!); i += 1; continue; }
    const marker = input[i + 1]!;
    if (marker === 0xda || marker === 0xd9) {
      out.push(...input.subarray(i));
      break;
    }
    const length = u16be(input, i + 2);
    const segment = input.subarray(i, i + 2 + length);
    const isApp1 = marker === 0xe1;
    const isApp13 = marker === 0xed;
    const isComment = marker === 0xfe;
    if (!isApp1 && !isApp13 && !isComment) out.push(...segment);
    i += 2 + length;
  }
  return new Uint8Array(out);
}

export function readJpegExifText(input: Uint8Array): { camera?: string; datetime?: string } {
  let result: { camera?: string; datetime?: string } = {};
  let i = 2;
  while (i + 3 < input.length) {
    if (input[i] !== 0xff) break;
    const marker = input[i + 1]!;
    if (marker === 0xda || marker === 0xd9) break;
    const length = u16be(input, i + 2);
    const segment = input.subarray(i + 4, i + 2 + length);
    if (marker === 0xe1 && segment.length > 6 && new TextDecoder().decode(segment.subarray(0, 4)) === "Exif") {
      const text = new TextDecoder().decode(segment);
      const model = text.match(/([A-Za-z0-9 _-]{3,40})/)?.[1];
      if (model) result = { ...result, camera: model.trim() };
      const date = text.match(/\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}/)?.[0];
      if (date) result = { ...result, datetime: date };
      break;
    }
    i += 2 + length;
  }
  return result;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const STRIP_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

export function stripPngMetadata(input: Uint8Array): Uint8Array {
  if (!PNG_SIGNATURE.every((b, idx) => input[idx] === b)) throw new Error("not a PNG");
  const out: number[] = [...input.subarray(0, 8)];
  let i = 8;
  while (i + 8 <= input.length) {
    const length = u32be(input, i);
    const type = new TextDecoder().decode(input.subarray(i + 4, i + 8));
    const total = 12 + length;
    if (!STRIP_CHUNKS.has(type)) out.push(...input.subarray(i, i + total));
    i += total;
    if (type === "IEND") break;
  }
  return new Uint8Array(out);
}

export function inspectMetadata(input: Uint8Array): MetadataInfo {
  if (input[0] === 0xff && input[1] === 0xd8) {
    const exif = readJpegExifText(input);
    return { format: "jpeg", hasExif: !!exif.camera || !!exif.datetime, camera: exif.camera, datetime: exif.datetime, removedChunks: [] };
  }
  if (PNG_SIGNATURE.every((b, idx) => input[idx] === b)) {
    const removed: string[] = [];
    let i = 8;
    while (i + 8 <= input.length) {
      const length = u32be(input, i);
      const type = new TextDecoder().decode(input.subarray(i + 4, i + 8));
      if (STRIP_CHUNKS.has(type)) removed.push(type);
      i += 12 + length;
      if (type === "IEND") break;
    }
    return { format: "png", hasExif: removed.includes("eXIf"), removedChunks: removed };
  }
  return { format: "unknown", hasExif: false, removedChunks: [] };
}

export function stripStaticMetadata(input: Uint8Array): Uint8Array {
  const info = inspectMetadata(input);
  if (info.format === "jpeg") return stripJpegMetadata(input);
  if (info.format === "png") return stripPngMetadata(input);
  throw new Error("unsupported image format");
}
