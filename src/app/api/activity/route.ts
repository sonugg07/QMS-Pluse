import { NextRequest, NextResponse } from "next/server";
import {
  fetchAddressTransactions,
  fetchRecentNetworkTransactions,
} from "@/lib/explorer";
import {
  getActivePersistenceBackend,
  listEncryptedMemosForAddress,
  listGovernanceActivityForAddress,
  listGroupBillsForAddress,
  listPaymentRequestsForAddress,
  listPrivateInvoicesForAddress,
  listStrategyRecordsForAddress,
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
    const [invoices, strategies, governance] = await Promise.all([
      listPrivateInvoicesForAddress(normalizedAddress),
      listStrategyRecordsForAddress(normalizedAddress),
      listGovernanceActivityForAddress(normalizedAddress),
    ]);
    return NextResponse.json({
      privateInvoicesCount: invoices.length,
      strategiesCount: strategies.length,
      governanceCount: governance.length,
      backend: getActivePersistenceBackend(),
    });
  }

  const [
    verifiedTxs,
    privateInvoices,
    encryptedMemos,
    strategyRecords,
    governanceActivity,
    legacyPaymentRequests,
    legacyGroupBills,
    explorerAddressTxs,
    recentNetworkTxs,
  ] = await Promise.all([
    normalizedAddress
      ? listVerifiedTransactionsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listPrivateInvoicesForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listEncryptedMemosForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listStrategyRecordsForAddress(normalizedAddress)
      : Promise.resolve([]),
    normalizedAddress
      ? listGovernanceActivityForAddress(normalizedAddress)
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
    privateInvoices,
    encryptedMemosCount: encryptedMemos.length,
    strategyRecords,
    governanceActivity,
    // Read-only preservation of historical records (never shown as active creation features)
    legacyPaymentRequests,
    legacyGroupBills,
    explorerAddressTransactions: explorerAddressTxs,
    networkTransactions: recentNetworkTxs,
    backend: getActivePersistenceBackend(),
    fetchedAt: new Date().toISOString(),
  });
}
