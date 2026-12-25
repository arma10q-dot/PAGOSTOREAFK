import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  generateAccessCode,
  handleFirestoreError,
  normalizeAccessCode,
  OperationType,
} from '../firebase';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  accessCode?: string;
  role: 'user' | 'admin';
  active: boolean;
  expiresAtMs: number;
  totalQueries: number;
  blocked?: boolean;
  activeDeviceId?: string;
  activeDeviceLabel?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PlayerQueryRecord {
  id: string;
  ownerId: string;
  playerId: string;
  nickname: string;
  server: string;
  createdAt?: Timestamp | null;
}

export interface DeviceRecord {
  ownerId: string;
  deviceId: string;
  label: string;
  platform: string;
  screen: string;
  timezone: string;
  blocked: boolean;
  firstSeenAt?: Timestamp | null;
  lastSeenAt?: Timestamp | null;
}

type DurationUnit = 's' | 'm' | 'h' | 'd';

const MIN_DURATION_MS = 1000;
const MAX_DURATION_MS = 365 * 24 * 60 * 60 * 1000;

const UNIT_MS: Record<DurationUnit, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const UNIT_LABELS: Record<DurationUnit, string> = {
  s: 'seg',
  m: 'min',
  h: 'h',
  d: 'días',
};

const UNIT_FULL_LABELS: Record<DurationUnit, (n: number) => string> = {
  s: (n) => (n === 1 ? '1 Segundo' : `${n} Segundos`),
  m: (n) => (n === 1 ? '1 Minuto' : `${n} Minutos`),
  h: (n) => (n === 1 ? '1 Hora' : `${n} Horas`),
  d: (n) => (n === 1 ? '1 Día' : `${n} Días`),
};

function parseDurationMs(
  amountRaw: string,
  unit: DurationUnit
): { ms: number; label: string; fullLabel: string } | null {
  const cleaned = amountRaw.replace(/\D/g, '');
  if (!cleaned) return null;
  const amount = parseInt(cleaned, 10);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const ms = amount * UNIT_MS[unit];
  if (ms < MIN_DURATION_MS || ms > MAX_DURATION_MS) return null;
  return { ms, label: `${amount} ${UNIT_LABELS[unit]}`, fullLabel: UNIT_FULL_LABELS[unit](amount) };
}

function presetToFullLabel(presetLabel: string): string {
  const clean = presetLabel.replace('+', '');
  const match = /^(\d+)([smhd])$/.exec(clean);
  if (!match) return clean;
  const amount = parseInt(match[1], 10);
  const unit = match[2] as DurationUnit;
  return UNIT_FULL_LABELS[unit](amount);
}

interface AccountAccessModalProps {
  open: boolean;
  onClose: () => void;
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  localDeviceLabel?: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  authError: string | null;
}

function formatRemaining(msLeft: number): string {
  if (msLeft <= 0) return '0s';
  const totalSec = Math.floor(msLeft / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h ${mins}m ${secs}s`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatRemainingCompact(msLeft: number): string {
  if (msLeft <= 0) return '0m';
  const totalSec = Math.floor(msLeft / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatSessionDuration(msElapsed: number): string {
  const totalMin = Math.max(0, Math.floor(msElapsed / 60000));
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function formatClockHHMM(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '--:--';
  }
}

function formatExactDateTime12h(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  let hh = date.getHours();
  const ampm = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  const hhStr = String(hh).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const sec = String(date.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hhStr}:${min}:${sec} ${ampm}`;
}

function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return 'Reciente';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return date.toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Reciente';
  }
}

function computeVipRefNumber(uid: string, expiresAtMs: number): string {
  const seed = `${uid}-${expiresAtMs}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 90000;
  }
  return String(10000 + Math.abs(hash));
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
}

// Mon=0 .. Sun=6
function getWeekdayIndex(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 6 : day - 1;
}

const WEEKLY_STORAGE_KEY = 'crxz_weekly_usage_v1';
const SESSION_START_KEY = 'crxz_session_start_ms';
const PLAN_TOTAL_STORAGE_KEY = 'crxz_plan_total_ms_v1';
const DAY_MINUTES = 24 * 60;

function readCachedPlanTotalMs(uid: string, expiresAtMs: number): number {
  if (!uid || !expiresAtMs) return 0;
  try {
    const raw = localStorage.getItem(PLAN_TOTAL_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, number>;
    const val = Number(parsed[`${uid}_${expiresAtMs}`]);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function writeCachedPlanTotalMs(uid: string, expiresAtMs: number, totalMs: number): void {
  if (!uid || !expiresAtMs || totalMs <= 0) return;
  try {
    const raw = localStorage.getItem(PLAN_TOTAL_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const key = `${uid}_${expiresAtMs}`;
    if (!parsed[key] || totalMs > parsed[key]) {
      parsed[key] = Math.floor(totalMs);
      localStorage.setItem(PLAN_TOTAL_STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}

function readOrInitSessionStart(): number {
  try {
    const raw = sessionStorage.getItem(SESSION_START_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const now = Date.now();
    sessionStorage.setItem(SESSION_START_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

function readWeeklyMinutes(): number[] {
  const weekKey = getIsoWeekKey(new Date());
  try {
    const raw = localStorage.getItem(WEEKLY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { week?: string; days?: number[] };
      if (parsed.week === weekKey && Array.isArray(parsed.days) && parsed.days.length === 7) {
        return parsed.days.map((n) => (Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [0, 0, 0, 0, 0, 0, 0];
}

function buildVipActivationMessage(params: {
  userName: string;
  siteId: string;
  email: string;
  planDuration: string;
  activatedAt: Date;
  expiresAtMs: number;
}): string {
  const activatedStr = formatExactDateTime12h(params.activatedAt);
  const expiryStr = formatExactDateTime12h(new Date(params.expiresAtMs));
  return [
    '🌟 VIP MEMBERSHIP ACTIVATED 🌟',
    '━━━━━━━━━━━━━━━━━━━━',
    `👤 User Name: ${params.userName}`,
    `🆔 Site ID: ${params.siteId}`,
    `📧 Email: ${params.email}`,
    `👑 Plan Duration: ${params.planDuration}`,
    `📅 Activated On: ${activatedStr}`,
    `⏳ Valid Until (Expiry): ${expiryStr}`,
    '⚡ Status: ACTIVE & UNLOCKED 🟢',
    '👑 Administrador : programer crxz👑',
  ].join('\n');
}

function getStatusInfo(profile: UserProfile | null, nowMs: number, isProfileAdmin: boolean) {
  if (isProfileAdmin) {
    return {
      label: 'Desarrollador activo',
      tone: 'text-[#6ee7b7] border-[#10b981]/40 bg-[#10b981]/10',
      isActive: true,
    };
  }
  if (profile?.blocked) {
    return {
      label: 'Bloqueado',
      tone: 'text-[#fca5a5] border-[#e4372e]/60 bg-[#e4372e]/20',
      isActive: false,
    };
  }
  if (!profile || (!profile.active && profile.expiresAtMs <= 0)) {
    return {
      label: 'Sin tiempo activo',
      tone: 'text-[#a8a8b3] border-[#3f3f4e] bg-[#1e1e26]',
      isActive: false,
    };
  }
  if (profile.active && profile.expiresAtMs > nowMs) {
    return {
      label: 'VIP Activo',
      tone: 'text-[#4ade80] border-[#10b981]/40 bg-[#10b981]/12',
      isActive: true,
    };
  }
  return {
    label: 'Expirado',
    tone: 'text-[#fca5a5] border-[#e4372e]/40 bg-[#e4372e]/10',
    isActive: false,
  };
}

const WEEK_DAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function AccountAccessModal({
  open,
  onClose,
  authReady,
  user,
  profile,
  isAdmin,
  localDeviceLabel,
  onSignIn,
  onSignOut,
  authError,
}: AccountAccessModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [signingIn, setSigningIn] = useState(false);

  const [ownQueries, setOwnQueries] = useState<PlayerQueryRecord[]>([]);
  const [ownQueriesLoading, setOwnQueriesLoading] = useState(false);

  const [userTab, setUserTab] = useState<'historial' | 'bienestar'>('historial');
  const [sessionStartMs] = useState<number>(() => readOrInitSessionStart());
  const [weeklyMinutes, setWeeklyMinutes] = useState<number[]>(() => readWeeklyMinutes());

  const [adminTab, setAdminTab] = useState<'usuarios' | 'historial' | 'bienestar'>('usuarios');
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [actionBusyUid, setActionBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmCleanupInactive, setConfirmCleanupInactive] = useState(false);
  const [cleaningInactive, setCleaningInactive] = useState(false);
  const [customAmountByUid, setCustomAmountByUid] = useState<Record<string, string>>({});
  const [customUnitByUid, setCustomUnitByUid] = useState<Record<string, DurationUnit>>({});

  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [userQueriesMap, setUserQueriesMap] = useState<Record<string, PlayerQueryRecord[]>>({});
  const [userQueriesLoadingUid, setUserQueriesLoadingUid] = useState<string | null>(null);

  const [expandedDevicesUid, setExpandedDevicesUid] = useState<string | null>(null);
  const [userDevicesMap, setUserDevicesMap] = useState<Record<string, DeviceRecord[]>>({});
  const [userDevicesLoadingUid, setUserDevicesLoadingUid] = useState<string | null>(null);
  const [userOnlineMap, setUserOnlineMap] = useState<Record<string, boolean>>({});

  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);
  const [activationReceipt, setActivationReceipt] = useState<string | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const [codeInput, setCodeInput] = useState('');
  const [codeAmount, setCodeAmount] = useState('24');
  const [codeUnit, setCodeUnit] = useState<DurationUnit>('h');
  const [activatingByCode, setActivatingByCode] = useState(false);
  const [copiedOwnCode, setCopiedOwnCode] = useState(false);

  // Track real weekly minutes while page is active
  useEffect(() => {
    const tick = () => {
      const idx = getWeekdayIndex(new Date());
      const weekKey = getIsoWeekKey(new Date());
      setWeeklyMinutes((prev) => {
        const next = [...prev];
        next[idx] = (next[idx] || 0) + 1;
        try {
          localStorage.setItem(WEEKLY_STORAGE_KEY, JSON.stringify({ week: weekKey, days: next }));
        } catch {
          // ignore
        }
        return next;
      });
    };
    const timer = window.setInterval(tick, 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [open]);

  const loadQueriesForUser = async (targetUid: string): Promise<PlayerQueryRecord[]> => {
    const path = `users/${targetUid}/queries`;
    try {
      const q = query(
        collection(db, 'users', targetUid, 'queries'),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data() as Omit<PlayerQueryRecord, 'id'>;
        return {
          id: d.id,
          ownerId: data.ownerId,
          playerId: data.playerId,
          nickname: data.nickname,
          server: data.server,
          createdAt: data.createdAt,
        };
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged structured error above
      }
      throw err;
    }
  };

  const loadDevicesForUser = async (targetUid: string): Promise<DeviceRecord[]> => {
    const path = `users/${targetUid}/devices`;
    try {
      const q = query(
        collection(db, 'users', targetUid, 'devices'),
        orderBy('lastSeenAt', 'desc'),
        limit(20)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as DeviceRecord);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged structured error above
      }
      throw err;
    }
  };

  const refreshOwnQueries = async () => {
    if (!user) return;
    setOwnQueriesLoading(true);
    setPanelError(null);
    try {
      const items = await loadQueriesForUser(user.uid);
      setOwnQueries(items);
    } catch {
      setPanelError('No se pudo cargar tu historial de consultas.');
    } finally {
      setOwnQueriesLoading(false);
    }
  };

  const refreshUsersOnlineStatus = async (list: UserProfile[]) => {
    if (!isAdmin || list.length === 0) return;
    const now = Date.now();
    const ONLINE_WINDOW_MS = 90000;
    const entries = await Promise.allSettled(
      list.map(async (u) => {
        if (user && u.uid === user.uid) {
          return [u.uid, true] as const;
        }
        const q = query(
          collection(db, 'users', u.uid, 'devices'),
          orderBy('lastSeenAt', 'desc'),
          limit(1)
        );
        const snap = await getDocs(q);
        if (snap.empty) {
          return [u.uid, false] as const;
        }
        const dev = snap.docs[0].data() as DeviceRecord;
        const lastSeenMs =
          dev.lastSeenAt && typeof dev.lastSeenAt.toMillis === 'function'
            ? dev.lastSeenAt.toMillis()
            : dev.lastSeenAt && typeof dev.lastSeenAt.toDate === 'function'
              ? dev.lastSeenAt.toDate().getTime()
              : 0;
        return [u.uid, lastSeenMs > 0 && now - lastSeenMs <= ONLINE_WINDOW_MS] as const;
      })
    );
    setUserOnlineMap((prev) => {
      const next = { ...prev };
      for (const result of entries) {
        if (result.status === 'fulfilled') {
          const [uid, online] = result.value;
          next[uid] = online;
        }
      }
      return next;
    });
  };

  const refreshUsersList = async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    setPanelError(null);
    try {
      const q = query(collection(db, 'users'), limit(50));
      const snap = await getDocs(q);
      const list: UserProfile[] = snap.docs.map((d) => d.data() as UserProfile);
      list.sort((a, b) => {
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return (a.email || '').localeCompare(b.email || '');
      });
      setUsersList(list);
      void refreshUsersOnlineStatus(list);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'users');
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo cargar la lista de usuarios.');
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !user) return;
    setPanelError(null);
    if (isAdmin) {
      void refreshUsersList();
      if (adminTab === 'historial') {
        void refreshOwnQueries();
      }
    } else {
      void refreshOwnQueries();
    }
  }, [open, user?.uid, isAdmin, adminTab]);

  useEffect(() => {
    if (!open || !isAdmin || adminTab !== 'usuarios' || usersList.length === 0) return;
    const timer = window.setInterval(() => {
      void refreshUsersOnlineStatus(usersList);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [open, isAdmin, adminTab, usersList]);

  const ownAccessCode = user ? profile?.accessCode || generateAccessCode(user.uid) : '';
  const todayIdx = useMemo(() => getWeekdayIndex(new Date(nowMs)), [nowMs]);
  const sessionElapsedMs = Math.max(0, nowMs - sessionStartMs);
  const todayTotalMinutes = Math.max(
    weeklyMinutes[todayIdx] || 0,
    Math.floor(sessionElapsedMs / 60000)
  );

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setPanelError(null);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyReceipt = async (text?: string) => {
    const content = text ?? activationReceipt;
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleAddDuration = async (
    target: UserProfile,
    addMs: number,
    label?: string,
    fullLabel?: string
  ) => {
    if (!isAdmin || actionBusyUid) return;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    const nowDate = new Date();
    const baseMs =
      target.active && target.expiresAtMs > nowDate.getTime()
        ? target.expiresAtMs
        : nowDate.getTime();
    const cappedMs = Math.min(addMs, MAX_DURATION_MS);
    const nextExpiresAtMs = Math.floor(baseMs + cappedMs);
    const targetCode = target.accessCode || generateAccessCode(target.uid);
    const path = `users/${target.uid}`;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        active: true,
        expiresAtMs: nextExpiresAtMs,
        updatedAt: serverTimestamp(),
      });
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === target.uid ? { ...u, active: true, expiresAtMs: nextExpiresAtMs } : u
        )
      );
      const durationText = fullLabel || (label ? presetToFullLabel(label) : formatRemaining(cappedMs));
      const msg = buildVipActivationMessage({
        userName: target.displayName || 'Usuario',
        siteId: targetCode,
        email: target.email,
        planDuration: durationText,
        activatedAt: nowDate,
        expiresAtMs: nextExpiresAtMs,
      });
      setActivationReceipt(msg);
      setCopiedReceipt(false);
      if (label) {
        setPanelSuccess(`Se añadieron ${label} a ${target.email}.`);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo actualizar el tiempo del usuario.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const handleAddCustomDuration = async (target: UserProfile) => {
    const unit = customUnitByUid[target.uid] || 'm';
    const raw = customAmountByUid[target.uid] || '';
    const parsed = parseDurationMs(raw, unit);
    if (!parsed) {
      setPanelSuccess(null);
      setPanelError('Ingresa un tiempo válido entre 1 segundo y 365 días.');
      return;
    }
    await handleAddDuration(target, parsed.ms, parsed.label, parsed.fullLabel);
    setCustomAmountByUid((prev) => ({ ...prev, [target.uid]: '' }));
  };

  const handleActivateByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || activatingByCode) return;

    const normalized = normalizeAccessCode(codeInput);
    if (!/^CRXZ-[A-Z0-9]{6}$/.test(normalized)) {
      setPanelSuccess(null);
      setPanelError('Ingresa un código válido (ej: CRXZ-A7K29M o sus 6 caracteres).');
      return;
    }

    const parsed = parseDurationMs(codeAmount, codeUnit);
    if (!parsed) {
      setPanelSuccess(null);
      setPanelError('Ingresa un tiempo válido entre 1 segundo y 365 días.');
      return;
    }

    setActivatingByCode(true);
    setPanelError(null);
    setPanelSuccess(null);

    try {
      let currentList = usersList;
      let target = currentList.find(
        (u) => (u.accessCode || generateAccessCode(u.uid)) === normalized
      );

      if (!target) {
        const snap = await getDocs(query(collection(db, 'users'), limit(50)));
        currentList = snap.docs.map((d) => d.data() as UserProfile);
        currentList.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return (a.email || '').localeCompare(b.email || '');
        });
        setUsersList(currentList);
        target = currentList.find(
          (u) => (u.accessCode || generateAccessCode(u.uid)) === normalized
        );
      }

      if (!target) {
        setPanelError(`No se encontró ninguna cuenta con el código ${normalized}.`);
        return;
      }

      if (target.role === 'admin') {
        setPanelSuccess(`La cuenta ${target.email} ya es desarrollador con acceso ilimitado.`);
        setCodeInput('');
        return;
      }

      const nowDate = new Date();
      const baseMs =
        target.active && target.expiresAtMs > nowDate.getTime()
          ? target.expiresAtMs
          : nowDate.getTime();
      const nextExpiresAtMs = Math.floor(baseMs + parsed.ms);
      const patch: Record<string, unknown> = {
        active: true,
        expiresAtMs: nextExpiresAtMs,
        updatedAt: serverTimestamp(),
      };
      if (!target.accessCode) {
        patch.accessCode = normalized;
      }

      await updateDoc(doc(db, 'users', target.uid), patch);
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === target!.uid
            ? { ...u, active: true, expiresAtMs: nextExpiresAtMs, accessCode: normalized }
            : u
        )
      );
      const msg = buildVipActivationMessage({
        userName: target.displayName || 'Usuario',
        siteId: normalized,
        email: target.email,
        planDuration: parsed.fullLabel,
        activatedAt: nowDate,
        expiresAtMs: nextExpiresAtMs,
      });
      setActivationReceipt(msg);
      setCopiedReceipt(false);
      setCodeInput('');
      setPanelSuccess(`Activado ${target.email} (${normalized}) por ${parsed.label}.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'users');
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo activar la cuenta con ese código.');
    } finally {
      setActivatingByCode(false);
    }
  };

  const handleDeactivateUser = async (target: UserProfile) => {
    if (!isAdmin || actionBusyUid) return;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    const path = `users/${target.uid}`;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        active: false,
        expiresAtMs: 0,
        updatedAt: serverTimestamp(),
      });
      setUsersList((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, active: false, expiresAtMs: 0 } : u))
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo desactivar al usuario.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const handleToggleBlockAccount = async (target: UserProfile) => {
    if (!isAdmin || actionBusyUid) return;
    const nextBlocked = !target.blocked;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    const path = `users/${target.uid}`;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        blocked: nextBlocked,
        updatedAt: serverTimestamp(),
      });
      setUsersList((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, blocked: nextBlocked } : u))
      );
      setPanelSuccess(
        nextBlocked
          ? `Cuenta ${target.email} bloqueada.`
          : `Cuenta ${target.email} desbloqueada.`
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo cambiar el estado de bloqueo de la cuenta.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const deleteUserCompletely = async (targetUid: string) => {
    try {
      const qSnap = await getDocs(query(collection(db, 'users', targetUid, 'queries'), limit(50)));
      await Promise.allSettled(qSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch {
      // Proceed to delete user doc even if subcollection read/delete fails
    }
    try {
      const dSnap = await getDocs(query(collection(db, 'users', targetUid, 'devices'), limit(20)));
      await Promise.allSettled(dSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch {
      // Proceed to delete user doc even if subcollection read/delete fails
    }
    await deleteDoc(doc(db, 'users', targetUid));
  };

  const handleDeleteUser = async (target: UserProfile) => {
    if (!isAdmin || actionBusyUid || target.role === 'admin') return;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    const path = `users/${target.uid}`;
    try {
      await deleteUserCompletely(target.uid);
      setUsersList((prev) => prev.filter((u) => u.uid !== target.uid));
      setUserQueriesMap((prev) => {
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      setUserDevicesMap((prev) => {
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      if (expandedUid === target.uid) setExpandedUid(null);
      if (expandedDevicesUid === target.uid) setExpandedDevicesUid(null);
      setConfirmDeleteUid(null);
      setPanelSuccess(`Usuario ${target.email} eliminado de la lista.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, path);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo eliminar al usuario.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const handleCleanupInactiveUsers = async () => {
    if (!isAdmin || cleaningInactive) return;
    const targets = usersList.filter((u) => {
      if (u.role === 'admin' || u.blocked) return false;
      const msLeft = u.active && u.expiresAtMs > nowMs ? u.expiresAtMs - nowMs : 0;
      return msLeft <= 0;
    });
    if (targets.length === 0) {
      setConfirmCleanupInactive(false);
      return;
    }

    setCleaningInactive(true);
    setPanelError(null);
    setPanelSuccess(null);
    const removedUids = new Set<string>();
    try {
      for (const target of targets) {
        try {
          await deleteUserCompletely(target.uid);
          removedUids.add(target.uid);
        } catch {
          // Continue deleting remaining inactive users
        }
      }
      if (removedUids.size > 0) {
        setUsersList((prev) => prev.filter((u) => !removedUids.has(u.uid)));
        setPanelSuccess(
          removedUids.size === 1
            ? 'Se eliminó 1 usuario sin tiempo VIP.'
            : `Se eliminaron ${removedUids.size} usuarios sin tiempo VIP.`
        );
      } else {
        setPanelError('No se pudieron eliminar los usuarios inactivos.');
      }
    } finally {
      setCleaningInactive(false);
      setConfirmCleanupInactive(false);
      setConfirmDeleteUid(null);
    }
  };

  const handleToggleUserDevices = async (targetUid: string) => {
    if (expandedDevicesUid === targetUid) {
      setExpandedDevicesUid(null);
      return;
    }
    setExpandedDevicesUid(targetUid);
    setUserDevicesLoadingUid(targetUid);
    setPanelError(null);
    try {
      const items = await loadDevicesForUser(targetUid);
      setUserDevicesMap((prev) => ({ ...prev, [targetUid]: items }));
    } catch {
      setPanelError('No se pudieron cargar los dispositivos de este usuario.');
    } finally {
      setUserDevicesLoadingUid(null);
    }
  };

  const handleToggleDeviceBlock = async (target: UserProfile, device: DeviceRecord) => {
    if (!isAdmin || actionBusyUid) return;
    const nextBlocked = !device.blocked;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    const path = `users/${target.uid}/devices/${device.deviceId}`;
    try {
      await updateDoc(doc(db, 'users', target.uid, 'devices', device.deviceId), {
        blocked: nextBlocked,
        lastSeenAt: serverTimestamp(),
      });
      setUserDevicesMap((prev) => ({
        ...prev,
        [target.uid]: (prev[target.uid] || []).map((d) =>
          d.deviceId === device.deviceId ? { ...d, blocked: nextBlocked } : d
        ),
      }));

      if (nextBlocked && target.activeDeviceId === device.deviceId) {
        await updateDoc(doc(db, 'users', target.uid), {
          activeDeviceId: '',
          activeDeviceLabel: '',
          updatedAt: serverTimestamp(),
        });
        setUsersList((prev) =>
          prev.map((u) =>
            u.uid === target.uid ? { ...u, activeDeviceId: '', activeDeviceLabel: '' } : u
          )
        );
      }

      setPanelSuccess(
        nextBlocked
          ? `Dispositivo "${device.label}" bloqueado.`
          : `Dispositivo "${device.label}" desbloqueado.`
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo actualizar el bloqueo del dispositivo.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const handleDeleteDevice = async (targetUid: string, deviceId: string) => {
    if (!isAdmin || actionBusyUid) return;
    setActionBusyUid(targetUid);
    setPanelError(null);
    try {
      await deleteDoc(doc(db, 'users', targetUid, 'devices', deviceId));
      setUserDevicesMap((prev) => ({
        ...prev,
        [targetUid]: (prev[targetUid] || []).filter((d) => d.deviceId !== deviceId),
      }));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `users/${targetUid}/devices/${deviceId}`);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo eliminar el registro del dispositivo.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const handleToggleUserHistory = async (targetUid: string) => {
    if (expandedUid === targetUid) {
      setExpandedUid(null);
      return;
    }
    setExpandedUid(targetUid);
    setUserQueriesLoadingUid(targetUid);
    setPanelError(null);
    try {
      const items = await loadQueriesForUser(targetUid);
      setUserQueriesMap((prev) => ({ ...prev, [targetUid]: items }));
    } catch {
      setPanelError('No se pudo cargar el historial de este usuario.');
    } finally {
      setUserQueriesLoadingUid(null);
    }
  };

  const handleDeleteQueryItem = async (targetUid: string, queryId: string) => {
    if (!isAdmin) return;
    const path = `users/${targetUid}/queries/${queryId}`;
    setPanelError(null);
    try {
      await deleteDoc(doc(db, 'users', targetUid, 'queries', queryId));
      setUserQueriesMap((prev) => ({
        ...prev,
        [targetUid]: (prev[targetUid] || []).filter((item) => item.id !== queryId),
      }));
      if (targetUid === user?.uid) {
        setOwnQueries((prev) => prev.filter((item) => item.id !== queryId));
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, path);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo eliminar la consulta.');
    }
  };

  const ownStatus = getStatusInfo(profile, nowMs, isAdmin);
  const ownMsLeft =
    profile && profile.active && profile.expiresAtMs > nowMs ? profile.expiresAtMs - nowMs : 0;

  const activatedDate =
    profile?.updatedAt && typeof profile.updatedAt.toDate === 'function'
      ? profile.updatedAt.toDate()
      : profile?.createdAt && typeof profile.createdAt.toDate === 'function'
        ? profile.createdAt.toDate()
        : new Date(sessionStartMs);

  const rawPlanMs =
    profile && profile.expiresAtMs > activatedDate.getTime()
      ? profile.expiresAtMs - activatedDate.getTime()
      : 0;

  const cachedPlanMs =
    user && profile?.expiresAtMs ? readCachedPlanTotalMs(user.uid, profile.expiresAtMs) : 0;

  const basePlanMs = Math.max(rawPlanMs, ownMsLeft, cachedPlanMs);
  let inferredTotalPlanMs = basePlanMs;
  if (inferredTotalPlanMs > 12 * 60 * 60 * 1000) {
    // Snap to whole days (e.g. 23h left of a 24h plan -> 24h, 6d 12h left of a 7d plan -> 7d)
    const daysCeil = Math.ceil(inferredTotalPlanMs / (24 * 60 * 60 * 1000));
    inferredTotalPlanMs = daysCeil * 24 * 60 * 60 * 1000;
  } else if (inferredTotalPlanMs > 60 * 60 * 1000) {
    const hoursCeil = Math.ceil(inferredTotalPlanMs / (60 * 60 * 1000));
    inferredTotalPlanMs = hoursCeil * 60 * 60 * 1000;
  } else if (inferredTotalPlanMs > 60 * 1000) {
    const minsCeil = Math.ceil(inferredTotalPlanMs / (60 * 1000));
    inferredTotalPlanMs = minsCeil * 60 * 1000;
  } else if (inferredTotalPlanMs <= 0) {
    inferredTotalPlanMs = 24 * 60 * 60 * 1000;
  }

  const totalPlanMs = Math.max(1, cachedPlanMs, inferredTotalPlanMs);
  if (user && profile?.expiresAtMs && ownMsLeft > 0 && totalPlanMs > cachedPlanMs) {
    writeCachedPlanTotalMs(user.uid, profile.expiresAtMs, totalPlanMs);
  }

  const totalPlanDays = Math.max(1, Math.round(totalPlanMs / 86400000));
  const ringProgress = ownMsLeft > 0 ? Math.min(1, Math.max(0.02, ownMsLeft / totalPlanMs)) : 0;
  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCirc * (1 - ringProgress);

  const vipRefId = user ? `#VIP-${computeVipRefNumber(user.uid, profile?.expiresAtMs || 0)}` : '#VIP-00000';
  const userInitial = (user?.displayName || profile?.displayName || user?.email || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  const handleCopyOwnCode = async () => {
    if (!ownAccessCode) return;
    try {
      await navigator.clipboard.writeText(ownAccessCode);
      setCopiedOwnCode(true);
      window.setTimeout(() => setCopiedOwnCode(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      id="modal-cuenta-acceso"
      className="fixed inset-0 z-[10002] flex items-center justify-center bg-black/75 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          user
            ? 'max-w-[740px] border-[#1f293b] bg-[#0b101b] text-white'
            : 'max-w-[560px] border-[#3f3f4e] bg-[#252531] text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            user
              ? 'border-[#1e2738] bg-[#0d121f]'
              : 'border-[#3a3a47] bg-[#1f1f2a]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            {user && (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#38bdf8] to-[#4f46e5] text-white shadow-[0_0_20px_rgba(56,189,248,0.3)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="h-5 w-5">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-[17px] font-bold tracking-tight text-white">
                {user ? 'Bienestar & Perfil de Usuario' : 'Dueño Moderator CRXZ'}
              </h3>
              <p className="mt-0.5 text-xs text-[#9aa3b5]">
                {isAdmin
                  ? 'Dueño Moderator CRXZ · Panel Administrador'
                  : 'Dueño Moderator CRXZ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-[#9aa3b5] transition-colors hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {!authReady ? (
            <div className="py-10 text-center text-sm text-[#a8a8b3]">Cargando cuenta...</div>
          ) : !user ? (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#464554]">
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-9 w-9 text-[#7b7a8a]">
                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                </svg>
              </div>
              <p className="max-w-[340px] text-sm text-[#d7d7d9]">
                Inicia sesión con Google para consultar tu tiempo activo y el historial de consultas de tu cuenta.
              </p>

              {(authError || panelError) && (
                <p className="mt-3 rounded-md border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {authError || panelError}
                </p>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="mt-5 flex h-11 w-full max-w-[280px] cursor-pointer items-center justify-center gap-2.5 rounded-md border-none bg-[#e4372e] text-sm font-bold text-white transition-colors hover:bg-[#cf2f27] disabled:opacity-60"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
                  <svg viewBox="0 0 28 28" className="h-4 w-4">
                    <path d="M8.18376 14.0001C8.18376 13.3651 8.29209 12.756 8.48376 12.1851L5.11876 9.66846C4.44268 11.0122 4.09159 12.4959 4.09376 14.0001C4.09376 15.5568 4.46209 17.0251 5.11709 18.3285L8.48043 15.8076C8.28432 15.2252 8.18412 14.6147 8.18376 14.0001Z" fill="#FBBC05" />
                    <path d="M14.0922 8.22266C15.5005 8.22266 16.773 8.71099 17.773 9.51099L20.6822 6.66682C18.9097 5.15599 16.6372 4.22266 14.0922 4.22266C10.1405 4.22266 6.74385 6.43516 5.11719 9.66849L8.48385 12.1852C9.25885 9.88016 11.4689 8.22266 14.0922 8.22266Z" fill="#EA4335" />
                    <path d="M14.0922 19.7774C11.468 19.7774 9.25802 18.1199 8.48219 15.8149L5.11719 18.3316C6.74302 21.5649 10.1397 23.7774 14.0922 23.7774C16.5305 23.7774 18.8589 22.9299 20.6072 21.3408L17.4122 18.9224C16.5114 19.4783 15.3764 19.7774 14.0914 19.7774" fill="#34A853" />
                    <path d="M23.6396 14.0002C23.6396 13.4227 23.5479 12.8002 23.4121 12.2227H14.0938V16.0002H19.4571C19.1896 17.2885 18.4596 18.2785 17.4154 18.9227L20.6096 21.341C22.4454 19.6727 23.6396 17.1877 23.6396 14.0002Z" fill="#4285F4" />
                  </svg>
                </span>
                {signingIn ? 'Conectando...' : 'Iniciar sesión con Google'}
              </button>
            </div>
          ) : (
            /* ===== SIGNED-IN VIEW (USER & ADMIN): BIENESTAR & PERFIL DE USUARIO ===== */
            <div className="flex flex-col gap-4">
              {/* Profile Card */}
              <div className="rounded-2xl border border-[#1f293b] bg-[#101624] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="relative shrink-0">
                      <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#38bdf8] bg-[#5b8c2a] text-xl font-bold text-white">
                        {user.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={user.displayName || 'Usuario'}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          userInitial
                        )}
                      </div>
                      <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#101624] bg-[#22c55e]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[16px] font-bold text-white">
                          {user.displayName || profile?.displayName || 'Usuario'}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#10b981]/45 bg-[#10b981]/12 px-2 py-0.5 text-[11px] font-semibold text-[#4ade80]">
                          ✓ Verificado
                        </span>
                        {isAdmin && (
                          <span className="inline-flex shrink-0 items-center rounded-md border border-[#f59e0b]/45 bg-[#f59e0b]/12 px-2 py-0.5 text-[11px] font-semibold text-[#fcd34d]">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-[#9aa3b5]">{user.email}</div>
                    </div>
                  </div>

                  <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#10b981]/40 bg-[#0b231b] px-3.5 py-1.5">
                    <span className="dot-parpadeo-1s h-2 w-2 rounded-full bg-[#22c55e] shadow-[0_0_8px_#22c55e]" />
                    <span className="font-['Inter'] text-sm font-semibold text-[#4ade80]">
                      {isAdmin ? 'Ilimitado' : ownMsLeft > 0 ? formatRemainingCompact(ownMsLeft) : '0m'}
                    </span>
                    <span className="text-[10px] font-bold tracking-wider text-[#9aa3b5]">VIP</span>
                  </div>
                </div>

                {/* Chips row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center gap-2 rounded-lg border border-[#d97706]/45 bg-[#231b0e] px-3 py-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">
                        Site UID
                      </span>
                      <span className="select-all font-['Inter'] text-xs font-bold tracking-wide text-white">
                        {ownAccessCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyOwnCode()}
                        aria-label="Copiar Site UID"
                        title={copiedOwnCode ? 'Copiado' : 'Copiar Site UID'}
                        className="cursor-pointer border-none bg-transparent p-0 text-[#cbd5e1] transition-colors hover:text-white"
                      >
                        {copiedOwnCode ? (
                          <span className="text-[10px] font-semibold text-[#4ade80]">✓</span>
                        ) : (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
                            <rect x="9" y="9" width="13" height="13" rx="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                        )}
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#0284c7]/45 bg-[#0c2135] px-3 py-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#38bdf8]">
                        Divisa
                      </span>
                      <span className="text-xs font-bold text-white">USD</span>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22c55e]">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                      <path d="M12 3l7 3v5c0 4.8-3 8.9-7 10-4-1.1-7-5.2-7-10V6l7-3z" strokeLinejoin="round" />
                      <path d="M9.5 12l1.8 1.8 3.4-3.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Conexión Segura SSL
                  </div>
                </div>
              </div>

              {(authError || panelError) && (
                <div className="rounded-lg border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {authError || panelError}
                </div>
              )}

              {isAdmin && panelSuccess && (
                <div className="rounded-lg border border-[#10b981]/40 bg-[#10b981]/10 px-3 py-2 text-xs text-[#6ee7b7]">
                  {panelSuccess}
                </div>
              )}

              {/* Admin Copyable VIP Activation Receipt */}
              {isAdmin && activationReceipt && (
                <div
                  id="admin-vip-receipt-box"
                  className="rounded-xl border border-[#10b981]/50 bg-[#0d1f19] p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#6ee7b7]">
                      Mensaje de activación VIP listo para copiar
                    </span>
                    <button
                      type="button"
                      onClick={() => setActivationReceipt(null)}
                      className="cursor-pointer border-none bg-transparent text-xs text-[#9aa3b5] hover:text-white"
                    >
                      Cerrar
                    </button>
                  </div>
                  <pre className="m-0 max-h-[220px] overflow-auto whitespace-pre-wrap rounded-lg border border-[#1e3a2f] bg-[#091511] p-3 font-sans text-xs leading-relaxed text-[#e2e8f0] select-text">
                    {activationReceipt}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void handleCopyReceipt()}
                    className="mt-2.5 h-9 w-full cursor-pointer rounded-lg border-none bg-[#10b981] text-xs font-bold text-[#062116] transition-colors hover:bg-[#34d399]"
                  >
                    {copiedReceipt ? '✓ Mensaje copiado' : 'Copiar mensaje VIP'}
                  </button>
                </div>
              )}

              {/* Tabs */}
              {isAdmin ? (
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1f293b] bg-[#0e1421] p-1.5">
                  <button
                    type="button"
                    onClick={() => setAdminTab('usuarios')}
                    className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all sm:text-sm ${
                      adminTab === 'usuarios'
                        ? 'border border-[#0ea5e9]/65 bg-[#122036] text-[#38bdf8] shadow-[0_0_16px_rgba(14,165,233,0.12)]'
                        : 'border border-transparent bg-transparent text-[#9aa3b5] hover:text-white'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" strokeLinecap="round" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" />
                    </svg>
                    <span className="truncate">Usuarios ({usersList.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('historial')}
                    className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all sm:text-sm ${
                      adminTab === 'historial'
                        ? 'border border-[#0ea5e9]/65 bg-[#122036] text-[#38bdf8] shadow-[0_0_16px_rgba(14,165,233,0.12)]'
                        : 'border border-transparent bg-transparent text-[#9aa3b5] hover:text-white'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6M8 13h8M8 17h5" strokeLinecap="round" />
                    </svg>
                    Historial
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('bienestar')}
                    className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all sm:text-sm ${
                      adminTab === 'bienestar'
                        ? 'border border-[#0ea5e9]/65 bg-[#122036] text-[#38bdf8] shadow-[0_0_16px_rgba(14,165,233,0.12)]'
                        : 'border border-transparent bg-transparent text-[#9aa3b5] hover:text-white'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0">
                      <rect x="2" y="3" width="20" height="14" rx="2" />
                      <path d="M8 21h8M12 17v4" strokeLinecap="round" />
                    </svg>
                    Bienestar
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#1f293b] bg-[#0e1421] p-1.5">
                  <button
                    type="button"
                    onClick={() => setUserTab('historial')}
                    className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all ${
                      userTab === 'historial'
                        ? 'border border-[#0ea5e9]/65 bg-[#122036] text-[#38bdf8] shadow-[0_0_16px_rgba(14,165,233,0.12)]'
                        : 'border border-transparent bg-transparent text-[#9aa3b5] hover:text-white'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6M8 13h8M8 17h5" strokeLinecap="round" />
                    </svg>
                    Historial
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserTab('bienestar')}
                    className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all ${
                      userTab === 'bienestar'
                        ? 'border border-[#0ea5e9]/65 bg-[#122036] text-[#38bdf8] shadow-[0_0_16px_rgba(14,165,233,0.12)]'
                        : 'border border-transparent bg-transparent text-[#9aa3b5] hover:text-white'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                      <rect x="2" y="3" width="20" height="14" rx="2" />
                      <path d="M8 21h8M12 17v4" strokeLinecap="round" />
                    </svg>
                    Bienestar
                  </button>
                </div>
              )}

              {/* Active tab body */}
              {((!isAdmin && userTab === 'historial') || (isAdmin && adminTab === 'historial')) && (
                <div className="flex flex-col gap-4">
                  {/* VIP / Admin Activation History Table */}
                  <div className="overflow-hidden rounded-2xl border border-[#1f293b] bg-[#101624]">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[610px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#1f293b] text-[10.5px] font-bold uppercase tracking-wider text-[#8e97aa]">
                            <th className="px-4 py-3">Fecha / Hora</th>
                            <th className="px-4 py-3">Tipo</th>
                            <th className="px-4 py-3">Detalle de la Operación</th>
                            <th className="px-4 py-3">Ref ID</th>
                            <th className="px-4 py-3">Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-[#1a2232] text-[#e2e8f0]">
                            <td className="whitespace-nowrap px-4 py-3.5 font-['Inter'] text-[11.5px] text-[#cbd5e1]">
                              {formatExactDateTime12h(activatedDate)}
                            </td>
                            <td className="px-4 py-3.5">
                              {isAdmin ? (
                                <span className="inline-block whitespace-nowrap rounded-md border border-[#f59e0b]/50 bg-[#451a03]/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#fcd34d]">
                                  Admin VIP
                                </span>
                              ) : (
                                <span className="inline-block whitespace-nowrap rounded-md border border-[#a855f7]/50 bg-[#581c87]/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#d8b4fe]">
                                  VIP Premium
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-[12px] font-semibold leading-snug text-white">
                              {isAdmin ? (
                                <>
                                  Acceso Administrador Ilimitado
                                  <div className="font-medium text-[#cbd5e1]">
                                    (Dueño CRXZ / +593 979700321)
                                  </div>
                                </>
                              ) : (
                                <>
                                  Activación VIP ({totalPlanDays} {totalPlanDays === 1 ? 'Día' : 'Días'})
                                  <div className="font-medium text-[#cbd5e1]">
                                    (Aprobada vía WhatsApp: @crxz / +593 979700321)
                                  </div>
                                </>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 font-['Inter'] text-[11.5px] font-semibold text-[#94a3b8]">
                              {isAdmin ? '#ADMIN-CRXZ' : vipRefId}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              {isAdmin ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#4ade80]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                                  Activo
                                </span>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${
                                    ownStatus.isActive ? 'text-[#c084fc]' : 'text-[#f87171]'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      ownStatus.isActive ? 'bg-[#c084fc]' : 'bg-[#f87171]'
                                    }`}
                                  />
                                  {ownStatus.isActive ? 'VIP Activo' : 'Expirado'}
                                </span>
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Queries list below */}
                  <div className="rounded-2xl border border-[#1f293b] bg-[#101624] p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-[#cbd5e1]">
                        Consultas realizadas ({profile?.totalQueries ?? ownQueries.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => void refreshOwnQueries()}
                        className="cursor-pointer rounded-md border border-[#28344a] bg-[#161f31] px-2.5 py-1 text-[11px] font-medium text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white"
                      >
                        Actualizar
                      </button>
                    </div>
                    {ownQueriesLoading ? (
                      <div className="py-5 text-center text-xs text-[#9aa3b5]">Cargando historial...</div>
                    ) : ownQueries.length === 0 ? (
                      <div className="rounded-xl border border-[#1e2738] bg-[#0c121e] py-5 text-center text-xs text-[#8e97aa]">
                        No tienes consultas registradas todavía.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {ownQueries.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#1f293b] bg-[#0c121e] px-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-white">
                                {item.nickname}{' '}
                                <span className="font-['Inter'] font-normal text-[#94a3b8]">
                                  ({item.playerId})
                                </span>
                              </div>
                              <div className="text-[10.5px] text-[#8e97aa]">
                                {item.server} · {formatTimestamp(item.createdAt)}
                              </div>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteQueryItem(user.uid, item.id)}
                                className="shrink-0 cursor-pointer rounded border border-[#28344a] bg-transparent px-2 py-1 text-[10px] text-[#fca5a5] hover:border-[#e4372e] hover:bg-[#e4372e]/20"
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {((!isAdmin && userTab === 'bienestar') || (isAdmin && adminTab === 'bienestar')) && (
                /* ===== BIENESTAR TAB (SHARED USER & ADMIN) ===== */
                <div className="flex flex-col gap-3">
                  <div className="rounded-2xl border border-[#1f293b] bg-[#101624] p-4 sm:p-5">
                    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
                      {/* Circular Remaining Time Gauge */}
                      <div className="flex shrink-0 flex-col items-center gap-2.5">
                        <div className="relative flex h-[96px] w-[96px] items-center justify-center">
                          <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
                            <circle
                              cx="48"
                              cy="48"
                              r={ringRadius}
                              fill="none"
                              stroke="#1e293b"
                              strokeWidth="7"
                            />
                            <circle
                              cx="48"
                              cy="48"
                              r={ringRadius}
                              fill="none"
                              stroke={isAdmin || ownStatus.isActive ? '#22c55e' : '#e4372e'}
                              strokeWidth="7"
                              strokeLinecap="round"
                              strokeDasharray={ringCirc}
                              strokeDashoffset={isAdmin ? 0 : ringDashOffset}
                              className="transition-all duration-700"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="font-['Inter'] text-[13px] font-bold leading-none text-white">
                              {isAdmin
                                ? 'Ilimitado'
                                : ownMsLeft > 0
                                  ? formatRemainingCompact(ownMsLeft)
                                  : '0m'}
                            </span>
                            <span className="mt-1 text-[8.5px] font-bold uppercase tracking-wider text-[#8e97aa]">
                              {isAdmin ? 'Admin' : 'Restante'}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                            isAdmin || ownStatus.isActive
                              ? 'border-[#10b981]/45 bg-[#0b231b] text-[#4ade80]'
                              : 'border-[#e4372e]/45 bg-[#2a1418] text-[#fca5a5]'
                          }`}
                        >
                          {isAdmin ? 'VIP Ilimitado' : ownStatus.isActive ? 'VIP Activo' : 'Expirado'}
                        </span>
                      </div>

                      {/* Weekly usage bar chart */}
                      <div className="w-full flex-1">
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">Uso Semanal</span>
                            <span className="rounded-md border border-[#0284c7]/45 bg-[#0c2135] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#38bdf8]">
                              7 Días
                            </span>
                          </div>
                          <div className="text-xs text-[#9aa3b5]">
                            Hoy:{' '}
                            <span className="font-['Inter'] font-bold text-[#38bdf8]">
                              {todayTotalMinutes}m
                            </span>
                            <span className="text-[#64748b]"> / 24h</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-7 items-end gap-2">
                          {WEEK_DAY_LABELS.map((day, idx) => {
                            const mins = idx === todayIdx ? todayTotalMinutes : weeklyMinutes[idx] || 0;
                            const pct =
                              mins > 0 ? Math.max(5, Math.min(100, (mins / DAY_MINUTES) * 100)) : 5;
                            const isToday = idx === todayIdx;
                            return (
                              <div
                                key={day}
                                className={`flex flex-col items-center gap-2 rounded-xl py-2 ${
                                  isToday ? 'bg-[#162033]/80 ring-1 ring-[#38bdf8]/25' : ''
                                }`}
                              >
                                <div className="flex h-[74px] w-4 items-end overflow-hidden rounded-full bg-[#1a2232]">
                                  <div
                                    className={`w-full rounded-full transition-all duration-500 ${
                                      mins > 0
                                        ? isToday
                                          ? 'bg-gradient-to-t from-[#0ea5e9] to-[#38bdf8]'
                                          : 'bg-gradient-to-t from-[#2563eb] to-[#38bdf8]'
                                        : 'bg-[#2a3345]'
                                    }`}
                                    style={{ height: `${pct}%` }}
                                    title={`${day}: ${mins} min / 24h`}
                                  />
                                </div>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    isToday ? 'text-white' : 'text-[#8e97aa]'
                                  }`}
                                >
                                  {day}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom telemetry strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1f293b] bg-[#101624] px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[#9aa3b5]">
                      <span>
                        Acceso:{' '}
                        <strong className="font-['Inter'] font-semibold text-white">
                          {formatClockHHMM(sessionStartMs)}
                        </strong>
                      </span>
                      <span>
                        Sesión:{' '}
                        <strong className="font-['Inter'] font-semibold text-white">
                          {formatSessionDuration(sessionElapsedMs)}
                        </strong>
                      </span>
                      <span>
                        Equipo:{' '}
                        <strong className="font-semibold text-white">
                          {localDeviceLabel || 'Navegador Web'}
                        </strong>
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10b981]/35 bg-[#0b231b] px-2.5 py-0.5 text-[11px] font-semibold text-[#4ade80]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                      SSL 256-bit
                    </span>
                  </div>
                </div>
              )}

              {/* Admin Users Management */}
              {isAdmin && adminTab === 'usuarios' && (() => {
                const inactiveCount = usersList.filter((u) => {
                  if (u.role === 'admin' || u.blocked) return false;
                  const msLeft = u.active && u.expiresAtMs > nowMs ? u.expiresAtMs - nowMs : 0;
                  return msLeft <= 0;
                }).length;

                return (
                <div className="flex flex-col gap-3">
                  <form
                    onSubmit={(e) => void handleActivateByCode(e)}
                    className="rounded-2xl border border-[#0284c7]/35 bg-[#101624] p-4"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        Activar usuario por código (1 seg hasta 365 días)
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inactiveCount > 0 && !confirmCleanupInactive && (
                          <button
                            type="button"
                            disabled={cleaningInactive}
                            onClick={() => setConfirmCleanupInactive(true)}
                            className="cursor-pointer rounded-md border border-[#e4372e]/50 bg-[#e4372e]/15 px-2.5 py-1 text-[11px] font-semibold text-[#fca5a5] transition-colors hover:bg-[#e4372e] hover:text-white disabled:opacity-50"
                          >
                            Limpiar sin VIP ({inactiveCount})
                          </button>
                        )}
                        {confirmCleanupInactive && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={cleaningInactive}
                              onClick={() => void handleCleanupInactiveUsers()}
                              className="cursor-pointer rounded-md border-none bg-[#e4372e] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#cf2f27] disabled:opacity-50"
                            >
                              {cleaningInactive ? 'Eliminando...' : `Confirmar (${inactiveCount})`}
                            </button>
                            <button
                              type="button"
                              disabled={cleaningInactive}
                              onClick={() => setConfirmCleanupInactive(false)}
                              className="cursor-pointer rounded-md border border-[#28344a] bg-[#161f31] px-2 py-1 text-[11px] font-medium text-[#cbd5e1] hover:text-white disabled:opacity-50"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => void refreshUsersList()}
                          className="cursor-pointer rounded-md border border-[#28344a] bg-[#161f31] px-2.5 py-1 text-[11px] font-medium text-[#cbd5e1] transition-colors hover:border-[#38bdf8] hover:text-white"
                        >
                          Actualizar
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        placeholder="CRXZ-A7K29M"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                        className="h-9 flex-1 rounded-lg border border-[#28344a] bg-[#0c121e] px-3 text-xs font-semibold uppercase tracking-wider text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-[#64748b] outline-none focus:border-[#38bdf8]"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Cant."
                          value={codeAmount}
                          onChange={(e) => setCodeAmount(e.target.value.replace(/\D/g, ''))}
                          className="h-9 w-[66px] rounded-lg border border-[#28344a] bg-[#0c121e] px-2 text-center font-['Inter'] text-xs font-semibold text-white outline-none focus:border-[#38bdf8]"
                        />
                        <select
                          value={codeUnit}
                          onChange={(e) => setCodeUnit(e.target.value as DurationUnit)}
                          className="h-9 rounded-lg border border-[#28344a] bg-[#0c121e] px-2 text-xs font-medium text-white outline-none focus:border-[#38bdf8]"
                        >
                          <option value="s">Segundos</option>
                          <option value="m">Minutos</option>
                          <option value="h">Horas</option>
                          <option value="d">Días</option>
                        </select>
                        <button
                          type="submit"
                          disabled={activatingByCode}
                          className="h-9 shrink-0 cursor-pointer rounded-lg border-none bg-[#e4372e] px-3.5 text-xs font-bold text-white hover:bg-[#cf2f27] disabled:opacity-50"
                        >
                          {activatingByCode ? '...' : 'Activar'}
                        </button>
                      </div>
                    </div>
                  </form>

                  {usersLoading ? (
                    <div className="py-6 text-center text-xs text-[#9aa3b5]">Cargando usuarios...</div>
                  ) : usersList.length === 0 ? (
                    <div className="rounded-2xl border border-[#1f293b] bg-[#101624] py-6 text-center text-xs text-[#9aa3b5]">
                      Aún no hay usuarios registrados.
                    </div>
                  ) : (
                    usersList.map((u) => {
                      const uIsAdmin = u.role === 'admin';
                      const uCode = u.accessCode || generateAccessCode(u.uid);
                      const uStatus = getStatusInfo(u, nowMs, uIsAdmin);
                      const uMsLeft =
                        u.active && u.expiresAtMs > nowMs ? u.expiresAtMs - nowMs : 0;
                      const isExpanded = expandedUid === u.uid;
                      const isDevicesExpanded = expandedDevicesUid === u.uid;
                      const uQueries = userQueriesMap[u.uid] || [];
                      const uDevices = userDevicesMap[u.uid] || [];
                      const isBusy = actionBusyUid === u.uid;
                      const uUnit = customUnitByUid[u.uid] || 's';

                      return (
                        <div
                          key={u.uid}
                          className="rounded-2xl border border-[#1f293b] bg-[#101624] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={
                                    userOnlineMap[u.uid] || (user && u.uid === user.uid)
                                      ? 'dot-parpadeo-1s h-2.5 w-2.5 shrink-0 rounded-full bg-[#22c55e] shadow-[0_0_8px_#22c55e]'
                                      : 'h-2.5 w-2.5 shrink-0 rounded-full bg-[#64748b]'
                                  }
                                  title={
                                    userOnlineMap[u.uid] || (user && u.uid === user.uid)
                                      ? 'En línea'
                                      : 'Desconectado'
                                  }
                                  aria-label={
                                    userOnlineMap[u.uid] || (user && u.uid === user.uid)
                                      ? 'En línea'
                                      : 'Desconectado'
                                  }
                                />
                                <span className="truncate text-sm font-semibold text-white">
                                  {u.displayName || 'Sin nombre'}
                                </span>
                                {uIsAdmin && (
                                  <span className="rounded border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#fcd34d]">
                                    Admin
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-xs text-[#9aa3b5]">{u.email}</div>
                              <div className="mt-1 inline-block rounded border border-[#28344a] bg-[#0c121e] px-1.5 py-0.5 font-['Inter'] text-[10px] font-bold tracking-wider text-[#cbd5e1]">
                                {uCode}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${uStatus.tone}`}
                            >
                              {uStatus.label}
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9aa3b5]">
                            <span>
                              Tiempo:{' '}
                              <strong className="font-['Inter'] text-white">
                                {uIsAdmin
                                  ? 'Ilimitado'
                                  : uMsLeft > 0
                                    ? formatRemaining(uMsLeft)
                                    : '0s'}
                              </strong>
                            </span>
                            <span>
                              Consultas:{' '}
                              <strong className="font-['Inter'] text-white">{u.totalQueries ?? 0}</strong>
                            </span>
                          </div>

                          {!uIsAdmin && (
                            <div className="mt-3 flex flex-col gap-2 border-t border-[#1f293b] pt-3">
                              <div className="flex flex-wrap gap-1.5">
                                {[
                                  { label: '+1m', ms: 60 * 1000 },
                                  { label: '+1h', ms: 60 * 60 * 1000 },
                                  { label: '+24h', ms: 24 * 60 * 60 * 1000 },
                                  { label: '+7d', ms: 7 * 24 * 60 * 60 * 1000 },
                                  { label: '+30d', ms: 30 * 24 * 60 * 60 * 1000 },
                                  { label: '+365d', ms: 365 * 24 * 60 * 60 * 1000 },
                                ].map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleAddDuration(u, preset.ms, preset.label)}
                                    className="cursor-pointer rounded-md border border-[#28344a] bg-[#161f31] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:border-[#38bdf8] hover:bg-[#1e293b] disabled:opacity-50"
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="Cantidad"
                                  value={customAmountByUid[u.uid] || ''}
                                  onChange={(e) =>
                                    setCustomAmountByUid((prev) => ({
                                      ...prev,
                                      [u.uid]: e.target.value.replace(/\D/g, ''),
                                    }))
                                  }
                                  className="h-8 min-w-[72px] flex-1 rounded-md border border-[#28344a] bg-[#0c121e] px-2.5 text-xs text-white placeholder:text-[#64748b] outline-none focus:border-[#38bdf8]"
                                />
                                <select
                                  value={uUnit}
                                  onChange={(e) =>
                                    setCustomUnitByUid((prev) => ({
                                      ...prev,
                                      [u.uid]: e.target.value as DurationUnit,
                                    }))
                                  }
                                  className="h-8 rounded-md border border-[#28344a] bg-[#0c121e] px-2 text-xs text-white outline-none focus:border-[#38bdf8]"
                                >
                                  <option value="s">Segundos</option>
                                  <option value="m">Minutos</option>
                                  <option value="h">Horas</option>
                                  <option value="d">Días</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleAddCustomDuration(u)}
                                  className="h-8 shrink-0 cursor-pointer rounded-md border-none bg-[#e4372e] px-3 text-xs font-semibold text-white hover:bg-[#cf2f27] disabled:opacity-50"
                                >
                                  Añadir
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeactivateUser(u)}
                                  className="cursor-pointer rounded-md border border-[#28344a] bg-[#161f31] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] transition-colors hover:border-[#e4372e] hover:text-white disabled:opacity-50"
                                >
                                  Quitar tiempo
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleBlockAccount(u)}
                                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                    u.blocked
                                      ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#6ee7b7] hover:bg-[#10b981] hover:text-white'
                                      : 'border-[#e4372e]/50 bg-[#e4372e]/15 text-[#fca5a5] hover:bg-[#e4372e] hover:text-white'
                                  }`}
                                >
                                  {u.blocked ? 'Desbloquear cuenta' : 'Bloquear cuenta'}
                                </button>
                                {uMsLeft <= 0 && (
                                  confirmDeleteUid === u.uid ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleDeleteUser(u)}
                                        className="cursor-pointer rounded-md border-none bg-[#e4372e] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#cf2f27] disabled:opacity-50"
                                      >
                                        {isBusy ? 'Eliminando...' : 'Confirmar'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setConfirmDeleteUid(null)}
                                        className="cursor-pointer rounded-md border border-[#28344a] bg-[#161f31] px-2 py-1 text-[11px] font-medium text-[#cbd5e1] hover:text-white disabled:opacity-50"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setConfirmDeleteUid(u.uid)}
                                      className="cursor-pointer rounded-md border border-[#7f1d1d]/70 bg-[#2a1216] px-2.5 py-1 text-[11px] font-semibold text-[#fca5a5] transition-colors hover:border-[#e4372e] hover:bg-[#e4372e] hover:text-white disabled:opacity-50"
                                    >
                                      Eliminar usuario
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                          {/* Dispositivos registrados */}
                          {!uIsAdmin && (
                            <div className="mt-2.5 border-t border-[#1f293b] pt-2.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleUserDevices(u.uid)}
                                className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-0 text-xs font-semibold text-[#cbd5e1] hover:text-white"
                              >
                                <span>
                                  {isDevicesExpanded ? 'Ocultar dispositivos' : 'Ver dispositivos'}
                                </span>
                                <span className="text-[10px] text-[#8e97aa]">
                                  {isDevicesExpanded ? '▲' : '▼'}
                                </span>
                              </button>

                              {isDevicesExpanded && (
                                <div className="mt-2.5 flex flex-col gap-1.5">
                                  {userDevicesLoadingUid === u.uid ? (
                                    <div className="py-2 text-xs text-[#9aa3b5]">
                                      Cargando dispositivos...
                                    </div>
                                  ) : uDevices.length === 0 ? (
                                    <div className="py-2 text-xs text-[#8e97aa]">
                                      Aún no hay dispositivos registrados.
                                    </div>
                                  ) : (
                                    uDevices.map((dev) => (
                                      <div
                                        key={dev.deviceId}
                                        className="flex flex-col gap-2 rounded-lg border border-[#1f293b] bg-[#0c121e] px-2.5 py-2 text-xs"
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <div className="truncate font-semibold text-white">
                                              {dev.label}
                                            </div>
                                            <div className="text-[10px] text-[#8e97aa]">
                                              {dev.screen} · {dev.timezone} · {formatTimestamp(dev.lastSeenAt)}
                                            </div>
                                          </div>
                                          <span
                                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                              dev.blocked
                                                ? 'border-[#e4372e]/50 bg-[#e4372e]/20 text-[#fca5a5]'
                                                : 'border-[#10b981]/40 bg-[#10b981]/10 text-[#6ee7b7]'
                                            }`}
                                          >
                                            {dev.blocked ? 'Bloqueado' : 'Permitido'}
                                          </span>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => void handleToggleDeviceBlock(u, dev)}
                                            className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] font-semibold disabled:opacity-50 ${
                                              dev.blocked
                                                ? 'border-[#10b981]/40 bg-[#10b981]/15 text-[#6ee7b7] hover:bg-[#10b981] hover:text-white'
                                                : 'border-[#e4372e]/40 bg-[#e4372e]/15 text-[#fca5a5] hover:bg-[#e4372e] hover:text-white'
                                            }`}
                                          >
                                            {dev.blocked ? 'Desbloquear' : 'Bloquear'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => void handleDeleteDevice(u.uid, dev.deviceId)}
                                            className="cursor-pointer rounded border border-[#28344a] bg-transparent px-2 py-0.5 text-[10px] text-[#9aa3b5] hover:border-[#e4372e] hover:text-[#fca5a5] disabled:opacity-50"
                                          >
                                            Eliminar
                                          </button>
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Historial de consultas */}
                          <div className="mt-2.5 border-t border-[#1f293b] pt-2.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleUserHistory(u.uid)}
                              className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-0 text-xs font-semibold text-[#cbd5e1] hover:text-white"
                            >
                              <span>{isExpanded ? 'Ocultar historial' : 'Ver historial de consultas'}</span>
                              <span className="text-[10px] text-[#8e97aa]">
                                {isExpanded ? '▲' : '▼'}
                              </span>
                            </button>

                            {isExpanded && (
                              <div className="mt-2.5 flex flex-col gap-1.5">
                                {userQueriesLoadingUid === u.uid ? (
                                  <div className="py-2 text-xs text-[#9aa3b5]">Cargando historial...</div>
                                ) : uQueries.length === 0 ? (
                                  <div className="py-2 text-xs text-[#8e97aa]">
                                    Sin consultas registradas.
                                  </div>
                                ) : (
                                  uQueries.map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex items-center justify-between gap-2 rounded-lg border border-[#1f293b] bg-[#0c121e] px-2.5 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate font-semibold text-white">
                                          {item.nickname}{' '}
                                          <span className="font-['Inter'] font-normal text-[#94a3b8]">
                                            ({item.playerId})
                                          </span>
                                        </div>
                                        <div className="text-[10px] text-[#8e97aa]">
                                          {item.server} · {formatTimestamp(item.createdAt)}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteQueryItem(u.uid, item.id)}
                                        title="Eliminar consulta"
                                        className="shrink-0 cursor-pointer rounded border border-[#28344a] bg-transparent px-2 py-1 text-[10px] text-[#fca5a5] hover:border-[#e4372e] hover:bg-[#e4372e]/20"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                );
              })()}

              {/* Sign out button */}
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="mt-1 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#7f1d1d]/80 bg-[#2a1216] text-sm font-bold text-[#fca5a5] transition-colors hover:border-[#e4372e] hover:bg-[#3b151b] hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="h-4 w-4">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round" strokeLinejoin="round" />
                  <polyline points="16 17 21 12 16 7" strokeLinecap="round" strokeLinejoin="round" />
                  <line x1="21" y1="12" x2="9" y2="12" strokeLinecap="round" />
                </svg>
                Cerrar Sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
