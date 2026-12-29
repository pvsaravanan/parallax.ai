import path from "node:path";
import { Router } from "express";
import { asyncHandler, sendError } from "../http.js";
import { exportDir, latestExport, listExports } from "../services/export.js";

export const exportRouter = Router();

/** Public dataset: the manifest of the latest weekly export, plus earlier files. */
exportRouter.get("/v1/export/latest", asyncHandler(async (_req, res) => {
  const latest = await latestExport();
  if (!latest) return sendError(res, 404, "No export has been written yet.");
  res.json({ ...latest, url: `/v1/export/files/${latest.file}`, history: await listExports() });
}));

exportRouter.get("/v1/export/files/:file", (req, res) => {
  const file = req.params.file;
  if (!/^parallax-battles-\d{4}-\d{2}-\d{2}\.csv$/.test(file)) return sendError(res, 404, "No such export.");
  res.download(path.join(exportDir(), file), file, (err) => {
    if (err && !res.headersSent) sendError(res, 404, "No such export.");
  });
});
