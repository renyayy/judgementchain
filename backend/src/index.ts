import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import proposalsRouter from "./routes/proposals.js";
import votesRouter from "./routes/votes.js";
import searchRouter from "./routes/search.js";
import { getProposalVotes } from "./routes/votes.js";
import { getProposalRewards } from "./routes/rewards.js";
import { loggingMiddleware } from "./middleware/logging.js";
import { globalErrorHandler } from "./middleware/errorHandler.js";
import { validateProposalIdParam } from "./middleware/validate.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT ?? 4000;

app.use(cors());
app.use(express.json());
app.use(loggingMiddleware);

const apiRouter = express.Router();
apiRouter.get("/", (_req, res) => res.json({ api: "v1" }));

apiRouter.use("/proposals", proposalsRouter);
apiRouter.get(
  "/proposals/:id/votes",
  validateProposalIdParam,
  getProposalVotes
);
apiRouter.get(
  "/proposals/:id/rewards",
  validateProposalIdParam,
  getProposalRewards
);
apiRouter.use("/votes", votesRouter);
apiRouter.use("/search", searchRouter);

app.use("/api", apiRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use(globalErrorHandler);

app.listen(Number(PORT), () => {
  console.log(`Server is running on port ${PORT}`);
});
