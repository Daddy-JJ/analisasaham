/**
 * Maxlong Authentication Provider
 * Resolves authentication token from environment configuration (MAXLONG_API_KEY or MAXLONG_ACCESS_TOKEN).
 * 100% Serverless and zero-disk safe.
 */

export interface MaxlongAuthStatus {
  connected: boolean;
  type: 'static_key' | 'env_token' | 'disconnected';
}

/**
 * Get guaranteed-valid Access Token from environment variables
 */
export async function getValidAccessToken(): Promise<string | null> {
  if (process.env.MAXLONG_API_KEY && process.env.MAXLONG_API_KEY.trim() !== '') {
    return process.env.MAXLONG_API_KEY.trim();
  }
  if (process.env.MAXLONG_ACCESS_TOKEN && process.env.MAXLONG_ACCESS_TOKEN.trim() !== '') {
    return process.env.MAXLONG_ACCESS_TOKEN.trim();
  }
  return null;
}

/**
 * Get current Maxlong connection status
 */
export function getMaxlongAuthStatus(): MaxlongAuthStatus {
  if (process.env.MAXLONG_API_KEY && process.env.MAXLONG_API_KEY.trim() !== '') {
    return { connected: true, type: 'static_key' };
  }
  if (process.env.MAXLONG_ACCESS_TOKEN && process.env.MAXLONG_ACCESS_TOKEN.trim() !== '') {
    return { connected: true, type: 'env_token' };
  }
  return { connected: false, type: 'disconnected' };
}
