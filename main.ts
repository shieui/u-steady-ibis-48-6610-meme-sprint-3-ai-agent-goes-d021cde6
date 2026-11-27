// Meme Sprint 3: AI Agent Goes Rogue — copy-only entrypoint.
//
// Copies the pre-rendered meme image (meme.png, generated during the build
// session) byte-for-byte to /output/entry.png. No image is drawn or
// generated at run time. Pure Node.js standard library only: no network,
// no child processes, no external binaries. Deterministic: same bytes
// every run.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576;
const MAX_DIMENSION = 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "meme.png");
const outputPath = "/output/entry.png";

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

if (!existsSync(sourcePath)) {
  fail(`source image not found: ${sourcePath}`);
}

const stat = statSync(sourcePath);
if (stat.size > MAX_BYTES) {
  fail(`source image is ${stat.size} bytes, over the ${MAX_BYTES} byte limit`);
}
if (stat.size === 0) {
  fail("source image is empty");
}

const source = readFileSync(sourcePath);

// Validate the PNG byte-for-byte: 8-byte signature checked one byte at a
// time, then the IHDR chunk (13-byte length, "IHDR" type checked per byte,
// big-endian width/height). Returns the image dimensions.
function validatePng(buf: Buffer): { width: number; height: number } {
  if (buf.length < 33) {
    fail("source image is too short to hold a PNG IHDR chunk");
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (buf[i] !== PNG_SIGNATURE[i]) {
      fail(`source image is not a valid PNG (bad signature byte ${i})`);
    }
  }
  const ihdrLength = buf.readUInt32BE(8);
  const ihdrType = "IHDR";
  for (let i = 0; i < 4; i++) {
    if (buf[12 + i] !== ihdrType.charCodeAt(i)) {
      fail("source image has no valid PNG IHDR chunk");
    }
  }
  if (ihdrLength !== 13) {
    fail("source image has no valid PNG IHDR chunk");
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width === 0 || height === 0) {
    fail("source image has zero width or height");
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    fail(`source image is ${width}x${height}, over the ${MAX_DIMENSION}x${MAX_DIMENSION} limit`);
  }
  return { width, height };
}

const { width, height } = validatePng(source);

mkdirSync(dirname(outputPath), { recursive: true });
copyFileSync(sourcePath, outputPath);

// Read the output back and verify it byte-for-byte against the source.
const output = readFileSync(outputPath);
if (output.length !== source.length) {
  fail("output verification failed: /output/entry.png differs in length from meme.png");
}
for (let i = 0; i < source.length; i++) {
  if (output[i] !== source[i]) {
    fail(`output verification failed: /output/entry.png differs from meme.png at byte ${i}`);
  }
}

console.log(`wrote /output/entry.png (${width}x${height}, ${output.length} bytes)`);
