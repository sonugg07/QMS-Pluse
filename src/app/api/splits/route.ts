import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  createGroupBill,
  getActivePersistenceBackend,
  listGroupBillsForAddress,
} from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  computeEqualSplitShares,
  isValidTxHash,
  normalizeAddress,
  parseQmsAmountWei,
  validateCustomSplitShares,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const createSplitSchema = z.object({
  title: z.string().trim().min(1, "Bill title is required.").max(120),
  description: z.string().max(240).default(""),
  recipientAddress: z.string().min(42).max(42),
  splitMode: z.enum(["equal", "custom"]),
  totalAmountQms: z.string().min(1).max(40),
  participants: z
    .array(
      z.object({
        address: z.string().min(42).max(42),
        amountQms: z.string().optional(),
      })
    )
    .min(2, "At least 2 participants are required.")
    .max(50),
  onchainBillId: z.string().max(80).optional(),
  contractAddress: z.string().max(42).optional(),
  creationTxHash: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  if (!rawAddress) {
    return NextResponse.json(
      { error: "address query parameter is required." },
      { status: 400 }
    );
  }

  try {
    const address = normalizeAddress(rawAddress);
    const items = await listGroupBillsForAddress(address);
    return NextResponse.json({
      items,
      backend: getActivePersistenceBackend(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid address." },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`create-split:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const authenticated = await getAuthenticatedWallet();
  if (!authenticated) {
    return NextResponse.json(
      {
        error:
          "Wallet signature verification required. Sign in with your wallet first.",
      },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createSplitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid Group Split input." },
        { status: 400 }
      );
    }

    const recipientAddress = normalizeAddress(parsed.data.recipientAddress);
    const totalWei = parseQmsAmountWei(parsed.data.totalAmountQms);

    const shares =
      parsed.data.splitMode === "equal"
        ? computeEqualSplitShares(
            totalWei,
            parsed.data.participants.map((p) => p.address)
          )
        : validateCustomSplitShares(
            totalWei,
            parsed.data.participants.map((p) => ({
              address: p.address,
              amount: p.amountQms ?? "",
            }))
          );

    const contractAddress = parsed.data.contractAddress
      ? normalizeAddress(parsed.data.contractAddress)
      : null;

    const creationTxHash =
      parsed.data.creationTxHash && isValidTxHash(parsed.data.creationTxHash)
        ? parsed.data.creationTxHash
        : null;

    const bill = await createGroupBill({
      onchainBillId: parsed.data.onchainBillId ?? null,
      contractAddress,
      creatorAddress: authenticated,
      recipientAddress,
      title: parsed.data.title,
      description: parsed.data.description,
      splitMode: parsed.data.splitMode,
      totalAmountWei: totalWei.toString(),
      creationTxHash,
      participants: shares.map((s) => ({
        address: s.address,
        shareWei: s.shareWei.toString(),
      })),
    });

    return NextResponse.json(
      { item: bill, backend: getActivePersistenceBackend() },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create Group Split.",
      },
      { status: 400 }
    );
  }
}
