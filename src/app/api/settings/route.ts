import { SettingsSchema } from "@/domain/request";
import { getSettings, saveSettings } from "@/server/repo";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => json(getSettings()));
}

export function PUT(req: Request) {
  return handle(async () => json(saveSettings(SettingsSchema.parse(await readJson(req)))));
}
