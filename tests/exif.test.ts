import { describe, expect, it } from "vitest";
import { inspectMetadata, stripJpegMetadata, stripPngMetadata, stripStaticMetadata } from "../src/exif";

function jpegWithExif(): Uint8Array {
  const exifPayload = new TextEncoder().encode("Exif\0\0CameraModelX2024 2024:01:02 03:04:05");
  const app1Len = exifPayload.length + 2;
  const bytes = [
    0xff, 0xd8,
    0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, ...exifPayload,
    0xff, 0xdb, 0x00, 0x04, 0xaa, 0xbb,
    0xff, 0xd9,
  ];
  return new Uint8Array(bytes);
}

function pngWithText(): Uint8Array {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const chunk = (type: string, data: number[]) => {
    const len = data.length;
    return [len >> 24, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...new TextEncoder().encode(type), ...data, 0, 0, 0, 0];
  };
  return new Uint8Array([
    ...signature,
    ...chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
    ...chunk("tEXt", [...new TextEncoder().encode("Comment"), 0, ...new TextEncoder().encode("secret")]),
    ...chunk("IDAT", [1, 2, 3]),
    ...chunk("IEND", []),
  ]);
}

describe("exif stripper", () => {
  it("reads and strips JPEG EXIF segments", () => {
    const jpeg = jpegWithExif();
    expect(inspectMetadata(jpeg).hasExif).toBe(true);
    const stripped = stripJpegMetadata(jpeg);
    expect(new TextDecoder().decode(stripped)).not.toContain("CameraModelX2024");
    expect(stripped[0]).toBe(0xff);
    expect(stripped[stripped.length - 1]).toBe(0xd9);
  });

  it("strips PNG text chunks but keeps IDAT", () => {
    const png = pngWithText();
    const stripped = stripPngMetadata(png);
    expect(new TextDecoder().decode(stripped)).not.toContain("secret");
    expect(inspectMetadata(png).removedChunks).toContain("tEXt");
  });

  it("dispatches by format and rejects unknown", () => {
    expect(stripStaticMetadata(jpegWithExif())[1]).toBe(0xd8);
    expect(() => stripStaticMetadata(new Uint8Array([1, 2, 3]))).toThrow();
  });
});
