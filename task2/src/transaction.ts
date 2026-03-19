import { Transaction } from "@solana/web3.js";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { checkBlockhash } from "./utils";
import { signatureStatuses, currentSlot, incrementSlot } from "./state";
import {
  processSystemInstruction,
} from "./processors/system";
import { processTokenInstruction } from "./processors/token";
import { processAtaInstruction } from "./processors/ata";
import { SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID, ATA_PROGRAM_ID } from "./types";

export function processTransaction(buffer: Buffer): string {
  const tx = Transaction.from(buffer);
  const bh = tx.recentBlockhash;
  if (!bh || !checkBlockhash(bh)) {
    throw new Error("blockhash not found");
  }
  const msg = tx.serializeMessage();
  tx.signatures.forEach((sig) => {
    if (
      sig.signature &&
      !nacl.sign.detached.verify(msg, sig.signature, sig.publicKey.toBuffer())
    ) {
      throw new Error("signature verification failed");
    }
  });
  tx.instructions.forEach((ix) => {
    const pid = ix.programId.toBase58();
    if (pid === SYSTEM_PROGRAM_ID) {
      processSystemInstruction(ix, tx);
    } else if (pid === TOKEN_PROGRAM_ID) {
      processTokenInstruction(ix, tx);
    } else if (pid === ATA_PROGRAM_ID) {
      processAtaInstruction(ix, tx);
    } else {
      throw new Error("unknown program: " + pid);
    }
  });
  const sig0 = tx.signatures[0]?.signature;
  const sigStr = sig0 ? bs58.encode(sig0) : "";
  signatureStatuses.set(sigStr, {
    slot: currentSlot,
    confirmations: null,
    err: null,
    confirmationStatus: "confirmed",
  });
  incrementSlot();
  return sigStr;
}
