export type User = { id: string; email: string };
let currentUser: User | null = null;
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...options, credentials: 'same-origin', headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Request failed.'), { status: response.status });
  return result as T;
}
export async function loadSession(): Promise<User | null> {
  try { const { user } = await apiRequest<{user:User}>('/api/auth/session'); currentUser=user;return user; }
  catch(error) { currentUser=null;if((error as {status?:number}).status===401)return null;throw error; }
}
export async function signIn(email: string, password: string, signup = false) {
  const result=await apiRequest<{user:User}>(signup?'/api/auth/signup':'/api/auth/login',{method:'POST',body:JSON.stringify({email,password})});
  currentUser=result.user;
  // Discard the old prototype's browser-only login flags.
  localStorage.removeItem('faceless-auth');localStorage.removeItem('faceless-email');
  return currentUser;
}
export async function signOut() { await apiRequest('/api/auth/logout',{method:'POST',body:'{}'});currentUser=null; }
export function getEmail() { return currentUser?.email || null; }
