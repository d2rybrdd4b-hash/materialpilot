import { RequestInputSchema } from "@/domain/request";
import { createRequest, listRequests } from "@/server/repo";
import { handle, json, readJson, rateLimit, error } from "@/server/http";
import { validateLine } from "@/domain/material/validate";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => json(listRequests().map(({ id, name, dataMode, lines, createdAt, updatedAt, delivery }) => ({ id, name, dataMode, lineCount: lines.length, createdAt, updatedAt, delivery }))));
}

export function POST(req: Request) {
  return handle(async () => {
    if (!rateLimit(req, "write", 120)) return error("Zu viele Anfragen – bitte kurz warten.", 429);
    const input = RequestInputSchema.parse(await readJson(req));
    const lines = input.lines.map(validateLine);
    if (lines.some((l) => l.recognition === "ERROR")) return error("Mindestens eine Position ist unvollständig. Bitte korrigieren.", 422);
    return json(createRequest({ ...input, lines }), 201);
  });
}
