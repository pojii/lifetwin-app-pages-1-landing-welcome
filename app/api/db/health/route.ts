import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";

export const runtime = "nodejs";

export async function GET() {
  try {
    await connectMongo();

    return NextResponse.json({
      ok: true,
      readyState: mongoose.connection.readyState,
      dbName: mongoose.connection.db?.databaseName ?? "unknown"
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Unknown MongoDB connection error"
      },
      { status: 500 }
    );
  }
}
