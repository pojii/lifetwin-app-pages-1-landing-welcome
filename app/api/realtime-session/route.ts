import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: NextRequest) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: "Set OPENAI_API_KEY in .env.local file." },
      { status: 400 }
    );
  }

  try {
    const incomingForm = await request.formData();
    const sdp = incomingForm.get("sdp");
    const sessionData = incomingForm.get("session");

    if (typeof sdp !== "string" || typeof sessionData !== "string") {
      return NextResponse.json({ error: "Missing SDP or session payload." }, { status: 400 });
    }

    let sessionConfig: any;
    try {
      sessionConfig = JSON.parse(sessionData);
    } catch {
      return NextResponse.json({ error: "Invalid session JSON." }, { status: 400 });
    }

    // Extract session configuration
    const model = sessionConfig.model || "gpt-4o-realtime-preview-2024-12-17";
    const instructions = sessionConfig.instructions;
    const voice = sessionConfig.audio?.output?.voice || "alloy";

    // Use the lower-level API to send SDP offer and get SDP answer
    const url = `https://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`;
    
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/sdp"
      },
      body: sdp
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error: ${errorText}`);
    }

    const answerSdp = await response.text();
    
    // Return the SDP answer as plain text
    return new NextResponse(answerSdp, {
      status: 200,
      headers: {
        "Content-Type": "application/sdp"
      }
    });
  } catch (error: any) {
    console.error("OpenAI Realtime API error:", error);
    return NextResponse.json(
      { 
        error: "OpenAI realtime session failed.", 
        detail: error.message || String(error) 
      },
      { status: 400 }
    );
  }
}
