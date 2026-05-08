import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { CheckIn } from "@/models/CheckIn";

export async function listCheckIns(request: Request) {
  await connectMongo();
  const { searchParams } = new URL(request.url);
  const personId = searchParams.get("personId");
  const filter = personId ? { personId } : {};
  const checkIns = await CheckIn.find(filter).sort({ checkedInAt: -1 }).limit(50).lean();
  return NextResponse.json({ checkIns });
}

export async function createCheckIn(request: Request) {
  await connectMongo();
  const payload = await request.json();
  const checkIn = await CheckIn.create(payload);
  return NextResponse.json({ checkIn }, { status: 201 });
}
