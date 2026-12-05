// One Socket.io connection per signed-in session.
// Server events are translated into cache updates here, in one place, so pages
// stay simple: they read from the cache and automatically re-render.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import { qk } from '../lib/queryKeys';

const SocketContext = createContext({ connected: false, subscribe: () => () => {} });
const LIVE_WINDOW = 60; // readings kept per device for live charts

// event name -> cache entries that become stale (Open/Closed: add a line, not a branch)
const INVALIDATES = {
  new_alert: [qk.alerts.all, qk.stats, qk.inspections.all],
  alert_updated: [qk.alerts.all, qk.stats],
  inspection_started: [qk.inspections.all, qk.stats, qk.devices],
  inspection_completed: [qk.inspections.all, qk.stats, qk.devices, qk.models.evaluation],
  inspection_cancelled: [qk.inspections.all, qk.stats, qk.devices],
  lab_recorded: [qk.inspections.all, qk.models.evaluation, qk.stats],
  device_changed: [qk.devices],
};

export function SocketProvider({ children }) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!token) return undefined;
    const socket = io({ auth: { token }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    Object.entries(INVALIDATES).forEach(([event, keys]) => {
      socket.on(event, () => keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey })));
    });

    socket.on('reading', (r) => {
      queryClient.setQueryData(qk.live(r.device_uid), (prev = []) => [...prev.slice(-(LIVE_WINDOW - 1)), r]);
    });

    socket.on('new_alert', (a) => {
      toast.error(
        `Suspicious item! ${a.severity.toUpperCase()} alert — confidence ${(a.confidence * 100).toFixed(1)}%`,
        { duration: 8000, id: `alert-${a.alert_id}` },
      );
      playBeep();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [token, queryClient]);

  const subscribe = (event, handler) => {
    const s = socketRef.current;
    if (!s) return () => {};
    s.on(event, handler);
    return () => s.off(event, handler);
  };

  return <SocketContext.Provider value={{ connected, subscribe }}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);

// Short two-tone beep without any audio file.
function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.15);
    });
  } catch { /* audio not allowed: the toast is enough */ }
}
