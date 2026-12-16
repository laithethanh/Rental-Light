import type { ContractSummary } from "@repo/types";
import { contractApi } from "./lease-api";

export const AGGREGATE_CONTRACT_THRESHOLD = 30;
const CONCURRENCY = 5;

export interface ContractFanoutEntry<T> {
  contract: ContractSummary;
  data: T;
}

export interface ContractFanoutResult<T> {
  tooMany: boolean;
  total: number;
  entries: ContractFanoutEntry<T>[];
  failed: number;
}

export async function fanoutHouseContracts<T>(
  houseId: number,
  fetchForContract: (contract: ContractSummary) => Promise<T>,
  include: (data: T) => boolean = () => true,
): Promise<ContractFanoutResult<T>> {
  const firstPage = await contractApi.listMine({
    houseId,
    page: 1,
    limit: AGGREGATE_CONTRACT_THRESHOLD + 1,
  });
  const total = firstPage.pagination?.total ?? firstPage.data.length;

  if (total > AGGREGATE_CONTRACT_THRESHOLD) {
    return { tooMany: true, total, entries: [], failed: 0 };
  }

  const contracts = firstPage.data.slice(0, AGGREGATE_CONTRACT_THRESHOLD);
  const results: Array<ContractFanoutEntry<T> | { failed: true } | { skipped: true }> =
    new Array(contracts.length);
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < contracts.length) {
      const index = cursor;
      cursor += 1;
      const contract = contracts[index];
      if (contract === undefined) continue;
      try {
        const data = await fetchForContract(contract);
        results[index] = include(data) ? { contract, data } : { skipped: true };
      } catch {
        results[index] = { failed: true };
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, contracts.length) }, () =>
      worker(),
    ),
  );

  const entries: ContractFanoutEntry<T>[] = [];
  let failed = 0;
  for (const result of results) {
    if (result === undefined) continue;
    if ("failed" in result) {
      failed += 1;
    } else if ("contract" in result) {
      entries.push(result);
    }
  }

  return { tooMany: false, total, entries, failed };
}
