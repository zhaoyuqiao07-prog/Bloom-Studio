import type {
  CreateBouquetPayload,
  CreateBouquetResponse,
  GenerateMessagePayload,
  GenerateMessageResponse,
  SavedBouquet,
} from './types';
import { STATIC_MODE, decodeBouquetToken, encodeBouquetToken } from './selfContained';
import { composeLocalMessage } from './localMessages';

function staticOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'https://bloom-studio.local';
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('Network request failed', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export function createBouquet(payload: CreateBouquetPayload): Promise<CreateBouquetResponse> {
  if (STATIC_MODE) {
    const token = encodeBouquetToken(payload);
    const bouquet = decodeBouquetToken(token, staticOrigin());
    if (!bouquet) return Promise.reject(new ApiError('Unable to encode bouquet', 400));
    return Promise.resolve({ bouquet });
  }
  return request<CreateBouquetResponse>('/api/bouquets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchBouquet(id: string): Promise<SavedBouquet> {
  if (STATIC_MODE) {
    const bouquet = decodeBouquetToken(id, staticOrigin());
    if (!bouquet) throw new ApiError('Bouquet not found', 404);
    return bouquet;
  }
  const data = await request<{ bouquet: SavedBouquet }>(`/api/bouquets/${encodeURIComponent(id)}`);
  return data.bouquet;
}

export function generateMessageApi(payload: GenerateMessagePayload): Promise<GenerateMessageResponse> {
  if (STATIC_MODE) {
    return Promise.resolve({ message: composeLocalMessage(payload), provider: 'local' });
  }
  return request<GenerateMessageResponse>('/api/messages/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
