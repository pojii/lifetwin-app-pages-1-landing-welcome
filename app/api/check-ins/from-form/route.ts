import { NextRequest, NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { CheckIn } from "@/models/CheckIn";
import { Person } from "@/models/Person";
import { WearableSample } from "@/models/WearableSample";
import { 
  calculateBaseline, 
  analyzeDrift, 
  generateRecommendations, 
  generateLlmRecommendationCards,
  identifyLifestyleTriggers,
  recommendationCardsToItems,
  saveRecommendations 
} from "@/lib/recommendation-engine";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    await connectMongo();

    const body = await request.json();
    const { person, generalHealth, mentalHealth } = body;
    const generalHealthData = generalHealth || {};
    const mentalHealthData = mentalHealth || {};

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

    const baseline = await calculateBaseline(personDoc._id.toString());

    // Create check-in
    const checkIn = await CheckIn.create({
      personId: personDoc._id,
      source: "form",
      status: "completed",
      checkedInAt: new Date(),
      generalHealth: generalHealthData,
      mentalHealth: mentalHealthData
    });

    // Persist today's wearable-form values too, so future submissions can build a real personal baseline.
    await WearableSample.create({
      personId: personDoc._id,
      measuredAt: checkIn.checkedInAt,
      sleepDurationHours: generalHealthData.sleepDurationHours,
      sleepStartTime: generalHealthData.sleepStartTime,
      restingHr: generalHealthData.restingHr,
      hrvMs: generalHealthData.hrv,
      steps: generalHealthData.steps,
      source: "form"
    });

    let recommendationCards: Array<{ title: string; why: string; effort: "Easy" | "Medium" | "Hard" }> = [];
    let recommendationSource: "llm" | "rules" | "none" = "none";
    let recommendationError: string | undefined;
    let drifts: ReturnType<typeof analyzeDrift> = [];

    // Generate recommendations from algorithmic drift, then let the LLM phrase page-ready action cards.
    try {
      if (baseline) {
        drifts = analyzeDrift({ generalHealth: generalHealthData, mentalHealth: mentalHealthData }, baseline);
        const fallbackRecommendations = generateRecommendations({ generalHealth: generalHealthData, mentalHealth: mentalHealthData }, drifts);
        const recommendationResult = await generateLlmRecommendationCards(
          { generalHealth: generalHealthData, mentalHealth: mentalHealthData },
          drifts,
          fallbackRecommendations
        );
        recommendationCards = recommendationResult.cards;
        recommendationSource = recommendationResult.source;
        recommendationError = recommendationResult.error;
        
        if (recommendationCards.length > 0) {
          const recommendations = recommendationCardsToItems(
            recommendationCards,
            drifts,
            identifyLifestyleTriggers({ generalHealth: generalHealthData, mentalHealth: mentalHealthData })
          );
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
      personId: personDoc._id,
      checkInId: checkIn._id,
      baselineStatus: baseline ? "ready" : "insufficient_wearable_samples",
      drifts,
      recommendations: recommendationCards,
      recommendationSource,
      recommendationError,
      message: baseline
        ? "Check-in saved and recommendations generated"
        : "Check-in saved. Add at least 7 wearable samples to generate baseline-based recommendations."
    });
  } catch (error) {
    console.error("Error saving check-in from form:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save check-in" },
      { status: 500 }
    );
  }
}
