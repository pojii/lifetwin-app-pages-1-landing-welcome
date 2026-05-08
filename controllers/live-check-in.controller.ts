import { NextResponse } from "next/server";
import { connectMongo } from "@/lib/mongodb";
import { CheckIn } from "@/models/CheckIn";
import { Person } from "@/models/Person";

type ChatMessage = [string, string];

type ExtractedCheckIn = {
  generalHealth: Record<string, unknown>;
  mentalHealth: Record<string, unknown>;
  extractedFields: Record<string, unknown>;
  missingFields: string[];
};

const REQUIRED_FIELDS = [
  "generalHealth.sleepDurationHours",
  "generalHealth.sleepStartTime",
  "generalHealth.caffeineCups",
  "generalHealth.caffeineAfter2pm",
  "generalHealth.saltLevel",
  "generalHealth.sugaryDrinkCount",
  "generalHealth.screenBeforeBedMinutes",
  "generalHealth.walkAfterMeal",
  "generalHealth.lateHeavyMeal",
  "generalHealth.activeMinutesContext",
  "generalHealth.symptomNote",
  "generalHealth.medicationNote",
  "generalHealth.dailyNote",
  "mentalHealth.stressLevel",
  "mentalHealth.moodLevel",
  "mentalHealth.anxietyLevel",
  "mentalHealth.workloadLevel",
  "mentalHealth.overwhelmLevel",
  "mentalHealth.irritabilityLevel",
  "mentalHealth.focusLevel",
  "mentalHealth.socialSupportLevel",
  "mentalHealth.mentalNote",
  "microActionResponse",
  "actionCompleted",
  "rejectReason"
];

export async function createCheckInFromLiveTranscript(request: Request) {
  console.log("[LiveCheckIn] Starting createCheckInFromLiveTranscript");
  
  try {
    console.log("[LiveCheckIn] Connecting to MongoDB...");
    await connectMongo();
    console.log("[LiveCheckIn] MongoDB connected successfully");
    
    console.log("[LiveCheckIn] Parsing request body...");
    const payload = (await request.json()) as {
      person?: { name?: string; persona?: string };
      messages?: ChatMessage[];
    };
    console.log("[LiveCheckIn] Payload received:", JSON.stringify(payload, null, 2));

    const messages = payload.messages ?? [];
    console.log("[LiveCheckIn] Number of messages:", messages.length);
    
    const voiceTranscript = messages.map(([sender, message]) => `${sender}: ${message}`).join("\n");
    console.log("[LiveCheckIn] Voice transcript length:", voiceTranscript.length);
    console.log("[LiveCheckIn] Voice transcript preview:", voiceTranscript.substring(0, 200));
    
    console.log("[LiveCheckIn] Extracting check-in data from transcript...");
    const extracted = await extractCheckInJson(voiceTranscript);
    console.log("[LiveCheckIn] Extracted data:", JSON.stringify(extracted, null, 2));

    console.log("[LiveCheckIn] Finding or creating person...");
    const personName = payload.person?.name ?? "Unknown user";
    console.log("[LiveCheckIn] Person name:", personName);
    
    const person = await Person.findOneAndUpdate(
      { displayName: personName },
      {
        $setOnInsert: {
          displayName: personName,
          persona: payload.person?.persona ?? "unknown",
          targetGroup: mapPersonaToTargetGroup(payload.person?.persona),
          wearableRequired: true
        }
      },
      { new: true, upsert: true }
    );
    console.log("[LiveCheckIn] Person found/created:", person._id.toString());

    console.log("[LiveCheckIn] Creating check-in document...");
    const checkIn = await CheckIn.create({
      personId: person._id,
      source: "voice_live",
      status: "completed",
      checkedInAt: new Date(),
      generalHealth: extracted.generalHealth,
      mentalHealth: extracted.mentalHealth,
      voiceTranscript,
      extractedFields: extracted.extractedFields,
      missingFields: extracted.missingFields,
      aiPlan: {
        section2GeneralHealth: REQUIRED_FIELDS.filter((field) => field.startsWith("generalHealth.")),
        section3MentalHealth: REQUIRED_FIELDS.filter((field) => field.startsWith("mentalHealth."))
      }
    });
    console.log("[LiveCheckIn] Check-in created:", checkIn._id.toString());

    console.log("[LiveCheckIn] Successfully completed");
    return NextResponse.json({ person, checkIn, extracted }, { status: 201 });
  } catch (error) {
    console.error("[LiveCheckIn] Error occurred:", error);
    console.error("[LiveCheckIn] Error stack:", error instanceof Error ? error.stack : "No stack trace");
    throw error;
  }
}

async function extractCheckInJson(voiceTranscript: string): Promise<ExtractedCheckIn> {
  console.log("[ExtractCheckIn] Starting extraction...");
  console.log("[ExtractCheckIn] Transcript length:", voiceTranscript.length);
  
  const fallback = extractWithRules(voiceTranscript);
  console.log("[ExtractCheckIn] Fallback extraction result:", JSON.stringify(fallback, null, 2));
  
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    console.log("[ExtractCheckIn] No OpenAI API key found, using fallback");
    return fallback;
  }

  try {
    console.log("[ExtractCheckIn] Calling OpenAI API for extraction...");
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Extract a LifeTwin check-in JSON from the transcript. Use only answered information. Unknown fields must be omitted and listed in missingFields. Return JSON with generalHealth, mentalHealth, extractedFields, missingFields."
          },
          {
            role: "user",
            content: `Required fields:\n${REQUIRED_FIELDS.join("\n")}\n\nTranscript:\n${voiceTranscript}`
          }
        ]
      })
    });

    console.log("[ExtractCheckIn] OpenAI API response status:", response.status);
    
    if (!response.ok) {
      console.log("[ExtractCheckIn] OpenAI API failed, using fallback");
      const errorText = await response.text();
      console.log("[ExtractCheckIn] Error response:", errorText);
      return fallback;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    console.log("[ExtractCheckIn] OpenAI API response data:", JSON.stringify(data, null, 2));
    
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      console.log("[ExtractCheckIn] No content in response, using fallback");
      return fallback;
    }

    console.log("[ExtractCheckIn] Parsing extracted content...");
    const parsed = normalizeExtracted(JSON.parse(content));
    console.log("[ExtractCheckIn] Successfully extracted with OpenAI:", JSON.stringify(parsed, null, 2));
    return parsed;
  } catch (error) {
    console.error("[ExtractCheckIn] Error during extraction:", error);
    console.error("[ExtractCheckIn] Error stack:", error instanceof Error ? error.stack : "No stack trace");
    console.log("[ExtractCheckIn] Using fallback due to error");
    return fallback;
  }
}

function normalizeExtracted(value: unknown): ExtractedCheckIn {
  const data = value as Partial<ExtractedCheckIn>;
  return {
    generalHealth: data.generalHealth ?? {},
    mentalHealth: data.mentalHealth ?? {},
    extractedFields: data.extractedFields ?? {},
    missingFields: Array.isArray(data.missingFields) ? data.missingFields : []
  };
}

function extractWithRules(voiceTranscript: string): ExtractedCheckIn {
  const text = voiceTranscript.toLowerCase();
  const generalHealth: Record<string, unknown> = {};
  const mentalHealth: Record<string, unknown> = {};

  const stress = findScale(text, ["stress", "stressed"]);
  if (stress) mentalHealth.stressLevel = stress;

  const mood = findScale(text, ["mood"]);
  if (mood) mentalHealth.moodLevel = mood;

  const workload = findScale(text, ["workload", "work", "burden"]);
  if (workload) mentalHealth.workloadLevel = workload;

  const caffeine = findNumberBefore(text, ["cups", "cup"]);
  if (caffeine !== null && (text.includes("coffee") || text.includes("caffeine"))) {
    generalHealth.caffeineCups = caffeine;
  }

  if (text.includes("after 2") || text.includes("after two") || text.includes("3 pm") || text.includes("afternoon")) {
    generalHealth.caffeineAfter2pm = true;
  }

  if (text.includes("salt")) {
    generalHealth.saltLevel = text.includes("low salt") || text.includes("not salty") ? "low" : "high";
  }

  if (text.includes("walk after")) {
    generalHealth.walkAfterMeal = !text.includes("didn't walk") && !text.includes("did not walk");
  }

  const extractedFields = { generalHealth, mentalHealth };
  const missingFields = REQUIRED_FIELDS.filter((path) => !hasPath(extractedFields, path));

  return {
    generalHealth,
    mentalHealth,
    extractedFields,
    missingFields
  };
}

function findScale(text: string, labels: string[]) {
  for (const label of labels) {
    const index = text.indexOf(label);
    if (index < 0) continue;
    const windowText = text.slice(Math.max(0, index - 20), index + 60);
    const match = windowText.match(/[1-5]/);
    if (match) return Number(match[0]);
  }
  return null;
}

function findNumberBefore(text: string, labels: string[]) {
  for (const label of labels) {
    const index = text.indexOf(label);
    if (index < 0) continue;
    const windowText = text.slice(Math.max(0, index - 20), index);
    const match = windowText.match(/\d+/);
    if (match) return Number(match[0]);
  }
  return null;
}

function hasPath(source: Record<string, unknown>, path: string) {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, source) !== undefined;
}

function mapPersonaToTargetGroup(persona?: string) {
  if (persona === "Office worker") return "office_worker";
  if (persona === "Student") return "student";
  if (persona === "Shift worker") return "shift_worker";
  return "unknown";
}
