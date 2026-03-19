import express from "express";
import bodyParser from "body-parser";
import { handleRpc } from "./rpc";

export const app = express();
app.use(bodyParser.json({ limit: "10mb" }));
app.post("/", handleRpc);

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Mini Solana RPC listening on port ${PORT}`);
});
