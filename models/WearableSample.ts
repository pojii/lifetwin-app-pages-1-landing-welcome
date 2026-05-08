import { Schema, model, models } from "mongoose";

const WearableSampleSchema = new Schema(
  {
    personId: { type: Schema.Types.ObjectId, ref: "Person", required: true, index: true },
    measuredAt: { type: Date, required: true, default: Date.now },
    sleepDurationHours: { type: Number, min: 0 },
    sleepStartTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    restingHr: { type: Number, min: 0 },
    hrvMs: { type: Number, min: 0 },
    steps: { type: Number, min: 0 },
    activeMinutes: { type: Number, min: 0 },
    systolicBp: { type: Number, min: 0 },
    diastolicBp: { type: Number, min: 0 },
    source: { type: String, default: "wearable" }
  },
  { timestamps: true }
);

WearableSampleSchema.index({ personId: 1, measuredAt: -1 });

export const WearableSample = models.WearableSample || model("WearableSample", WearableSampleSchema, "wearableSamples");
