import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { WearableSample } from "@/models/WearableSample";

export async function listWearableSamples(request: Request) {
  await connectMongo();
  const { searchParams } = new URL(request.url);
  const personId = searchParams.get("personId");
  const filter = personId ? { personId } : {};
  const samples = await WearableSample.find(filter).sort({ measuredAt: -1 }).limit(100).lean();
  return NextResponse.json({ samples });
}

export async function createWearableSample(request: Request) {
  await connectMongo();
  const payload = await request.json();
  const sample = await WearableSample.create(payload);
  return NextResponse.json({ sample }, { status: 201 });
}
