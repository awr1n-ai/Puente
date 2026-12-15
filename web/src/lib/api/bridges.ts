import { api } from './client';
import type {
  BridgeCreateResponse,
  BridgeGetResponse,
  CreateBridgeInput,
  Bridge,
  RawBridgeRecord,
  BucketInput,
} from '@/types';

function normalise(raw: RawBridgeRecord): Bridge {
  const meta = raw.metadata ?? {};
  const bucketInputs: BucketInput[] = Array.isArray(meta.buckets) ? meta.buckets : [];

  const buckets = bucketInputs.map((b, i) => ({
    id: `${raw.id}-bucket-${i}`,
    name: b.name,
    category: b.category,
    allocated_amount: b.allocated_amount,
    spent_amount: 0,
    remaining_amount: b.allocated_amount,
    rule: b.rule,
    daily_limit: b.daily_limit,
    expiry_date: b.expiry_date,
    local_currency: b.local_currency,
    local_amount: null,
    merchants: b.merchants ?? [],
  }));

  return {
    id: raw.id,
    sender_address: raw.sender_address,
    recipient_address: raw.recipient_address,
    recipient_name: meta.recipient_name ?? null,
    destination_country: meta.destination_country ?? null,
    local_currency: meta.local_currency ?? null,
    asset_code: raw.asset_code,
    amount: raw.amount,
    status: raw.status,
    created_at: raw.created_at,
    expiry_date: meta.expiry_date ?? null,
    buckets,
    metadata: meta,
    source_chain: raw.source_chain,
    destination_chain: raw.destination_chain,
  };
}

export async function createBridge(input: CreateBridgeInput): Promise<Bridge> {
  const res = await api.post<BridgeCreateResponse>('/bridge', input);
  return normalise(res.bridge);
}

export async function getBridge(id: string): Promise<Bridge> {
  const res = await api.get<BridgeGetResponse>(`/bridge/${id}`);
  return normalise(res.bridge);
}
