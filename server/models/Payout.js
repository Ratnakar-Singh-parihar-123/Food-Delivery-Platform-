import mongoose from "mongoose";
import {
  decryptBankAccountNumber,
  encryptBankAccountNumber,
} from "../services/bankAccountEncryption.js";

const payoutSchema = new mongoose.Schema({
  tiffinHouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "TiffinHouse",
    required: true,
  },

  amount: {
    type: Number,
    required: true,
  },
  amountPaise: { type: Number, min: 1 },

  bankDetails: {
    accountHolderName: String,
    bankName: String,
    accountNumber: {
      type: String,
      select: false,
      get: decryptBankAccountNumber,
      set: encryptBankAccountNumber,
    },
    ifscCode: String,
  },

  status: {
    type: String,
    enum: ["pending", "processed", "failed"],
    default: "pending",
  },

  requestDate: {
    type: Date,
    default: Date.now,
  },

  processedDate: Date,

  failureReason: String,
});

const Payout = mongoose.model("Payout", payoutSchema);

export default Payout;
