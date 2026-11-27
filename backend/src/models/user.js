import mongoose from "mongoose";

const addressSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    detail: { type: String, required: true, trim: true, maxlength: 500 },
    note: { type: String, default: "", trim: true, maxlength: 300 },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      default: "",
      trim: true,
      maxlength: 20,
    },
    role: {
      type: String,
      enum: ["customer", "admin"],
      default: "customer",
      index: true,
    },
    addresses: {
      type: [addressSchema],
      default: [],
    },
    favorites: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
      ref: "Product",
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: "users",
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id?.toString?.() || ret.id;
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
      },
    },
  }
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);
