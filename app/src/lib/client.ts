import { ApiError, Inspection, Report, Sample, type DecisionInput, type Produce } from '@verifresh/shared';
import { File as LocalFile } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { z } from 'zod';

/** Empty on the hosted web app, where the API shares its address. Set it for phones and local development. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

const TOKEN_KEY = 'verifresh_workspace';

const storage = Platform.OS === 'web'
  ? {
      get: async () => localStorage.getItem(TOKEN_KEY),
      set: async (value: string) => localStorage.setItem(TOKEN_KEY, value),
      clear: async () => localStorage.removeItem(TOKEN_KEY),
    }
  : {
      get: () => SecureStore.getItemAsync(TOKEN_KEY),
      set: (value: string) => SecureStore.setItemAsync(TOKEN_KEY, value),
      clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
    };

export class RequestError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function request<T extends z.ZodType>(schema: T, path: string, init?: RequestInit): Promise<z.output<T>> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new RequestError('offline', 'We could not reach VeriFresh. Check your connection and try again.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = ApiError.safeParse(body);
    throw failure.success
      ? new RequestError(failure.data.error.code, failure.data.error.message)
      : new RequestError('internal', 'Something went wrong on our side. Try again.');
  }
  return schema.parse(body);
}

let pendingToken: Promise<string> | null = null;

/** Shared promise, so screens loading together don't each create a workspace. */
function workspaceToken(): Promise<string> {
  pendingToken ??= (async () => {
    const saved = await storage.get();
    if (saved) return saved;
    const { token } = await request(z.object({ token: z.string() }), '/api/workspaces', { method: 'POST' });
    await storage.set(token);
    return token;
  })().catch((error: unknown) => {
    pendingToken = null;
    throw error;
  });
  return pendingToken;
}

async function authorized<T extends z.ZodType>(schema: T, path: string, init: RequestInit = {}): Promise<z.output<T>> {
  const send = async () =>
    request(schema, path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await workspaceToken()}` } });
  try {
    return await send();
  } catch (error) {
    if (!(error instanceof RequestError) || error.code !== 'unknown_workspace') throw error;
    // The server no longer knows this device, for example after a database reset. Start fresh once.
    await storage.clear();
    pendingToken = null;
    return send();
  }
}

const OneInspection = z.object({ inspection: Inspection });

export const api = {
  samples: async () => (await request(z.object({ samples: z.array(Sample) }), '/api/samples')).samples,

  inspections: async () => (await authorized(z.object({ inspections: z.array(Inspection) }), '/api/inspections')).inspections,

  inspection: async (id: string) => (await authorized(OneInspection, `/api/inspections/${id}`)).inspection,

  report: (id: string, fingerprint?: string) =>
    request(Report, `/api/reports/${id}${fingerprint ? `?f=${encodeURIComponent(fingerprint)}` : ''}`),

  async submit(input: { supplier: string; lot: string; produce: Produce } & ({ sampleId: string } | { photo: ImagePickerAsset })) {
    const form = new FormData();
    form.append('supplier', input.supplier);
    form.append('lot', input.lot);
    form.append('produce', input.produce);
    if ('sampleId' in input) form.append('sampleId', input.sampleId);
    else form.append('photo', input.photo.file ?? (new LocalFile(input.photo.uri) as unknown as Blob));
    return (await authorized(OneInspection, '/api/inspections', { method: 'POST', body: form })).inspection;
  },

  async decide(id: string, input: DecisionInput) {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) };
    return (await authorized(OneInspection, `/api/inspections/${id}/decision`, init)).inspection;
  },
};

export const photoUrl = (id: string) => `${API_URL}/api/photos/${id}`;
export const samplePhotoUrl = (id: string) => `${API_URL}/api/samples/${id}/photo`;

export function reportPath({ id, fingerprint }: Inspection) {
  return `/r/${id}?f=${fingerprint}` as const;
}

export function reportUrl(inspection: Inspection) {
  const origin = API_URL || (Platform.OS === 'web' ? window.location.origin : '');
  return `${origin}${reportPath(inspection)}`;
}
