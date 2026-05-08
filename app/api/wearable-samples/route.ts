import {
  createWearableSample,
  listWearableSamples
} from "@/controllers/wearable-sample.controller";

export const runtime = "nodejs";

export const GET = listWearableSamples;

export const POST = createWearableSample;
