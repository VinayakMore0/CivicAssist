// Which Gemini models work with YOUR key, for text AND for image input?
//
// Usage (run from the server folder):
//   node scripts/checkModels.js                                    -> tries a default list
//   node scripts/checkModels.js gemini-2.5-flash-lite gemini-3.5-flash  -> tries only these
//
// It only reads your key from server/.env and sends tiny test requests. Nothing is changed.

const DEFAULT_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
];

// ---- builds a small solid-red PNG in memory, so no image file is needed ----
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};
const makeRedPng = (size = 64) => {
  const zlib = require("zlib");
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8 bits per channel
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + size * 3); // first byte 0 = "no filter"
  for (let x = 0; x < size; x += 1) row[1 + x * 3] = 255; // red channel only
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const attempt = async (genAI, name, parts) => {
  const started = Date.now();
  try {
    const model = genAI.getGenerativeModel({ model: name }, { timeout: 30000 });
    const result = await model.generateContent(parts);
    result.response.text(); // throws if the answer was blocked or empty
    return { ok: true, seconds: ((Date.now() - started) / 1000).toFixed(1) };
  } catch (err) {
    const message = String(err.message || err);
    const status = (message.match(/\[(\d{3})\b/) || [])[1] || "?";
    const reason = message.split("] ").pop().replace(/\s+/g, " ").slice(0, 80);
    return { ok: false, status, reason };
  }
};

const describe = (r) =>
  r.ok ? `OK (${r.seconds}s)` : `FAIL ${r.status}: ${r.reason}`;

const main = async () => {
  require("dotenv").config({
    path: require("path").join(__dirname, "..", ".env"),
  });
  const { GoogleGenerativeAI } = require("@google/generative-ai");

  if (
    !process.env.GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY === "your_gemini_api_key_here"
  ) {
    console.error("GEMINI_API_KEY is missing from server/.env");
    process.exit(1);
  }

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const models = process.argv.slice(2).length
    ? process.argv.slice(2)
    : DEFAULT_MODELS;
  const image = {
    inlineData: {
      mimeType: "image/png",
      data: makeRedPng().toString("base64"),
    },
  };

  console.log(`Testing ${models.length} model(s). This takes a minute...\n`);
  const working = [];

  for (const name of models) {
    const text = await attempt(
      genAI,
      name,
      "Reply with the single word: ready",
    );
    await sleep(1200); // stay gentle with the free-tier rate limit
    const vision = await attempt(genAI, name, [
      "What colour is this image? Answer in one word.",
      image,
    ]);
    await sleep(1200);

    console.log(name);
    console.log(`   text : ${describe(text)}`);
    console.log(`   image: ${describe(vision)}`);
    if (text.ok && vision.ok) working.push(name);
  }

  console.log("\n------------------------------------------------------------");
  if (working.length) {
    console.log(`Works for text AND images: ${working.join(", ")}`);
    console.log(
      `\nPick one and add this to server/.env (then restart the server):\n   GEMINI_MODEL=${working[0]}`,
    );
  } else {
    console.log("No model passed both tests just now.");
    console.log(
      "503 = Google is busy (wait a few minutes and run again). 429 = free quota used up for that model.",
    );
  }
};

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { makeRedPng };
