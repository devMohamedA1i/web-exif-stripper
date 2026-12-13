# web-exif-stripper

Pure-TS JPEG/PNG metadata reader and privacy scrubber removing GPS, camera, comment, and timestamp chunks.
Written in TypeScript for browser-first web applications and edge runtimes, it runs locally and its test suite is fully testable offline.

## Problem

Uploaded photos leak camera model, timestamps, and comments. This scrubber parses JPEG segments and PNG chunks directly, removing metadata while preserving image data.

## Quickstart

1. Install:

```bash
npm install
```

2. Strip metadata:

```ts
import { inspectMetadata, stripStaticMetadata } from 'web-exif-stripper';

const clean = stripStaticMetadata(new Uint8Array(await file.arrayBuffer()));
console.log(inspectMetadata(clean));
```

3. Run checks:

```bash
npm run lint && npm test && npm run build
```

## Architecture

JPEG APP1/APP13/COM segments are dropped while other markers pass through. PNG `eXIf`, text, compressed-text, international-text, and time chunks are removed; critical chunks remain. Inspection reports EXIF presence before stripping.

## Usage

```ts
const info = inspectMetadata(bytes);
if (info.hasExif) console.warn('contains EXIF');
```

Exports are `stripJpegMetadata`, `stripPngMetadata`, `stripStaticMetadata`, `inspectMetadata`, and `readJpegExifText`.

## License

Apache-2.0. See [LICENSE](LICENSE).
