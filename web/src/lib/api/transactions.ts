import { api } from './client';
import type { Transaction } from '@/types';

interface TransactionsResponse {
  ok: boolean;
  transactions: Transaction[];
}

export async function getTransactions(limit = 50): Promise<Transaction[]> {
  const res = await api.get<TransactionsResponse>(`/transactions?limit=${limit}`);
  return res.transactions ?? [];
}
