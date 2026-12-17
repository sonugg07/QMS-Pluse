import { NextRequest, NextResponse } from "next/server";
import {
  fetchAddressTransactions,
  fetchRecentNetworkTransactions,
} from "@/lib/explorer";
import {
  getActivePersistenceBackend,
  listGroupBillsForAddress,
  listPaymentRequestsForAddress,
  listVerifiedTransactionsForAddress,
} from "@/lib/persistence";
import { normalizeAddress } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rawAddress = request.nextUrl.searchParams.get("address");
  const summaryOnly = request.nextUrl.searchParams.get("summary") === "1";

  let normalizedAddress: string | null = null;
  if (rawAddress) {
    try {
      normalizedAddress = normalizeAddress(rawAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address parameter." },
        { status: 400 }
      );
    }
  }

  if (summaryOnly && normalizedAddress) {
    const [requests, splits] = await Promise.all([
      listPaymentRequestsForAddress(normalizedAddress),
      listGroupBillsForAddress(normalizedAddress),
    ]);
    return NextResponse.json({
      paymentRequestsCount: requests.length,
      groupSplitsCount: splits.length,
      backend: getActivePersistenceBackend(),
    });
  }

  const [
    verifiedTxs,
    paymentRequests,
    groupBills,
    explorerAddressTxs,
    recentNetworkTxs,
  ] = await Promise.all([
    normalizedAddress
      ? listVerifiedTransactionsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listPaymentRequestsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listGroupBillsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? fetchAddressTransactions(normalizedAddress, 20).catch(() => [])
      : Promise.resolve([]),
    fetchRecentNetworkTransactions(15).catch(() => []),
  ]);

  return NextResponse.json({
    verifiedTransactions: verifiedTxs,
    paymentRequests,
    groupBills,
    explorerAddressTransactions: explorerAddressTxs,
    networkTransactions: recentNetworkTxs,
    backend: getActivePersistenceBackend(),
    fetchedAt: new Date().toISOString(),
  });
}
