import { Transaction } from "@solana/web3.js";
import { getAccount, isSigner } from "../state";
import { Buffer } from "buffer";

export function processSystemInstruction(ix: any, tx: Transaction): void {
  const data = Buffer.from(ix.data);
  const disc = data.readUInt32LE(0);
  const accKeys = ix.keys.map((k: any) => k.pubkey.toBase58());
  switch (disc) {
    case 0: {
      const lamports = Number(data.readBigUInt64LE(4));
      const space = Number(data.readBigUInt64LE(12));
      const owner = new (require("@solana/web3.js").PublicKey)(data.slice(20, 52)).toBase58();
      const payerPk = accKeys[0];
      const newAccPk = accKeys[1];
      if (!isSigner(tx, newAccPk)) throw new Error("new account must be signer");
      const payer = getAccount(payerPk);
      if (payer.lamports < lamports) throw new Error("insufficient funds");
      const existing = getAccount(newAccPk);
      if (existing.lamports > 0 || existing.data.length > 0) {
        throw new Error("account already exists");
      }
      payer.lamports -= lamports;
      const acc = getAccount(newAccPk);
      acc.lamports = lamports;
      acc.owner = owner;
      acc.data = Buffer.alloc(space);
      acc.executable = false;
      return;
    }
    case 2: {
      const lamports = Number(data.readBigUInt64LE(4));
      const fromPk = accKeys[0];
      const toPk = accKeys[1];
      if (!isSigner(tx, fromPk)) throw new Error("from account must be signer");
      const from = getAccount(fromPk);
      if (from.lamports < lamports) throw new Error("insufficient funds");
      from.lamports -= lamports;
      const to = getAccount(toPk);
      to.lamports += lamports;
      return;
    }
    default:
      throw new Error("unsupported system instruction");
  }
}
