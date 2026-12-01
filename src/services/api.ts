import type {
  FamilyGroup,
  FamilyMessage,
  Medicine,
  Order,
  PublicUser,
  UserRole,
} from '../types';

export interface AuthResponse {
  token: string;
  user: PublicUser;
  family: FamilyGroup | null;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, { ...options, headers });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error.trim().length > 0
        ? payload.error
        : 'Không thể kết nối máy chủ. Vui lòng thử lại.';
    throw new Error(message);
  }

  return payload as T;
}

export const api = {
  register(email: string, password: string, role: UserRole, displayName?: string) {
    return requestJson<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, role, displayName }),
    });
  },

  login(email: string, password: string) {
    return requestJson<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  logout(token: string) {
    return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token);
  },

  createFamily(token: string) {
    return requestJson<{ user: PublicUser; family: FamilyGroup }>(
      '/api/family/create',
      { method: 'POST' },
      token,
    );
  },

  joinFamily(token: string, code: string) {
    return requestJson<{ user: PublicUser; family: FamilyGroup }>(
      '/api/family/join',
      { method: 'POST', body: JSON.stringify({ code }) },
      token,
    );
  },

  getFamily(token: string) {
    return requestJson<{ family: FamilyGroup | null }>('/api/family', { method: 'GET' }, token);
  },

  getMedicines() {
    return requestJson<{ medicines: Medicine[] }>('/api/medicines', { method: 'GET' });
  },

  getOrders(token: string) {
    return requestJson<{ orders: Order[] }>('/api/orders', { method: 'GET' }, token);
  },

  createOrder(token: string, items: Array<{ medicineId: string; quantity: number }>) {
    return requestJson<{ order: Order; notificationMessage: FamilyMessage }>(
      '/api/orders',
      {
        method: 'POST',
        body: JSON.stringify({ items }),
      },
      token,
    );
  },

  decideOrder(
    token: string,
    orderId: string,
    decision: 'approved' | 'rejected',
    reason?: string,
  ) {
    return requestJson<{ order: Order; notificationMessage: FamilyMessage }>(
      `/api/orders/${encodeURIComponent(orderId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, reason }),
      },
      token,
    );
  },

  getFamilyMessages(token: string) {
    return requestJson<{ messages: FamilyMessage[] }>(
      '/api/chat/family',
      { method: 'GET' },
      token,
    );
  },

  sendFamilyMessage(token: string, text: string) {
    return requestJson<{ message: FamilyMessage }>(
      '/api/chat/family',
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      },
      token,
    );
  },

  sendAiChat(
    token: string,
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  ) {
    return requestJson<{ reply: string; matchedProduct: Medicine | null }>(
      '/api/chat',
      {
        method: 'POST',
        body: JSON.stringify({ messages }),
      },
      token,
    );
  },
};
