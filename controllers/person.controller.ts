import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { Person } from "@/models/Person";

export async function listPeople() {
  await connectMongo();
  const people = await Person.find().sort({ createdAt: -1 }).lean();
  return NextResponse.json({ people });
}

export async function createPerson(request: Request) {
  await connectMongo();
  const payload = await request.json();
  const person = await Person.create({
    ...payload,
    wearableRequired: true
  });
  return NextResponse.json({ person }, { status: 201 });
}
