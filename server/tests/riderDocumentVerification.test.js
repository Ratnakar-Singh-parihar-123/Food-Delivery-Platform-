import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Rider from "../models/rider.js";
import RiderDocument from "../models/RiderDocument.js";
import {
  approveRider,
  rejectRiderDocument,
  verifyRiderDocument,
} from "../controllers/adminRiderController.js";

const callController = (controller, req) =>
  new Promise((resolve, reject) => {
    controller(
      req,
      {
        status() {
          return this;
        },
        json: resolve,
      },
      reject,
    );
  });

let mongo;
try {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const adminId = new mongoose.Types.ObjectId();
  const rider = await Rider.create({
    phone: "9876543210",
    firstName: "Test",
    lastName: "Rider",
  });
  const requiredTypes = ["aadhaar_front", "aadhaar_back", "license", "vehicle_rc"];
  for (const type of requiredTypes) {
    await RiderDocument.create({
      riderId: rider._id,
      type,
      fileUrl: `/uploads/documents/${type}.jpg`,
    });
  }

  await assert.rejects(
    callController(approveRider, {
      params: { riderId: String(rider._id) },
      admin: { _id: adminId },
    }),
    (error) => error.statusCode === 400,
  );

  const aadhaar = await RiderDocument.findOne({
    riderId: rider._id,
    type: "aadhaar_front",
  });
  await callController(verifyRiderDocument, {
    params: {
      riderId: String(rider._id),
      documentId: String(aadhaar._id),
    },
    admin: { _id: adminId },
  });

  await callController(rejectRiderDocument, {
    params: {
      riderId: String(rider._id),
      documentId: String(aadhaar._id),
    },
    body: { reason: "Image is blurred" },
    admin: { _id: adminId },
  });
  const rejected = await RiderDocument.findById(aadhaar._id);
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.rejectionReason, "Image is blurred");
  assert.equal(rejected.verificationHistory.at(-1).reason, "Image is blurred");

  rejected.status = "pending";
  rejected.rejectionReason = "";
  await rejected.save();
  await callController(verifyRiderDocument, {
    params: {
      riderId: String(rider._id),
      documentId: String(aadhaar._id),
    },
    admin: { _id: adminId },
  });

  for (const type of requiredTypes.filter((item) => item !== "aadhaar_front")) {
    await callController(verifyRiderDocument, {
      params: {
        riderId: String(rider._id),
        documentId: String(
          (await RiderDocument.findOne({ riderId: rider._id, type }))._id,
        ),
      },
      admin: { _id: adminId },
    });
  }

  await callController(approveRider, {
    params: { riderId: String(rider._id) },
    admin: { _id: adminId },
  });
  const approved = await Rider.findById(rider._id);
  assert.equal(approved.approvalStatus, "approved");
  assert.equal(approved.kycStatus, "verified");

  console.log("Rider document verification workflow test passed.");
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (mongo) await mongo.stop();
}
