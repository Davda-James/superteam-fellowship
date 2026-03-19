import { Transaction, PublicKey } from "@solana/web3.js";
import { ensureMintAccount, ensureTokenAccount, readMintDecimals, readMintSupply, writeMintSupply } from "../tokenData";
import { getAccount, isSigner, accounts } from "../state";
import { bufferToBigIntLE, getMinimumBalanceForRentExemption } from "../utils";
import { TOKEN_PROGRAM_ID } from "../types";

export function processTokenInstruction(ix: any, tx: Transaction): void {
  const data = Buffer.from(ix.data);
  const disc = data.readUInt8(0);
  const accKeys = ix.keys.map((k: any) => k.pubkey.toBase58());
  switch (disc) {
    case 20: {
      const decimals = data.readUInt8(1);
      const mintAuthority = new PublicKey(data.slice(2, 34)).toBase58();
      const hasFreezeAuth = data.readUInt8(34);
      const freezeAuthority = new PublicKey(data.slice(35, 67)).toBase58();
      const mintPk = accKeys[0];
      const mint = getAccount(mintPk);
      if (mint.data.length === 0) {
        mint.data = Buffer.alloc(82);
      }
      if (mint.owner !== TOKEN_PROGRAM_ID) mint.owner = TOKEN_PROGRAM_ID;
      if (mint.data[45] === 1) throw new Error("mint already initialized");
      mint.data.writeUInt32LE(1, 0);
      new PublicKey(mintAuthority).toBuffer().copy(mint.data, 4);
      writeMintSupply(mint, 0n);
      mint.data.writeUInt8(decimals, 44);
      mint.data.writeUInt8(1, 45);
      mint.data.writeUInt32LE(hasFreezeAuth ? 1 : 0, 46);
      new PublicKey(freezeAuthority).toBuffer().copy(mint.data, 50);
      return;
    }
    case 18: {
      const owner = new PublicKey(data.slice(1, 33)).toBase58();
      const tokenAccPk = accKeys[0];
      const mintPk = accKeys[1];
      const tokenAcc = getAccount(tokenAccPk);
      tokenAcc.owner = TOKEN_PROGRAM_ID;
      tokenAcc.data = Buffer.alloc(165);
      new PublicKey(mintPk).toBuffer().copy(tokenAcc.data, 0);
      new PublicKey(owner).toBuffer().copy(tokenAcc.data, 32);
      tokenAcc.data.writeUInt8(1, 108);
      tokenAcc.lamports = getMinimumBalanceForRentExemption(165);
      return;
    }
    case 7: {
      const amount = Number(data.readBigUInt64LE(1));
      const mintPk = accKeys[0];
      const destPk = accKeys[1];
      const authorityPk = accKeys[2];
      if (!isSigner(tx, authorityPk)) throw new Error("mint authority must sign");
      const mint = ensureMintAccount(mintPk);
      const dest = ensureTokenAccount(destPk);
      const mintAuth = new PublicKey(mint.data.slice(4, 36)).toBase58();
      if (authorityPk !== mintAuth) throw new Error("invalid mint authority");
      const current = bufferToBigIntLE(dest.data.slice(64, 72));
      const updated = current + BigInt(amount);
      const buf = Buffer.alloc(8);
      buf.writeBigUInt64LE(updated);
      buf.copy(dest.data, 64);
      const supply = readMintSupply(mint) + BigInt(amount);
      writeMintSupply(mint, supply);
      return;
    }
    case 3: {
      const amount = Number(data.readBigUInt64LE(1));
      const srcPk = accKeys[0];
      const dstPk = accKeys[1];
      const ownerPk = accKeys[2];
      if (!isSigner(tx, ownerPk)) throw new Error("owner must sign");
      const src = ensureTokenAccount(srcPk);
      const dst = ensureTokenAccount(dstPk);
      const own = new PublicKey(src.data.slice(32, 64)).toBase58();
      if (ownerPk !== own) throw new Error("owner mismatch");
      const curr = bufferToBigIntLE(src.data.slice(64, 72));
      if (curr < BigInt(amount)) throw new Error("insufficient tokens");
      const afterSrc = curr - BigInt(amount);
      {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64LE(afterSrc);
        buf.copy(src.data, 64);
      }
      const currDst = bufferToBigIntLE(dst.data.slice(64, 72));
      const afterDst = currDst + BigInt(amount);
      {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64LE(afterDst);
        buf.copy(dst.data, 64);
      }
      return;
    }
    case 12: {
      const amount = Number(data.readBigUInt64LE(1));
      const decimals = data.readUInt8(9);
      const srcPk = accKeys[0];
      const mintPk = accKeys[1];
      const dstPk = accKeys[2];
      const ownerPk = accKeys[3];
      if (!isSigner(tx, ownerPk)) throw new Error("owner must sign");
      const src = ensureTokenAccount(srcPk);
      const dst = ensureTokenAccount(dstPk);
      const mint = ensureMintAccount(mintPk);
      if (decimals !== readMintDecimals(mint)) {
        throw new Error("decimals mismatch");
      }
      const own = new PublicKey(src.data.slice(32, 64)).toBase58();
      if (ownerPk !== own) throw new Error("owner mismatch");
      const curr = bufferToBigIntLE(src.data.slice(64, 72));
      if (curr < BigInt(amount)) throw new Error("insufficient tokens");
      const afterSrc = curr - BigInt(amount);
      {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64LE(afterSrc);
        buf.copy(src.data, 64);
      }
      const currDst = bufferToBigIntLE(dst.data.slice(64, 72));
      const afterDst = currDst + BigInt(amount);
      {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64LE(afterDst);
        buf.copy(dst.data, 64);
      }
      return;
    }
    case 8: {
      const amount = Number(data.readBigUInt64LE(1));
      const tokenPk = accKeys[0];
      const mintPk = accKeys[1];
      const ownerPk = accKeys[2];
      if (!isSigner(tx, ownerPk)) throw new Error("owner must sign");
      const token = ensureTokenAccount(tokenPk);
      const mint = ensureMintAccount(mintPk);
      const own = new PublicKey(token.data.slice(32, 64)).toBase58();
      if (ownerPk !== own) throw new Error("owner mismatch");
      const curr = bufferToBigIntLE(token.data.slice(64, 72));
      if (curr < BigInt(amount)) throw new Error("insufficient tokens");
      const after = curr - BigInt(amount);
      {
        const buf = Buffer.alloc(8);
        buf.writeBigUInt64LE(after);
        buf.copy(token.data, 64);
      }
      const supply = readMintSupply(mint) - BigInt(amount);
      writeMintSupply(mint, supply);
      return;
    }
    case 9: {
      const accPk = accKeys[0];
      const dstPk = accKeys[1];
      const ownerPk = accKeys[2];
      if (!isSigner(tx, ownerPk)) throw new Error("owner must sign");
      const acc = ensureTokenAccount(accPk);
      const own = new PublicKey(acc.data.slice(32, 64)).toBase58();
      if (ownerPk !== own) throw new Error("owner mismatch");
      const curr = bufferToBigIntLE(acc.data.slice(64, 72));
      if (curr !== 0n) throw new Error("account not empty");
      const dst = getAccount(dstPk);
      dst.lamports += acc.lamports;
      accounts.delete(accPk);
      return;
    }
    default:
      throw new Error("unsupported token instruction");
  }
}
