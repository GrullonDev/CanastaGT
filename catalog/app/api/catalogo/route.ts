import { handle } from "../../../api.ts";
import * as db from "../../../db.ts";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(request, db);
}

export function POST(request: Request) {
  return handle(request, db);
}
