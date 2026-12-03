import stockfishScript from 'stockfish/bin/stockfish-19-lite-single.js?raw';
import stockfishWasmInline from 'stockfish/bin/stockfish-19-lite-single.wasm?inline';

export interface BundledStockfishAssets {
  scriptText: string;
  wasmBytes: Uint8Array;
}

let decodedWasmCache: Uint8Array | null = null;

function decodeDataUriBytes(dataUri: string): Uint8Array {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid bundled Stockfish WASM data URI.');
  }
  const base64 = dataUri.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function loadBundledStockfishAssets(): Promise<BundledStockfishAssets> {
  if (!decodedWasmCache) {
    if (stockfishWasmInline.startsWith('data:')) {
      decodedWasmCache = decodeDataUriBytes(stockfishWasmInline);
    } else {
      const res = await fetch(stockfishWasmInline);
      if (!res.ok) {
        throw new Error(`Failed to load Stockfish WASM asset (${res.status}).`);
      }
      decodedWasmCache = new Uint8Array(await res.arrayBuffer());
    }
  }

  return {
    scriptText: stockfishScript,
    wasmBytes: decodedWasmCache,
  };
}
