import { Schema, model, models } from "mongoose";

const GeneralHealthSchema = new Schema(
  {
    sleepDurationHours: { type: Number, min: 0 },
    sleepStartTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    restingHr: { type: Number, min: 0 },
    hrv: { type: Number, min: 0 },
    steps: { type: Number, min: 0 },
    caffeineCups: { type: Number, min: 0 },
    caffeineAfter2pm: { type: Boolean },
    saltLevel: { type: String, enum: ["low", "normal", "high", "unknown"], default: "unknown" },
    sugaryDrinkCount: { type: Number, min: 0 },
    screenBeforeBedMinutes: { type: Number, min: 0 },
    walkAfterMeal: { type: Boolean },
    lateHeavyMeal: { type: Boolean },
    activeMinutesContext: { type: String, trim: true },
    symptomNote: { type: String, trim: true },
    medicationNote: { type: String, trim: true },
    dailyNote: { type: String, trim: true }
  },
  { _id: false }
);

const MentalHealthSchema = new Schema(
  {
    stressLevel: { type: Number, min: 1, max: 5 },
    moodLevel: { type: Number, min: 1, max: 5 },
    anxietyLevel: { type: Number, min: 1, max: 5 },
    workloadLevel: { type: Number, min: 1, max: 5 },
    overwhelmLevel: { type: Number, min: 1, max: 5 },
    irritabilityLevel: { type: Number, min: 1, max: 5 },
    focusLevel: { type: Number, min: 1, max: 5 },
    socialSupportLevel: { type: Number, min: 1, max: 5 },
    mentalNote: { type: String, trim: true }
  },
  { _id: false }
);

const CheckInSchema = new Schema(
  {
    personId: { type: Schema.Types.ObjectId, ref: "Person", required: true, index: true },
    source: { type: String, enum: ["voice_live", "voice_recording", "form"], required: true },
    status: { type: String, enum: ["draft", "completed"], default: "draft" },
    checkedInAt: { type: Date, required: true, default: Date.now },
    generalHealth: { type: GeneralHealthSchema, default: {} },
    mentalHealth: { type: MentalHealthSchema, default: {} },
    voiceTranscript: { type: String, trim: true },
    extractedFields: { type: Schema.Types.Mixed, default: {} },
    missingFields: [{ type: String }],
    aiPlan: {
      section2GeneralHealth: [{ type: String }],
      section3MentalHealth: [{ type: String }]
    }
  },
  { timestamps: true }
);

CheckInSchema.index({ personId: 1, checkedInAt: -1 });

export const CheckIn = models.CheckIn || model("CheckIn", CheckInSchema, "checkIns");
