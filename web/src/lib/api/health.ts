import { api } from './client';

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
}

export async function checkHealth(): Promise<HealthResponse> {
  return api.get<HealthResponse>('/health');
}
