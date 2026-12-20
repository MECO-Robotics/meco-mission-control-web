declare module "tesseract.js-core/tesseract-core-lstm.wasm.js" {
  export default function core(): Promise<{
    FS: { writeFile(path: string, bytes: Uint8Array): void };
    TessBaseAPI: new () => {
      Init(path: null, language: string, mode: number, config: null): number;
      SetImageFile(orientation: number, angle: number): number;
      SetPageSegMode(mode: number): void;
      GetUTF8Text(): string;
    };
  }>;
}
