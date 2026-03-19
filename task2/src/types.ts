import { PublicKey, SystemProgram } from "@solana/web3.js";
export type Lamports = number;
export interface Account {
  pubkey: string;
  lamports: Lamports;
  owner: string;
  data: Buffer;
  executable: boolean;
  rentEpoch: number;
}
export interface RpcRequest {
  jsonrpc: "2.0";
  id: number | string | null;
  method: string;
  params?: any;
}
export interface RpcSuccess {
  jsonrpc: "2.0";
  id: number | string | null;
  result: any;
}
export interface RpcError {
  jsonrpc: "2.0";
  id: number | string | null;
  error: { code: number; message: string; data?: any };
}
export const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
).toBase58();
export const ATA_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
).toBase58();
export const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();
