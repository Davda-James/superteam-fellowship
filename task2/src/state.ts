import { Account, SYSTEM_PROGRAM_ID } from "./types";

export const accounts: Map<string, Account> = new Map();
export const signatureStatuses: Map<string, any> = new Map();
export let currentSlot = 0;
export let blockHeight = 0;
export const issuedBlockhashes: Map<string, { slot: number; lastValidBlockHeight: number }> =
  new Map();

export function getAccount(pubkey: string): Account {
  let acc = accounts.get(pubkey);
  if (!acc) {
    acc = {
      pubkey,
      lamports: 0,
      owner: SYSTEM_PROGRAM_ID,
      data: Buffer.alloc(0),
      executable: false,
      rentEpoch: 0,
    };
    accounts.set(pubkey, acc);
  }
  return acc;
}

export function isSigner(tx: any, pubkey: string): boolean {
  return tx.signatures.some((s: any) => s.publicKey.toBase58() === pubkey && s.signature);
}

export function incrementSlot(): void {
  currentSlot += 1;
  blockHeight += 1;
}
