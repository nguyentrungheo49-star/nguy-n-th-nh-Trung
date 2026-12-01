import { useEffect, useRef } from 'react';
import type { FamilyGroup, FamilyMessage, Order, WsServerEvent } from '../types';

interface UseFamilyRealtimeParams {
  token: string | null;
  familyCode: string | null;
  onOrderCreated: (order: Order) => void;
  onOrderUpdated: (order: Order) => void;
  onChatMessage: (message: FamilyMessage) => void;
  onFamilyUpdated: (family: FamilyGroup) => void;
  onSyncNeeded: () => void;
}

export function useFamilyRealtime({
  token,
  familyCode,
  onOrderCreated,
  onOrderUpdated,
  onChatMessage,
  onFamilyUpdated,
  onSyncNeeded,
}: UseFamilyRealtimeParams): void {
  const callbacksRef = useRef({
    onOrderCreated,
    onOrderUpdated,
    onChatMessage,
    onFamilyUpdated,
    onSyncNeeded,
  });

  useEffect(() => {
    callbacksRef.current = {
      onOrderCreated,
      onOrderUpdated,
      onChatMessage,
      onFamilyUpdated,
      onSyncNeeded,
    };
  }, [onOrderCreated, onOrderUpdated, onChatMessage, onFamilyUpdated, onSyncNeeded]);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let activeSocket: WebSocket | null = null;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const socket = new WebSocket(wsUrl);
      activeSocket = socket;

      socket.addEventListener('open', () => {
        if (cancelled) {
          socket.close();
          return;
        }
        attempt = 0;
        socket.send(JSON.stringify({ type: 'auth', token }));
      });

      socket.addEventListener('message', (event) => {
        try {
          const data = JSON.parse(String(event.data)) as WsServerEvent;
          switch (data.type) {
            case 'auth:ok':
              callbacksRef.current.onSyncNeeded();
              break;
            case 'order:created':
              callbacksRef.current.onOrderCreated(data.order);
              break;
            case 'order:updated':
              callbacksRef.current.onOrderUpdated(data.order);
              break;
            case 'chat:message':
              callbacksRef.current.onChatMessage(data.message);
              break;
            case 'family:updated':
              callbacksRef.current.onFamilyUpdated(data.family);
              break;
            default:
              break;
          }
        } catch {
          // Ignore malformed server message
        }
      });

      socket.addEventListener('close', () => {
        if (cancelled) return;
        attempt += 1;
        const delayMs = Math.min(8000, 1000 * Math.pow(1.6, attempt - 1));
        reconnectTimer = setTimeout(connect, delayMs);
      });

      socket.addEventListener('error', () => {
        // Close handler manages reconnect
      });
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
        activeSocket.close();
      }
    };
  }, [token, familyCode]);
}
