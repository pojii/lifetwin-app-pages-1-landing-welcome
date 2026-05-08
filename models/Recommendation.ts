import { Schema, model, models } from "mongoose";

const RecommendationSchema = new Schema(
  {
    personId: { type: Schema.Types.ObjectId, ref: "Person", required: true, index: true },
    checkInId: { type: Schema.Types.ObjectId, ref: "CheckIn", index: true },
    generatedAt: { type: Date, required: true, default: Date.now },
    actionTitle: { type: String, required: true, trim: true },
    actionDescription: { type: String, trim: true },
    reason: { type: String, trim: true },
    effort: { type: String, enum: ["easy", "medium", "hard", "unknown"], default: "unknown" },
    priority: { type: Number, min: 1, max: 10, default: 5 },
    microActionResponse: {
      type: String,
      enum: ["i_can_do_this", "too_hard", "not_relevant", "skip", "unknown"],
      default: "unknown"
    },
    actionCompleted: { type: Boolean },
    rejectReason: { type: String, trim: true },
    generationInputs: {
      driftSignals: [{ type: String }],
      triggers: [{ type: String }],
      learnedConstraints: [{ type: String }]
    }
  },
  { timestamps: true }
);

RecommendationSchema.index({ personId: 1, generatedAt: -1 });

export const Recommendation =
  models.Recommendation || model("Recommendation", RecommendationSchema, "recommendations");
