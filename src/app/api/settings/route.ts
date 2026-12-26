import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidRpcUrl } from "@/config/network";
import { getAuthenticatedWallet } from "@/lib/auth";
import {
  getActivePersistenceBackend,
  getUserPreferences,
  saveUserPreferences,
} from "@/lib/persistence";
import { normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

const updateSettingsSchema = z.object({
  walletAddress: z.string().min(42).max(42),
  displayName: z.string().max(48).nullable().optional(),
  backupRpcUrl: z.string().max(240).nullable().optional(),
  compactAddresses: z.boolean().optional(),
  strategyAlerts: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  const sessionWallet = await getAuthenticatedWallet();

  let targetAddress = sessionWallet;
  if (rawAddress) {
    try {
      targetAddress = normalizeAddress(rawAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address." },
        { status: 400 }
      );
    }
  }

  if (!targetAddress) {
    return NextResponse.json({
      preferences: null,
      backend: getActivePersistenceBackend(),
    });
  }

  const preferences = await getUserPreferences(targetAddress);
  return NextResponse.json({
    preferences,
    authenticated: Boolean(sessionWallet && sessionWallet === targetAddress),
    backend: getActivePersistenceBackend(),
  });
}

export async function POST(request: NextRequest) {
  const sessionWallet = await getAuthenticatedWallet();
  if (!sessionWallet) {
    return NextResponse.json(
      { error: "Sign in with your wallet signature before saving synced preferences." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings payload." },
        { status: 400 }
      );
    }

    const walletAddress = normalizeAddress(parsed.data.walletAddress);
    if (walletAddress !== sessionWallet) {
      return NextResponse.json(
        { error: "Authenticated wallet does not match request." },
        { status: 403 }
      );
    }

    const backupUrl = parsed.data.backupRpcUrl?.trim() || null;
    if (backupUrl && !isValidRpcUrl(backupUrl)) {
      return NextResponse.json(
        { error: "Backup RPC URL must be a valid https:// endpoint." },
        { status: 400 }
      );
    }

    const preferences = await saveUserPreferences({
      walletAddress,
      displayName: parsed.data.displayName?.trim() || null,
      backupRpcUrl: backupUrl,
      compactAddresses: parsed.data.compactAddresses ?? true,
      strategyAlerts: parsed.data.strategyAlerts ?? true,
    });

    return NextResponse.json({
      preferences,
      backend: getActivePersistenceBackend(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update settings.",
      },
      { status: 500 }
    );
  }
}
