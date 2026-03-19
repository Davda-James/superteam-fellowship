import { Request, Response } from "express";
import { accounts, signatureStatuses, currentSlot, blockHeight } from "./state";
import { makeRpcSuccess, makeRpcError, randomBlockhash, getMinimumBalanceForRentExemption, bufferToBigIntLE, bigIntToNumber } from "./utils";
import { getAccount } from "./state";
import { processTransaction } from "./transaction";
import { TOKEN_PROGRAM_ID } from "./types";
import { PublicKey } from "@solana/web3.js";
import { parseTokenAccountData, readMintDecimals } from "./tokenData";
import nacl from "tweetnacl";
import bs58 from "bs58";

export function handleRpc(req: Request, res: Response) {
  const body = req.body as any;
  if (
    !body ||
    body.jsonrpc !== "2.0" ||
    typeof body.method !== "string" ||
    body.id === undefined
  ) {
    res.json(makeRpcError(null, -32600, "Invalid request"));
    return;
  }
  const id = body.id;
  const params = body.params;
  try {
    switch (body.method) {
      case "getVersion":
        res.json(
          makeRpcSuccess(id, { "solana-core": "1.14.14", "feature-set": 0 })
        );
        break;
      case "getSlot":
        res.json(makeRpcSuccess(id, currentSlot));
        break;
      case "getBlockHeight":
        res.json(makeRpcSuccess(id, blockHeight));
        break;
      case "getHealth":
        res.json(makeRpcSuccess(id, "ok"));
        break;
      case "getLatestBlockhash": {
        const slot = currentSlot;
        const bh = randomBlockhash();
        res.json(
          makeRpcSuccess(id, {
            context: { slot },
            value: { blockhash: bh, lastValidBlockHeight: blockHeight + 150 },
          })
        );
        break;
      }
      case "getBalance": {
        const pubkey = params[0];
        const acc = accounts.get(pubkey);
        const bal = acc ? acc.lamports : 0;
        res.json(makeRpcSuccess(id, { context: { slot: currentSlot }, value: bal }));
        break;
      }
      case "getAccountInfo": {
        const pubkey = params[0];
        const acc = accounts.get(pubkey);
        if (!acc) {
          res.json(makeRpcSuccess(id, { context: { slot: currentSlot }, value: null }));
        } else {
          res.json(
            makeRpcSuccess(id, {
              context: { slot: currentSlot },
              value: {
                data: [acc.data.toString("base64"), "base64"],
                executable: acc.executable,
                lamports: acc.lamports,
                owner: acc.owner,
                rentEpoch: acc.rentEpoch,
              },
            })
          );
        }
        break;
      }
      case "getMinimumBalanceForRentExemption": {
        const dataSize = params[0];
        res.json(makeRpcSuccess(id, getMinimumBalanceForRentExemption(dataSize)));
        break;
      }
      case "getTokenAccountBalance": {
        const pubkey = params[0];
        const acc = accounts.get(pubkey);
        if (!acc || acc.owner !== TOKEN_PROGRAM_ID || acc.data.length !== 165) {
          throw new Error("account not found or not token account");
        }
        const amount = bigIntToNumber(bufferToBigIntLE(acc.data.slice(64, 72)));
        const mintPk = new PublicKey(acc.data.slice(0, 32)).toBase58();
        const mintAcc = accounts.get(mintPk);
        const decimals = mintAcc ? readMintDecimals(mintAcc) : 0;
        res.json(
          makeRpcSuccess(id, {
            context: { slot: currentSlot },
            value: { amount: amount.toString(), decimals, uiAmount: amount / 10 ** decimals },
          })
        );
        break;
      }
      case "getTokenAccountsByOwner": {
        const owner = params[0];
        const filter = params[1];
        const results: any[] = [];
        for (const acc of accounts.values()) {
          if (acc.owner !== TOKEN_PROGRAM_ID || acc.data.length !== 165) continue;
          const data = parseTokenAccountData(acc.data);
          if (!data) continue;
          if (filter.mint && data.mint !== filter.mint) continue;
          if (filter.programId && acc.owner !== filter.programId) continue;
          if (data.owner !== owner) continue;
          results.push({ pubkey: acc.pubkey, account: {
            data: [acc.data.toString("base64"), "base64"],
            executable: acc.executable,
            lamports: acc.lamports,
            owner: acc.owner,
            rentEpoch: acc.rentEpoch,
          }});
        }
        res.json(
          makeRpcSuccess(id, { context: { slot: currentSlot }, value: results })
        );
        break;
      }
      case "requestAirdrop": {
        const pubkey = params[0];
        const lamports = params[1];
        const acc = getAccount(pubkey);
        acc.lamports += lamports;
        const sig = bs58.encode(nacl.randomBytes(64));
        signatureStatuses.set(sig, {
          slot: currentSlot,
          confirmations: null,
          err: null,
          confirmationStatus: "confirmed",
        });
        res.json(makeRpcSuccess(id, sig));
        break;
      }
      case "sendTransaction": {
        const encoded = params[0];
        const buf = Buffer.from(encoded, "base64");
        try {
          const sig = processTransaction(buf);
          res.json(makeRpcSuccess(id, sig));
        } catch (e: any) {
          res.json(makeRpcError(id, -32003, e.message));
        }
        break;
      }
      case "getSignatureStatuses": {
        const sigs: string[] = params[0];
        const arr = sigs.map((s) => signatureStatuses.get(s) || null);
        res.json(makeRpcSuccess(id, { context: { slot: currentSlot }, value: arr }));
        break;
      }
      default:
        res.json(makeRpcError(id, -32601, "Method not found"));
    }
  } catch (e: any) {
    res.json(makeRpcError(id, -32602, e.message));
  }
}
