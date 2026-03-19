import nacl from "tweetnacl";
import bs58 from "bs58";
import { issuedBlockhashes, currentSlot, blockHeight } from "./state";

export function makeRpcSuccess(id: any, result: any) {
  return { jsonrpc: "2.0", id, result };
}
export function makeRpcError(id: any, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

export function randomBlockhash(): string {
  const buf = nacl.randomBytes(32);
  const h = bs58.encode(buf);
  issuedBlockhashes.set(h, { slot: currentSlot, lastValidBlockHeight: blockHeight + 150 });
  return h;
}
export function checkBlockhash(blockhash: string): boolean {
  return issuedBlockhashes.has(blockhash);
}

export function bufferToBigIntLE(buf: Buffer): bigint {
  let result = 0n;
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i] ?? 0;
    result |= BigInt(v) << (BigInt(i) * 8n);
  }
  return result;
}
export function bigIntToNumber(x: bigint): number {
  return Number(x);
}

export function getMinimumBalanceForRentExemption(dataSize: number): number {
  return (dataSize + 128) * 2;
}
