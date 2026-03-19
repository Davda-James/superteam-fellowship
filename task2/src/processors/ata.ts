import { PublicKey } from "@solana/web3.js";
import { getAccount } from "../state";
import { getMinimumBalanceForRentExemption } from "../utils";
import { TOKEN_PROGRAM_ID, ATA_PROGRAM_ID } from "../types";

export function processAtaInstruction(ix: any, tx: any): void {
  const accKeys = ix.keys.map((k: any) => k.pubkey.toBase58());
  const payerPk = accKeys[0];
  const ataPk = accKeys[1];
  const ownerPk = accKeys[2];
  const mintPk = accKeys[3];
  const ata = getAccount(ataPk);
  const [expected] = PublicKey.findProgramAddressSync(
    [
      new PublicKey(ownerPk).toBuffer(),
      new PublicKey(TOKEN_PROGRAM_ID).toBuffer(),
      new PublicKey(mintPk).toBuffer(),
    ],
    new PublicKey(ATA_PROGRAM_ID)
  );
  if (expected.toBase58() !== ataPk) {
    throw new Error("derived ata mismatch");
  }
  if (ata.lamports > 0 || ata.data.length > 0) {
    throw new Error("ata already exists");
  }
  const rent = getMinimumBalanceForRentExemption(165);
  const payer = getAccount(payerPk);
  if (payer.lamports < rent) throw new Error("insufficient lamports");
  payer.lamports -= rent;
  ata.lamports = rent;
  ata.owner = TOKEN_PROGRAM_ID;
  ata.data = Buffer.alloc(165);
  new PublicKey(mintPk).toBuffer().copy(ata.data, 0);
  new PublicKey(ownerPk).toBuffer().copy(ata.data, 32);
  ata.data.writeUInt8(1, 108);
}
