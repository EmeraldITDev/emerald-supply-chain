/** Backend API URL. Deployments can override it with VITE_API_BASE_URL. */
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'https://scm-api.emeraldcfze.com/api';

/** Backend origin for file URLs whose paths already include `/api`. */
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

/**
 * Realtime WebSocket endpoint (used by src/services/websocket.ts).
 * Set VITE_WS_URL when the WebSocket server is hosted separately; otherwise
 * use the configured API host and the matching secure protocol.
 */
const configuredWsUrl = import.meta.env.VITE_WS_URL?.trim();
const apiUrl = new URL(API_ORIGIN);
apiUrl.protocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
apiUrl.pathname = '/ws';
apiUrl.search = '';
apiUrl.hash = '';
export const WS_URL = configuredWsUrl || apiUrl.toString().replace(/\/$/, '');
