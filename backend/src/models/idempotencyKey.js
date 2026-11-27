import mongoose from "mongoose";

const idempotencyKeySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: String,
      default: null,
      index: true,
    },
    scope: {
      type: String,
      required: true,
      index: true,
    },
    requestHash: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "pending",
      index: true,
    },
    responseStatus: {
      type: Number,
      default: 201,
    },
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // TTL index: automatically deletes document after expiresAt
    },
  },
  {
    collection: "idempotency_keys",
    timestamps: true,
  }
);

// Compound unique index ensuring that an idempotency key cannot be duplicated within a user/scope
idempotencyKeySchema.index({ key: 1, scope: 1 }, { unique: true });

export const IdempotencyKey =
  mongoose.models.IdempotencyKey || mongoose.model("IdempotencyKey", idempotencyKeySchema);
