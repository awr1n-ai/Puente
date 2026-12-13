import { api } from './client';

export interface EscrowRole {
  approver: string;
  serviceProvider: string;
  platformAddress: string;
  releaseSigner: string;
  disputeResolver: string;
}

export interface EscrowMilestoneInput {
  description: string;
  amount: number;
  receiver: string;
}

export interface CreateEscrowInput {
  signer: string;
  engagementId: string;
  title: string;
  description: string;
  roles: EscrowRole;
  platformFee: number;
  milestones: EscrowMilestoneInput[];
  trustline: { address: string; symbol: string };
}

export interface EscrowCreateResponse {
  ok: boolean;
  escrow?: unknown;
  data?: unknown;
  sendResult?: unknown;
  dbError?: unknown;
}

export async function createEscrow(input: CreateEscrowInput): Promise<EscrowCreateResponse> {
  return api.post<EscrowCreateResponse>('/escrow', input);
}

export async function getEscrowHealth(): Promise<{ ok: boolean; service: string }> {
  return api.get('/escrow/health');
}
