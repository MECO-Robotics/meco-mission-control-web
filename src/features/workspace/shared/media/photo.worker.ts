import core from "tesseract.js-core/tesseract-core-lstm.wasm.js";
import languageUrl from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";

// The dedicated worker is terminated after one scan, including all image and WASM memory.
async function recognize(file: File) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No image reader.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const [engine, response, png] = await Promise.all([core(), fetch(languageUrl), canvas.convertToBlob()]);
  if (!response.ok || !response.body) throw new Error("Missing language data.");
  const language = response.body.pipeThrough(new DecompressionStream("gzip"));
  engine.FS.writeFile("eng.traineddata", new Uint8Array(await new Response(language).arrayBuffer()));
  engine.FS.writeFile("/input", new Uint8Array(await png.arrayBuffer()));
  const api = new engine.TessBaseAPI();
  if (api.Init(null, "eng", 1, null) || api.SetImageFile(1, 0)) throw new Error("OCR failed.");
  api.SetPageSegMode(6);
  return api.GetUTF8Text();
}

self.onmessage = ({ data }: MessageEvent<File>) => {
  void recognize(data).then((text) => self.postMessage(text), () => self.postMessage(null));
};
