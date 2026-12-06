import mongoose from "mongoose";
import { RECEIVING_ACCOUNT_PURPOSES } from "./PlatformReceivingAccount.js";

const platformReceivingAccountAssignmentSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      enum: RECEIVING_ACCOUNT_PURPOSES,
      required: true,
      unique: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlatformReceivingAccount",
      required: true,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.models.PlatformReceivingAccountAssignment ||
  mongoose.model(
    "PlatformReceivingAccountAssignment",
    platformReceivingAccountAssignmentSchema,
  );
