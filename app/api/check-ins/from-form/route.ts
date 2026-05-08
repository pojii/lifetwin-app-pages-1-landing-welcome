import { NextRequest, NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { CheckIn } from "@/models/CheckIn";
import { Person } from "@/models/Person";
import { 
  calculateBaseline, 
  analyzeDrift, 
  generateRecommendations, 
  saveRecommendations 
} from "@/lib/recommendation-engine";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    await connectMongo();

    const body = await request.json();
    const { person, generalHealth, mentalHealth } = body;

    if (!person?.name) {
      return NextResponse.json(
        { error: "person.name is required" },
        { status: 400 }
      );
    }

    // Find or create person
    let personDoc = await Person.findOne({ displayName: person.name });
    if (!personDoc) {
      personDoc = await Person.create({
        displayName: person.name,
        persona: person.persona || "Unknown",
        birthDate: new Date(),
        gender: "unknown",
        heightCm: 170,
        weightKg: 70,
        targetGroup: "general"
      });
    }

    // Create check-in
    const checkIn = await CheckIn.create({
      personId: personDoc._id,
      source: "form",
      status: "completed",
      checkedInAt: new Date(),
      generalHealth: generalHealth || {},
      mentalHealth: mentalHealth || {}
    });

    // Generate recommendations based on baseline drift
    try {
      const baseline = await calculateBaseline(personDoc._id.toString());
      
      if (baseline) {
        const drifts = analyzeDrift({ generalHealth, mentalHealth }, baseline);
        const recommendations = generateRecommendations({ generalHealth, mentalHealth }, drifts);
        
        if (recommendations.length > 0) {
          await saveRecommendations(
            personDoc._id.toString(),
            checkIn._id.toString(),
            recommendations
          );
        }
      }
    } catch (recError) {
      console.error("Error generating recommendations:", recError);
      // Don't fail the whole request if recommendations fail
    }

    return NextResponse.json({
      success: true,
      checkInId: checkIn._id,
      message: "Check-in saved successfully"
    });
  } catch (error) {
    console.error("Error saving check-in from form:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save check-in" },
      { status: 500 }
    );
  }
}
