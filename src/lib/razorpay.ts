import crypto from "crypto";

function getRazorpayBasicAuth(): string {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in PAYMENT_MODE=live.");
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export function verifyTimingSafeHmacHex(
  payload: string,
  secret: string,
  providedHex: string
): boolean {
  if (!secret || !providedHex) return false;
  const expectedHex = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(providedHex, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function createLiveRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  campaignId: string;
}): Promise<{ id: string; amount: number; currency: string }> {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: getRazorpayBasicAuth(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt,
      notes: { campaignId: params.campaignId },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed: ${errText}`);
  }
  return res.json();
}

export async function dispatchLiveRazorpayXPayout(params: {
  payoutId: string;
  userId: string;
  name: string;
  upiId: string;
  netPaise: number;
}): Promise<{ razorpayxPayoutId: string; status: "PROCESSING" | "COMPLETED" }> {
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER;
  if (!accountNumber) {
    throw new Error("RAZORPAYX_ACCOUNT_NUMBER is required in PAYMENT_MODE=live.");
  }
  const auth = getRazorpayBasicAuth();

  // 1. Create or fetch contact
  const contactRes = await fetch("https://api.razorpay.com/v1/contacts", {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: params.name,
      type: "vendor",
      reference_id: params.userId,
    }),
  });
  if (!contactRes.ok) {
    throw new Error(`RazorpayX contact creation failed: ${await contactRes.text()}`);
  }
  const contact = (await contactRes.json()) as { id: string };

  // 2. Create VPA Fund Account
  const faRes = await fetch("https://api.razorpay.com/v1/fund_accounts", {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      contact_id: contact.id,
      account_type: "vpa",
      vpa: { address: params.upiId },
    }),
  });
  if (!faRes.ok) {
    throw new Error(`RazorpayX fund account failed: ${await faRes.text()}`);
  }
  const fundAccount = (await faRes.json()) as { id: string };

  // 3. Create UPI Payout with Idempotency Key
  const payoutRes = await fetch("https://api.razorpay.com/v1/payouts", {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
      "X-Payout-Idempotency": params.payoutId,
    },
    body: JSON.stringify({
      account_number: accountNumber,
      fund_account_id: fundAccount.id,
      amount: params.netPaise,
      currency: "INR",
      mode: "UPI",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: params.payoutId,
    }),
  });
  if (!payoutRes.ok) {
    throw new Error(`RazorpayX payout failed: ${await payoutRes.text()}`);
  }
  const rpxData = (await payoutRes.json()) as { id: string; status: string };
  return {
    razorpayxPayoutId: rpxData.id,
    status: rpxData.status === "processed" ? "COMPLETED" : "PROCESSING",
  };
}
