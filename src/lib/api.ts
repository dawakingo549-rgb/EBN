import { clearToken, loadToken, saveToken } from "./session";

const BASE = process.env.EXPO_PUBLIC_API_URL;
let token: string | null = null;

export type AuthUser = {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  role: string;
};
type AuthResponse = { access_token: string; token_type: string; user: AuthUser };

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      const data = await res.json();
      message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail ?? data);
    } catch {}
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

async function startSession(data: AuthResponse): Promise<AuthUser> {
  token = data.access_token;
  await saveToken(token);
  return data.user;
}

export async function registerUser(input: {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
}) {
  const data = await api<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ phone: "", ...input }),
  });
  return startSession(data);
}

export async function loginUser(email: string, password: string) {
  const data = await api<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return startSession(data);
}

// Call once when the app starts, to keep the user signed in after a refresh.
export async function restoreSession(): Promise<AuthUser | null> {
  const saved = await loadToken();
  if (!saved) return null;
  token = saved;
  try {
    return await api<AuthUser>("/auth/me");
  } catch {
    token = null;
    await clearToken();
    return null;
  }
}

export async function logout() {
  token = null;
  await clearToken();
}