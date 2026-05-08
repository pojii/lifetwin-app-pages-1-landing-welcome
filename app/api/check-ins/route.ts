import { createCheckIn, listCheckIns } from "@/controllers/check-in.controller";

export const runtime = "nodejs";

export const GET = listCheckIns;

export const POST = createCheckIn;
