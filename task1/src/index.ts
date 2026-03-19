import express, { urlencoded } from "express";
import authRouter from "./routes/auth"
import launchRouter from "./routes/launches"

const app = express();

app.use(express.json());
app.use(urlencoded({ extended: true }));


app.use("/api/auth", authRouter);
app.use("/api/launches", launchRouter);

app.get("/api/health", (_, res) => {
    res.status(200).json({ status: "ok" });
});


app.listen(3000, () => {
    console.log("Server is running on port 3000");
})
