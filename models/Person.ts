import { Schema, model, models } from "mongoose";

const PersonSchema = new Schema(
  {
    displayName: { type: String, required: true, trim: true },
    persona: { type: String, trim: true },
    birthDate: { type: Date },
    gender: {
      type: String,
      enum: ["male", "female", "non_binary", "prefer_not_to_say", "unknown"],
      default: "unknown"
    },
    heightCm: { type: Number, min: 0 },
    weightKg: { type: Number, min: 0 },
    targetGroup: {
      type: String,
      enum: ["office_worker", "student", "shift_worker", "general", "unknown"],
      default: "unknown"
    },
    wearableRequired: { type: Boolean, default: true },
    wearableDevice: {
      provider: { type: String, trim: true },
      deviceName: { type: String, trim: true },
      connectedAt: { type: Date }
    },
    baselineStatus: {
      type: String,
      enum: ["not_started", "collecting", "ready"],
      default: "not_started"
    }
  },
  { timestamps: true }
);

PersonSchema.index({ displayName: 1 });

export const Person = models.Person || model("Person", PersonSchema, "people");
