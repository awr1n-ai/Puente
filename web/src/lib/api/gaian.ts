import { api } from './client';
import type { GaianQuote, GaianOrder } from '@/types';

interface QuoteRequest {
  amount: number;
  currency: string;
  asset_code?: string;
  recipient_address?: string | null;
}

interface QuoteResponse {
  ok: boolean;
  source: string;
  quote: GaianQuote;
}

interface OrderRequest {
  quote_id?: string | null;
  amount: number;
  currency: string;
  asset_code?: string;
  recipient_address?: string | null;
}

interface OrderResponse {
  ok: boolean;
  source: string;
  order: GaianOrder;
}

export async function requestQuote(req: QuoteRequest): Promise<QuoteResponse> {
  return api.post<QuoteResponse>('/gaian/quote', req);
}

export async function createOrder(req: OrderRequest): Promise<OrderResponse> {
  return api.post<OrderResponse>('/gaian/order', req);
}
