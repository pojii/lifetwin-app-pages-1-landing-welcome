import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { Recommendation } from "@/models/Recommendation";

export async function listRecommendations(request: Request) {
  await connectMongo();
  const { searchParams } = new URL(request.url);
  const personId = searchParams.get("personId");
  const filter = personId ? { personId } : {};
  const recommendations = await Recommendation.find(filter).sort({ generatedAt: -1 }).limit(50).lean();
  return NextResponse.json({ recommendations });
}

export async function createRecommendation(request: Request) {
  await connectMongo();
  const payload = await request.json();
  const recommendation = await Recommendation.create(payload);
  return NextResponse.json({ recommendation }, { status: 201 });
}
