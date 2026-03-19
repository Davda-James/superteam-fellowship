import { Account, TOKEN_PROGRAM_ID } from "./types";
import { getAccount } from "./state";
import { bufferToBigIntLE, bigIntToNumber } from "./utils";
import { PublicKey } from "@solana/web3.js";

export function parseTokenAccountData(data: Buffer) {
  if (data.length < 165) return null;
  const mint = new PublicKey(data.slice(0, 32)).toBase58();
  const owner = new PublicKey(data.slice(32, 64)).toBase58();
  const amount = bigIntToNumber(bufferToBigIntLE(data.slice(64, 72)));
  const state = data[108];
  return { mint, owner, amount, state };
}

export function ensureTokenAccount(pubkey: string): Account {
  const acc = getAccount(pubkey);
  if (acc.owner !== TOKEN_PROGRAM_ID || acc.data.length !== 165) {
    throw new Error("Not a token account");
  }
  return acc;
}

export function ensureMintAccount(pubkey: string): Account {
  const acc = getAccount(pubkey);
  if (acc.owner !== TOKEN_PROGRAM_ID || acc.data.length !== 82) {
    throw new Error("Not a mint account");
  }
  return acc;
}

export function readMintDecimals(acc: Account): number {
  return acc.data.length > 44 ? (acc.data[44] ?? 0) : 0;
}

export function readMintSupply(acc: Account): bigint {
  return bufferToBigIntLE(acc.data.slice(36, 44));
}

export function writeMintSupply(acc: Account, supply: bigint) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(supply);
  buf.copy(acc.data, 36);
}
