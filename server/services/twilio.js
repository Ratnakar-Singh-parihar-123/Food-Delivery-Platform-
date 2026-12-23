import twilio from "twilio";

let twilioClient = null;

const getMessagingClient = () => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!accountSid || !authToken) {
    throw new Error(
      "Twilio SMS requires TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.",
    );
  }
  return twilio(accountSid, authToken);
};

const getTwilioClient = () => {
  if (twilioClient) return twilioClient;

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const apiKeySid = process.env.TWILIO_API_KEY_SID;
  const apiKeySecret = process.env.TWILIO_API_KEY_SECRET;
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;

  if (!accountSid || !apiKeySid || !apiKeySecret || !verifyServiceSid) {
    throw new Error(
      "Missing Twilio env vars. Please set TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET, and TWILIO_VERIFY_SERVICE_SID",
    );
  }

  if (!accountSid.startsWith("AC") || !apiKeySid.startsWith("SK")) {
    throw new Error("Invalid Twilio credentials");
  }

  const client = twilio(apiKeySid, apiKeySecret, { accountSid });
  twilioClient = { client, verifyServiceSid };
  return twilioClient;
};

export const sendSmsOtp = async (phone, otp) => {
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!from) {
    throw new Error("TWILIO_PHONE_NUMBER is required to send OTP messages.");
  }

  try {
    const message = await getMessagingClient().messages.create({
      from,
      to: phone,
      body: `Your FoodMitra Rider login code is ${otp}. It expires in 10 minutes.`,
    });
    return message;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "rider_login_otp_sms_failed",
        provider: "twilio",
        errorCode: error.code || null,
        status: error.status || null,
      }),
    );
    throw new Error("Failed to send OTP via SMS", { cause: error });
  }
};

export const sendDeliveryOtpSms = async (phone, otp, orderNumber = "") => {
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!from) {
    throw new Error("TWILIO_PHONE_NUMBER is required to send delivery OTP SMS.");
  }

  const label = orderNumber ? ` for order ${orderNumber}` : "";
  try {
    const message = await getMessagingClient().messages.create({
      from,
      to: phone,
      body: `Your FoodMitra delivery verification code${label} is ${otp}. Share it only with your delivery partner. It expires in 15 minutes.`,
    });
    return message;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "customer_delivery_otp_sms_failed",
        provider: "twilio",
        errorCode: error.code || null,
        status: error.status || null,
      }),
    );
    throw new Error("Failed to send delivery OTP via SMS", { cause: error });
  }
};

export const verifyOtp = async (phone, code) => {
  try {
    const { client, verifyServiceSid } = getTwilioClient();
    const verificationCheck = await client.verify
      .services(verifyServiceSid)
      .verificationChecks.create({
        to: phone,
        code: code,
      });
    return verificationCheck.status === "approved";
  } catch (error) {
    console.error("❌ Twilio Verify check error:", error);
    return false;
  }
};
