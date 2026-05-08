import { WearableSample } from "@/models/WearableSample";
import { Recommendation } from "@/models/Recommendation";

interface CheckInData {
  generalHealth: {
    sleepDurationHours?: number;
    sleepStartTime?: string;
    restingHr?: number;
    hrv?: number;
    steps?: number;
    caffeineCups?: number;
    caffeineAfter2pm?: boolean;
    saltLevel?: string;
    sugaryDrinkCount?: number;
    screenBeforeBedMinutes?: number;
    walkAfterMeal?: boolean;
    lateHeavyMeal?: boolean;
  };
  mentalHealth: {
    stressLevel?: number;
    moodLevel?: number;
    workloadLevel?: number;
  };
}

interface Baseline {
  sleepDurationHours: number;
  restingHr: number;
  hrvMs: number;
  steps: number;
}

export interface DriftAnalysis {
  signal: string;
  current: number;
  baseline: number;
  drift: number;
  driftPercent: number;
  severity: "ok" | "warn" | "danger";
}

export interface RecommendationItem {
  actionTitle: string;
  actionDescription: string;
  reason: string;
  effort: "easy" | "medium" | "hard";
  priority: number;
  driftSignals: string[];
  triggers: string[];
}

export interface RecommendationCardItem {
  title: string;
  why: string;
  effort: "Easy" | "Medium" | "Hard";
}

type RecommendationGenerationSource = "llm" | "rules" | "none";

export interface RecommendationGenerationResult {
  cards: RecommendationCardItem[];
  source: RecommendationGenerationSource;
  error?: string;
}

/**
 * Calculate baseline from recent wearable samples (last 30 days)
 */
export async function calculateBaseline(personId: string): Promise<Baseline | null> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const samples = await WearableSample.find({
    personId,
    measuredAt: { $gte: thirtyDaysAgo }
  }).sort({ measuredAt: -1 }).limit(30);

  if (samples.length < 7) {
    // Need at least 7 days of data for baseline
    return null;
  }

  const sum = samples.reduce(
    (acc, sample) => ({
      sleep: acc.sleep + (sample.sleepDurationHours || 0),
      hr: acc.hr + (sample.restingHr || 0),
      hrv: acc.hrv + (sample.hrvMs || 0),
      steps: acc.steps + (sample.steps || 0),
      count: acc.count + 1
    }),
    { sleep: 0, hr: 0, hrv: 0, steps: 0, count: 0 }
  );

  return {
    sleepDurationHours: sum.sleep / sum.count,
    restingHr: sum.hr / sum.count,
    hrvMs: sum.hrv / sum.count,
    steps: sum.steps / sum.count
  };
}

/**
 * Analyze drift between current check-in and baseline
 */
export function analyzeDrift(checkIn: CheckInData, baseline: Baseline): DriftAnalysis[] {
  const drifts: DriftAnalysis[] = [];

  // Sleep drift
  if (checkIn.generalHealth.sleepDurationHours && baseline.sleepDurationHours) {
    const current = checkIn.generalHealth.sleepDurationHours;
    const base = baseline.sleepDurationHours;
    const drift = current - base;
    const driftPercent = (drift / base) * 100;
    
    drifts.push({
      signal: "sleep",
      current,
      baseline: base,
      drift,
      driftPercent,
      severity: driftPercent < -15 ? "danger" : driftPercent < -10 ? "warn" : "ok"
    });
  }

  // HRV drift
  if (checkIn.generalHealth.hrv && baseline.hrvMs) {
    const current = checkIn.generalHealth.hrv;
    const base = baseline.hrvMs;
    const drift = current - base;
    const driftPercent = (drift / base) * 100;
    
    drifts.push({
      signal: "hrv",
      current,
      baseline: base,
      drift,
      driftPercent,
      severity: driftPercent < -15 ? "danger" : driftPercent < -10 ? "warn" : "ok"
    });
  }

  // Resting HR drift
  if (checkIn.generalHealth.restingHr && baseline.restingHr) {
    const current = checkIn.generalHealth.restingHr;
    const base = baseline.restingHr;
    const drift = current - base;
    const driftPercent = (drift / base) * 100;
    
    drifts.push({
      signal: "resting_hr",
      current,
      baseline: base,
      drift,
      driftPercent,
      severity: driftPercent > 10 ? "danger" : driftPercent > 5 ? "warn" : "ok"
    });
  }

  // Steps drift
  if (checkIn.generalHealth.steps && baseline.steps) {
    const current = checkIn.generalHealth.steps;
    const base = baseline.steps;
    const drift = current - base;
    const driftPercent = (drift / base) * 100;
    
    drifts.push({
      signal: "steps",
      current,
      baseline: base,
      drift,
      driftPercent,
      severity: driftPercent < -25 ? "danger" : driftPercent < -15 ? "warn" : "ok"
    });
  }

  return drifts;
}

/**
 * Generate rule-based recommendations from drift analysis and lifestyle factors
 */
export function generateRecommendations(
  checkIn: CheckInData,
  drifts: DriftAnalysis[]
): RecommendationItem[] {
  const recommendations: RecommendationItem[] = [];
  const triggers: string[] = [];

  // Identify triggers from lifestyle
  if (checkIn.generalHealth.caffeineAfter2pm) {
    triggers.push("caffeine_after_2pm");
  }
  if ((checkIn.generalHealth.screenBeforeBedMinutes || 0) > 60) {
    triggers.push("screen_before_bed");
  }
  if (checkIn.generalHealth.lateHeavyMeal) {
    triggers.push("late_heavy_meal");
  }
  if (!checkIn.generalHealth.walkAfterMeal) {
    triggers.push("no_walk_after_meal");
  }
  if (checkIn.generalHealth.saltLevel === "high") {
    triggers.push("high_salt");
  }
  if ((checkIn.generalHealth.sugaryDrinkCount || 0) > 1) {
    triggers.push("sugary_drinks");
  }
  if ((checkIn.mentalHealth.stressLevel || 0) >= 4) {
    triggers.push("high_stress");
  }
  if ((checkIn.mentalHealth.workloadLevel || 0) >= 4) {
    triggers.push("high_workload");
  }

  // Sleep drift recommendations
  const sleepDrift = drifts.find(d => d.signal === "sleep");
  if (sleepDrift && sleepDrift.severity !== "ok") {
    if (checkIn.generalHealth.caffeineAfter2pm) {
      recommendations.push({
        actionTitle: "Stop caffeine after 2 PM",
        actionDescription: "Try moving your last cup before 2:00 PM to allow caffeine to clear from your system before bedtime",
        reason: `Sleep decreased ${Math.abs(sleepDrift.driftPercent).toFixed(0)}% from baseline and you had caffeine after 2 PM`,
        effort: "easy",
        priority: 9,
        driftSignals: ["sleep"],
        triggers: ["caffeine_after_2pm"]
      });
    }

    if ((checkIn.generalHealth.screenBeforeBedMinutes || 0) > 60) {
      recommendations.push({
        actionTitle: "Reduce screen time before bed",
        actionDescription: "Try turning off screens 30-60 minutes before bed to help your brain relax and prepare for sleep",
        reason: `Sleep decreased ${Math.abs(sleepDrift.driftPercent).toFixed(0)}% and you used screens ${checkIn.generalHealth.screenBeforeBedMinutes} minutes before bed`,
        effort: "medium",
        priority: 8,
        driftSignals: ["sleep"],
        triggers: ["screen_before_bed"]
      });
    }

    if (checkIn.generalHealth.lateHeavyMeal) {
      recommendations.push({
        actionTitle: "Lighter and earlier dinner",
        actionDescription: "Try eating dinner before 7:00 PM and choose easily digestible foods",
        reason: `Sleep decreased ${Math.abs(sleepDrift.driftPercent).toFixed(0)}% and you had a heavy meal close to bedtime`,
        effort: "medium",
        priority: 7,
        driftSignals: ["sleep"],
        triggers: ["late_heavy_meal"]
      });
    }
  }

  // HRV drift recommendations
  const hrvDrift = drifts.find(d => d.signal === "hrv");
  if (hrvDrift && hrvDrift.severity !== "ok") {
    if ((checkIn.mentalHealth.stressLevel || 0) >= 4) {
      recommendations.push({
        actionTitle: "Practice deep breathing for 5 minutes",
        actionDescription: "Breathe in for 4 seconds, hold for 4 seconds, breathe out for 6 seconds. Repeat for 5 minutes",
        reason: `HRV decreased ${Math.abs(hrvDrift.driftPercent).toFixed(0)}% and stress level is at ${checkIn.mentalHealth.stressLevel}/5`,
        effort: "easy",
        priority: 9,
        driftSignals: ["hrv"],
        triggers: ["high_stress"]
      });
    }

    if (sleepDrift && sleepDrift.severity !== "ok") {
      recommendations.push({
        actionTitle: "Increase sleep by 30-60 minutes",
        actionDescription: "Try going to bed 30-60 minutes earlier to give your body more recovery time",
        reason: `HRV decreased ${Math.abs(hrvDrift.driftPercent).toFixed(0)}% and sleep decreased ${Math.abs(sleepDrift.driftPercent).toFixed(0)}%`,
        effort: "medium",
        priority: 8,
        driftSignals: ["hrv", "sleep"],
        triggers: []
      });
    }
  }

  // Steps drift recommendations
  const stepsDrift = drifts.find(d => d.signal === "steps");
  if (stepsDrift && stepsDrift.severity !== "ok") {
    if (!checkIn.generalHealth.walkAfterMeal) {
      recommendations.push({
        actionTitle: "Walk 5-10 minutes after meals",
        actionDescription: "Try taking a light walk after dinner for 5-10 minutes to aid digestion and increase activity",
        reason: `Steps decreased ${Math.abs(stepsDrift.driftPercent).toFixed(0)}% and you didn't walk after meals`,
        effort: "easy",
        priority: 8,
        driftSignals: ["steps"],
        triggers: ["no_walk_after_meal"]
      });
    }

    if ((checkIn.mentalHealth.workloadLevel || 0) >= 4) {
      recommendations.push({
        actionTitle: "Take 5-minute walk breaks every 90 minutes",
        actionDescription: "Set an alarm every 90 minutes and get up for a light 5-minute walk",
        reason: `Steps decreased ${Math.abs(stepsDrift.driftPercent).toFixed(0)}% and workload is high at ${checkIn.mentalHealth.workloadLevel}/5`,
        effort: "easy",
        priority: 7,
        driftSignals: ["steps"],
        triggers: ["high_workload"]
      });
    }
  }

  // Resting HR drift recommendations
  const hrDrift = drifts.find(d => d.signal === "resting_hr");
  if (hrDrift && hrDrift.severity !== "ok") {
    if (checkIn.generalHealth.saltLevel === "high") {
      recommendations.push({
        actionTitle: "Reduce salt in one meal",
        actionDescription: "Try choosing bland food or reducing salt in your next meal",
        reason: `Resting HR increased ${hrDrift.driftPercent.toFixed(0)}% and you ate high-salt food`,
        effort: "easy",
        priority: 7,
        driftSignals: ["resting_hr"],
        triggers: ["high_salt"]
      });
    }

    if ((checkIn.generalHealth.sugaryDrinkCount || 0) > 1) {
      recommendations.push({
        actionTitle: "Reduce sugary drinks",
        actionDescription: "Try switching to plain water or unsweetened tea",
        reason: `Resting HR increased ${hrDrift.driftPercent.toFixed(0)}% and you had ${checkIn.generalHealth.sugaryDrinkCount} sugary drinks`,
        effort: "easy",
        priority: 6,
        driftSignals: ["resting_hr"],
        triggers: ["sugary_drinks"]
      });
    }
  }

  // Sort by priority (highest first)
  return recommendations.sort((a, b) => b.priority - a.priority).slice(0, 3);
}

export function identifyLifestyleTriggers(checkIn: CheckInData): string[] {
  const triggers: string[] = [];

  if (checkIn.generalHealth.caffeineAfter2pm) triggers.push("caffeine_after_2pm");
  if ((checkIn.generalHealth.screenBeforeBedMinutes || 0) > 60) triggers.push("screen_before_bed");
  if (checkIn.generalHealth.lateHeavyMeal) triggers.push("late_heavy_meal");
  if (!checkIn.generalHealth.walkAfterMeal) triggers.push("no_walk_after_meal");
  if (checkIn.generalHealth.saltLevel === "high") triggers.push("high_salt");
  if ((checkIn.generalHealth.sugaryDrinkCount || 0) > 1) triggers.push("sugary_drinks");
  if ((checkIn.mentalHealth.stressLevel || 0) >= 4) triggers.push("high_stress");
  if ((checkIn.mentalHealth.workloadLevel || 0) >= 4) triggers.push("high_workload");

  return triggers;
}

export function toRecommendationCards(recommendations: RecommendationItem[]): RecommendationCardItem[] {
  return recommendations.map((recommendation) => ({
    title: recommendation.actionTitle,
    why: recommendation.reason || recommendation.actionDescription,
    effort: toDisplayEffort(recommendation.effort)
  }));
}

export function recommendationCardsToItems(
  cards: RecommendationCardItem[],
  drifts: DriftAnalysis[],
  triggers: string[]
): RecommendationItem[] {
  const driftSignals = drifts.filter((drift) => drift.severity !== "ok").map((drift) => drift.signal);

  return cards.map((card, index) => ({
    actionTitle: card.title,
    actionDescription: card.why,
    reason: card.why,
    effort: toStoredEffort(card.effort),
    priority: Math.max(10 - index, 1),
    driftSignals,
    triggers
  }));
}

export async function generateLlmRecommendationCards(
  checkIn: CheckInData,
  drifts: DriftAnalysis[],
  fallbackRecommendations: RecommendationItem[]
): Promise<RecommendationGenerationResult> {
  const fallbackCards = toRecommendationCards(fallbackRecommendations);
  const apiKey = process.env.OPENAI_API_KEY;
  const actionableDrifts = drifts.filter((drift) => drift.severity !== "ok");

  if (actionableDrifts.length === 0) {
    return { cards: fallbackCards, source: fallbackCards.length ? "rules" : "none" };
  }

  if (!apiKey) {
    return { cards: fallbackCards, source: fallbackCards.length ? "rules" : "none", error: "Missing OPENAI_API_KEY" };
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_RECOMMENDATION_MODEL || "gpt-4o-mini",
        temperature: 0.35,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "You generate LifeTwin wellness recommendation cards.",
              "Use the provided algorithmic baseline drift analysis as the source of truth.",
              "Do not diagnose, treat disease, mention medication changes, or make medical claims.",
              "Return JSON only. No markdown, no extra text.",
              "The JSON must match exactly this shape:",
              '{"recommendations":[{"title":"short action title","why":"one concise reason tied to drift and trigger","effort":"Easy"}]}',
              'Return 1 to 3 recommendations. effort must be exactly one of "Easy", "Medium", or "Hard".',
              "Each title must be action-oriented and fit in a dashboard card.",
              "Each why must explain why this action fits this user today."
            ].join("\n")
          },
          {
            role: "user",
            content: JSON.stringify({
              driftAnalysis: drifts,
              actionableDrifts,
              lifestyleTriggers: identifyLifestyleTriggers(checkIn),
              checkIn,
              ruleBasedFallbackIdeas: fallbackCards,
              outputContract: {
                recommendations: [
                  {
                    title: "string, max 56 characters",
                    why: "string, max 180 characters",
                    effort: "Easy | Medium | Hard"
                  }
                ]
              }
            })
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        cards: fallbackCards,
        source: fallbackCards.length ? "rules" : "none",
        error: `OpenAI request failed: ${errorText}`
      };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return {
        cards: fallbackCards,
        source: fallbackCards.length ? "rules" : "none",
        error: "OpenAI response did not include content"
      };
    }

    const cards = normalizeRecommendationCards(JSON.parse(content));
    if (cards.length === 0) {
      return {
        cards: fallbackCards,
        source: fallbackCards.length ? "rules" : "none",
        error: "OpenAI response did not include valid recommendations"
      };
    }

    return { cards, source: "llm" };
  } catch (error) {
    return {
      cards: fallbackCards,
      source: fallbackCards.length ? "rules" : "none",
      error: error instanceof Error ? error.message : "Unknown OpenAI recommendation error"
    };
  }
}

function normalizeRecommendationCards(value: unknown): RecommendationCardItem[] {
  const data = value as { recommendations?: unknown };
  if (!Array.isArray(data.recommendations)) return [];

  return data.recommendations
    .map((item) => {
      const recommendation = item as Partial<Record<keyof RecommendationCardItem, unknown>>;
      const title = typeof recommendation.title === "string" ? recommendation.title.trim() : "";
      const why = typeof recommendation.why === "string" ? recommendation.why.trim() : "";
      const effort = normalizeDisplayEffort(recommendation.effort);

      if (!title || !why || !effort) return null;

      return {
        title: title.slice(0, 80),
        why: why.slice(0, 220),
        effort
      };
    })
    .filter((item): item is RecommendationCardItem => item !== null)
    .slice(0, 3);
}

function normalizeDisplayEffort(value: unknown): RecommendationCardItem["effort"] | null {
  if (typeof value !== "string") return null;

  const effort = value.trim().toLowerCase();
  if (effort === "easy") return "Easy";
  if (effort === "medium") return "Medium";
  if (effort === "hard") return "Hard";
  return null;
}

function toDisplayEffort(value: RecommendationItem["effort"]): RecommendationCardItem["effort"] {
  if (value === "hard") return "Hard";
  if (value === "medium") return "Medium";
  return "Easy";
}

function toStoredEffort(value: RecommendationCardItem["effort"]): RecommendationItem["effort"] {
  if (value === "Hard") return "hard";
  if (value === "Medium") return "medium";
  return "easy";
}

/**
 * Save recommendations to database
 */
export async function saveRecommendations(
  personId: string,
  checkInId: string,
  recommendations: RecommendationItem[]
): Promise<void> {
  const docs = recommendations.map((rec, index) => ({
    personId,
    checkInId,
    generatedAt: new Date(),
    actionTitle: rec.actionTitle,
    actionDescription: rec.actionDescription,
    reason: rec.reason,
    effort: rec.effort,
    priority: rec.priority,
    generationInputs: {
      driftSignals: rec.driftSignals,
      triggers: rec.triggers,
      learnedConstraints: []
    }
  }));

  await Recommendation.insertMany(docs);
}
