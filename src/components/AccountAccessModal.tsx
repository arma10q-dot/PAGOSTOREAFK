import React, { useEffect, useState } from 'react';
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

function parseDurationMs(amountRaw: string, unit: DurationUnit): { ms: number; label: string } | null {
  const cleaned = amountRaw.replace(/\D/g, '');
  if (!cleaned) return null;
  const amount = parseInt(cleaned, 10);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const ms = amount * UNIT_MS[unit];
  if (ms < MIN_DURATION_MS || ms > MAX_DURATION_MS) return null;
  return { ms, label: `${amount} ${UNIT_LABELS[unit]}` };
}

interface AccountAccessModalProps {
  open: boolean;
  onClose: () => void;
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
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

function formatExpiryDate(ms: number): string {
  if (!ms || ms <= 0) return '—';
  try {
    return new Date(ms).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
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
      label: 'Activo',
      tone: 'text-[#6ee7b7] border-[#10b981]/40 bg-[#10b981]/10',
      isActive: true,
    };
  }
  return {
    label: 'Expirado',
    tone: 'text-[#fca5a5] border-[#e4372e]/40 bg-[#e4372e]/10',
    isActive: false,
  };
}

export default function AccountAccessModal({
  open,
  onClose,
  authReady,
  user,
  profile,
  isAdmin,
  onSignIn,
  onSignOut,
  authError,
}: AccountAccessModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [signingIn, setSigningIn] = useState(false);

  const [ownQueries, setOwnQueries] = useState<PlayerQueryRecord[]>([]);
  const [ownQueriesLoading, setOwnQueriesLoading] = useState(false);

  const [adminTab, setAdminTab] = useState<'usuarios' | 'mi-historial'>('usuarios');
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [actionBusyUid, setActionBusyUid] = useState<string | null>(null);
  const [customAmountByUid, setCustomAmountByUid] = useState<Record<string, string>>({});
  const [customUnitByUid, setCustomUnitByUid] = useState<Record<string, DurationUnit>>({});

  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [userQueriesMap, setUserQueriesMap] = useState<Record<string, PlayerQueryRecord[]>>({});
  const [userQueriesLoadingUid, setUserQueriesLoadingUid] = useState<string | null>(null);

  const [expandedDevicesUid, setExpandedDevicesUid] = useState<string | null>(null);
  const [userDevicesMap, setUserDevicesMap] = useState<Record<string, DeviceRecord[]>>({});
  const [userDevicesLoadingUid, setUserDevicesLoadingUid] = useState<string | null>(null);

  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [codeAmount, setCodeAmount] = useState('24');
  const [codeUnit, setCodeUnit] = useState<DurationUnit>('h');
  const [activatingByCode, setActivatingByCode] = useState(false);
  const [copiedOwnCode, setCopiedOwnCode] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [open]);

  const loadQueriesForUser = async (targetUid: string): Promise<PlayerQueryRecord[]> => {
    const path = `users/${targetUid}/queries`;
    try {
      const q = query(collection(db, 'users', targetUid, 'queries'), orderBy('createdAt', 'desc'), limit(50));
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
      const q = query(collection(db, 'users', targetUid, 'devices'), orderBy('lastSeenAt', 'desc'), limit(20));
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
      if (adminTab === 'mi-historial') {
        void refreshOwnQueries();
      }
    } else {
      void refreshOwnQueries();
    }
  }, [open, user?.uid, isAdmin, adminTab]);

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

  const handleAddDuration = async (target: UserProfile, addMs: number, label?: string) => {
    if (!isAdmin || actionBusyUid) return;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    const baseMs = target.active && target.expiresAtMs > Date.now() ? target.expiresAtMs : Date.now();
    const cappedMs = Math.min(addMs, MAX_DURATION_MS);
    const nextExpiresAtMs = Math.floor(baseMs + cappedMs);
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
    await handleAddDuration(target, parsed.ms, parsed.label);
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

      const baseMs = target.active && target.expiresAtMs > Date.now() ? target.expiresAtMs : Date.now();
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

  const handleBindDevice = async (target: UserProfile, device: DeviceRecord) => {
    if (!isAdmin || actionBusyUid) return;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    try {
      if (device.blocked) {
        await updateDoc(doc(db, 'users', target.uid, 'devices', device.deviceId), {
          blocked: false,
          lastSeenAt: serverTimestamp(),
        });
      }
      await updateDoc(doc(db, 'users', target.uid), {
        activeDeviceId: device.deviceId,
        activeDeviceLabel: device.label,
        updatedAt: serverTimestamp(),
      });
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? { ...u, activeDeviceId: device.deviceId, activeDeviceLabel: device.label }
            : u
        )
      );
      setUserDevicesMap((prev) => ({
        ...prev,
        [target.uid]: (prev[target.uid] || []).map((d) =>
          d.deviceId === device.deviceId ? { ...d, blocked: false } : d
        ),
      }));
      setPanelSuccess(`Ahora "${device.label}" es el único dispositivo autorizado.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo vincular este dispositivo.');
    } finally {
      setActionBusyUid(null);
    }
  };

  const handleReleaseActiveDevice = async (target: UserProfile) => {
    if (!isAdmin || actionBusyUid) return;
    setActionBusyUid(target.uid);
    setPanelError(null);
    setPanelSuccess(null);
    try {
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
      setPanelSuccess(`Dispositivo liberado para ${target.email}.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        // Logged structured error above
      }
      setPanelError('No se pudo liberar el dispositivo.');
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
  const ownAccessCode = user ? profile?.accessCode || generateAccessCode(user.uid) : '';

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
      className="fixed inset-0 z-[10002] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-[#3f3f4e] bg-[#252531] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3a3a47] bg-[#1f1f2a] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-bold tracking-tight text-white">
              Dueño Moderator CRXZ
            </h3>
            <p className="mt-0.5 text-xs text-[#a8a8b3]">
              {isAdmin ? 'Panel de desarrollador, tiempo y dispositivos' : 'Estado de acceso e historial'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-[#a8a8b3] transition-colors hover:bg-[#353542] hover:text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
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
            <div className="flex flex-col gap-4">
              {/* Signed-in user summary */}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#3a3a47] bg-[#1e1e26] p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Usuario'}
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#464554]">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 text-[#7b7a8a]">
                        <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                      </svg>
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">
                      {user.displayName || profile?.displayName || 'Usuario'}
                    </div>
                    <div className="truncate text-xs text-[#a8a8b3]">{user.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="shrink-0 cursor-pointer rounded-md border border-[#3f3f4e] bg-[#2a2a36] px-3 py-1.5 text-xs font-semibold text-[#d7d7d9] transition-colors hover:bg-[#353542]"
                >
                  Salir
                </button>
              </div>

              {(authError || panelError) && (
                <div className="rounded-md border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {authError || panelError}
                </div>
              )}

              {panelSuccess && (
                <div className="rounded-md border border-[#10b981]/40 bg-[#10b981]/10 px-3 py-2 text-xs text-[#6ee7b7]">
                  {panelSuccess}
                </div>
              )}

              {/* Own status bar (for everyone; read-only for regular users) */}
              {!isAdmin && (
                <div className="rounded-lg border border-[#3a3a47] bg-[#2d2d3a] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#a8a8b3]">Estado de tu cuenta</span>
                    <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${ownStatus.tone}`}>
                      {ownStatus.label}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-[#a8a8b3]">Tiempo restante</div>
                      <div className="mt-0.5 text-xl font-bold text-white">
                        {ownMsLeft > 0 ? formatRemaining(ownMsLeft) : 'Sin tiempo activo'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-[#a8a8b3]">Consultas registradas</div>
                      <div className="mt-0.5 text-sm font-semibold text-[#d7d7d9]">
                        {profile?.totalQueries ?? 0}
                      </div>
                    </div>
                  </div>
                  {profile && profile.expiresAtMs > 0 && (
                    <div className="mt-2 text-[11px] text-[#a8a8b3]">
                      Vencimiento: <span className="text-[#d7d7d9]">{formatExpiryDate(profile.expiresAtMs)}</span>
                    </div>
                  )}
                  {profile?.activeDeviceLabel && (
                    <div className="mt-1.5 text-[11px] text-[#a8a8b3]">
                      Dispositivo autorizado:{' '}
                      <span className="font-medium text-[#d7d7d9]">{profile.activeDeviceLabel}</span>
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-[#3f3f4e] bg-[#1e1e26] px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-[#a8a8b3]">
                        Tu código
                      </div>
                      <div className="text-sm font-bold tracking-widest text-white">
                        {ownAccessCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyOwnCode()}
                      className="shrink-0 cursor-pointer rounded border border-[#3f3f4e] bg-[#2a2a38] px-2.5 py-1 text-[11px] font-semibold text-white hover:border-[#e4372e]"
                    >
                      {copiedOwnCode ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <p className="mt-3 text-[11px] text-[#9c9ca6]">
                    Solo el dueño puede activar o modificar tu tiempo de acceso. Tu cuenta está vinculada a un solo dispositivo.
                  </p>
                </div>
              )}

              {/* Admin tabs */}
              {isAdmin && (
                <div className="flex items-center gap-2 border-b border-[#3a3a47] pb-2">
                  <button
                    type="button"
                    onClick={() => setAdminTab('usuarios')}
                    className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      adminTab === 'usuarios'
                        ? 'border-[#e4372e] bg-[#e4372e] text-white'
                        : 'border-[#3f3f4e] bg-[#1e1e26] text-[#d7d7d9] hover:bg-[#353542]'
                    }`}
                  >
                    Usuarios ({usersList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('mi-historial')}
                    className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      adminTab === 'mi-historial'
                        ? 'border-[#e4372e] bg-[#e4372e] text-white'
                        : 'border-[#3f3f4e] bg-[#1e1e26] text-[#d7d7d9] hover:bg-[#353542]'
                    }`}
                  >
                    Mi historial
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void (adminTab === 'usuarios' ? refreshUsersList() : refreshOwnQueries())
                    }
                    className="ml-auto cursor-pointer rounded-md border border-[#3f3f4e] bg-[#1e1e26] px-2.5 py-1.5 text-[11px] font-medium text-[#d7d7d9] hover:bg-[#353542]"
                  >
                    Actualizar
                  </button>
                </div>
              )}

              {/* Admin Users Management */}
              {isAdmin && adminTab === 'usuarios' && (
                <div className="flex flex-col gap-3">
                  <form
                    onSubmit={(e) => void handleActivateByCode(e)}
                    className="rounded-lg border border-[#e4372e]/35 bg-[#1b1b25] p-3.5"
                  >
                    <div className="mb-2 text-xs font-bold text-white">
                      Activar usuario por código (1 seg hasta 365 días)
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        placeholder="CRXZ-A7K29M"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                        className="h-9 flex-1 rounded border border-[#3f3f4e] bg-[#353542] px-3 text-xs font-semibold uppercase tracking-wider text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9c9ca6] outline-none focus:border-[#e4372e]"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Cant."
                          value={codeAmount}
                          onChange={(e) => setCodeAmount(e.target.value.replace(/\D/g, ''))}
                          className="h-9 w-[66px] rounded border border-[#3f3f4e] bg-[#353542] px-2 text-center text-xs font-semibold text-white outline-none focus:border-[#e4372e]"
                        />
                        <select
                          value={codeUnit}
                          onChange={(e) => setCodeUnit(e.target.value as DurationUnit)}
                          className="h-9 rounded border border-[#3f3f4e] bg-[#353542] px-2 text-xs font-medium text-white outline-none focus:border-[#e4372e]"
                        >
                          <option value="s">Segundos</option>
                          <option value="m">Minutos</option>
                          <option value="h">Horas</option>
                          <option value="d">Días</option>
                        </select>
                        <button
                          type="submit"
                          disabled={activatingByCode}
                          className="h-9 shrink-0 cursor-pointer rounded border-none bg-[#e4372e] px-3.5 text-xs font-bold text-white hover:bg-[#cf2f27] disabled:opacity-50"
                        >
                          {activatingByCode ? '...' : 'Activar'}
                        </button>
                      </div>
                    </div>
                  </form>

                  {usersLoading ? (
                    <div className="py-6 text-center text-xs text-[#a8a8b3]">Cargando usuarios...</div>
                  ) : usersList.length === 0 ? (
                    <div className="rounded-lg border border-[#3a3a47] bg-[#1e1e26] py-6 text-center text-xs text-[#a8a8b3]">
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
                          className="rounded-lg border border-[#3a3a47] bg-[#1e1e26] p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-semibold text-white">
                                  {u.displayName || 'Sin nombre'}
                                </span>
                                {uIsAdmin && (
                                  <span className="rounded border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#fcd34d]">
                                    Admin
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-xs text-[#a8a8b3]">{u.email}</div>
                              <div className="mt-1 inline-block rounded border border-[#3f3f4e] bg-[#252531] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#d7d7d9]">
                                {uCode}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${uStatus.tone}`}
                            >
                              {uStatus.label}
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8b8c2]">
                            <span>
                              Tiempo:{' '}
                              <strong className="text-white">
                                {uIsAdmin
                                  ? 'Ilimitado'
                                  : uMsLeft > 0
                                    ? formatRemaining(uMsLeft)
                                    : '0s'}
                              </strong>
                            </span>
                            <span>
                              Consultas:{' '}
                              <strong className="text-white">{u.totalQueries ?? 0}</strong>
                            </span>
                          </div>

                          {!uIsAdmin && (
                            <div className="mt-1.5 text-[11px] text-[#9c9ca6]">
                              Dispositivo autorizado:{' '}
                              <span className="font-medium text-[#d7d7d9]">
                                {u.activeDeviceLabel || 'Sin vincular'}
                              </span>
                            </div>
                          )}

                          {!uIsAdmin && (
                            <div className="mt-3 flex flex-col gap-2 border-t border-[#323240] pt-3">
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
                                    className="cursor-pointer rounded border border-[#3f3f4e] bg-[#2a2a38] px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:border-[#e4372e] hover:bg-[#353546] disabled:opacity-50"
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
                                  className="h-8 min-w-[72px] flex-1 rounded border border-[#3f3f4e] bg-[#353542] px-2.5 text-xs text-white placeholder:text-[#9c9ca6] outline-none focus:border-[#e4372e]"
                                />
                                <select
                                  value={uUnit}
                                  onChange={(e) =>
                                    setCustomUnitByUid((prev) => ({
                                      ...prev,
                                      [u.uid]: e.target.value as DurationUnit,
                                    }))
                                  }
                                  className="h-8 rounded border border-[#3f3f4e] bg-[#353542] px-2 text-xs text-white outline-none focus:border-[#e4372e]"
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
                                  className="h-8 shrink-0 cursor-pointer rounded border-none bg-[#e4372e] px-3 text-xs font-semibold text-white hover:bg-[#cf2f27] disabled:opacity-50"
                                >
                                  Añadir
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeactivateUser(u)}
                                  className="cursor-pointer rounded border border-[#3f3f4e] bg-[#2a2a38] px-2.5 py-1 text-[11px] font-semibold text-[#d7d7d9] transition-colors hover:border-[#e4372e] hover:text-white disabled:opacity-50"
                                >
                                  Quitar tiempo
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleBlockAccount(u)}
                                  className={`cursor-pointer rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                    u.blocked
                                      ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#6ee7b7] hover:bg-[#10b981] hover:text-white'
                                      : 'border-[#e4372e]/50 bg-[#e4372e]/15 text-[#fca5a5] hover:bg-[#e4372e] hover:text-white'
                                  }`}
                                >
                                  {u.blocked ? 'Desbloquear cuenta' : 'Bloquear cuenta'}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Dispositivos (solo 1 dispositivo permitido) */}
                          {!uIsAdmin && (
                            <div className="mt-2.5 border-t border-[#323240] pt-2.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleUserDevices(u.uid)}
                                className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-0 text-xs font-semibold text-[#d7d7d9] hover:text-white"
                              >
                                <span>
                                  {isDevicesExpanded ? 'Ocultar dispositivos' : 'Ver dispositivos'}
                                </span>
                                <span className="text-[10px] text-[#a8a8b3]">
                                  {isDevicesExpanded ? '▲' : '▼'}
                                </span>
                              </button>

                              {isDevicesExpanded && (
                                <div className="mt-2.5 flex flex-col gap-1.5">
                                  {u.activeDeviceId && (
                                    <div className="flex items-center justify-between rounded border border-[#10b981]/30 bg-[#10b981]/10 px-2.5 py-1.5 text-[11px] text-[#6ee7b7]">
                                      <span className="truncate">
                                        Vinculado: <strong>{u.activeDeviceLabel || u.activeDeviceId}</strong>
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleReleaseActiveDevice(u)}
                                        className="ml-2 shrink-0 cursor-pointer rounded border border-[#10b981]/40 bg-transparent px-2 py-0.5 text-[10px] font-semibold text-[#6ee7b7] hover:bg-[#10b981]/20 disabled:opacity-50"
                                      >
                                        Liberar
                                      </button>
                                    </div>
                                  )}

                                  {userDevicesLoadingUid === u.uid ? (
                                    <div className="py-2 text-xs text-[#a8a8b3]">
                                      Cargando dispositivos...
                                    </div>
                                  ) : uDevices.length === 0 ? (
                                    <div className="py-2 text-xs text-[#9c9ca6]">
                                      Aún no hay dispositivos registrados.
                                    </div>
                                  ) : (
                                    uDevices.map((dev) => {
                                      const isBound = u.activeDeviceId === dev.deviceId;
                                      return (
                                        <div
                                          key={dev.deviceId}
                                          className="flex flex-col gap-2 rounded border border-[#323240] bg-[#252531] px-2.5 py-2 text-xs"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="truncate font-semibold text-white">
                                                {dev.label}
                                              </div>
                                              <div className="text-[10px] text-[#9c9ca6]">
                                                {dev.screen} · {dev.timezone} · {formatTimestamp(dev.lastSeenAt)}
                                              </div>
                                            </div>
                                            <span
                                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                                dev.blocked
                                                  ? 'border-[#e4372e]/50 bg-[#e4372e]/20 text-[#fca5a5]'
                                                  : isBound
                                                    ? 'border-[#10b981]/40 bg-[#10b981]/10 text-[#6ee7b7]'
                                                    : 'border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[#fcd34d]'
                                              }`}
                                            >
                                              {dev.blocked
                                                ? 'Bloqueado'
                                                : isBound
                                                  ? 'Autorizado'
                                                  : 'Otro'}
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap gap-1.5">
                                            {!isBound && !dev.blocked && (
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => void handleBindDevice(u, dev)}
                                                className="cursor-pointer rounded border border-[#10b981]/40 bg-[#10b981]/15 px-2 py-0.5 text-[10px] font-semibold text-[#6ee7b7] hover:bg-[#10b981] hover:text-white disabled:opacity-50"
                                              >
                                                Autorizar este
                                              </button>
                                            )}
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
                                              className="cursor-pointer rounded border border-[#3f3f4e] bg-transparent px-2 py-0.5 text-[10px] text-[#a8a8b3] hover:border-[#e4372e] hover:text-[#fca5a5] disabled:opacity-50"
                                            >
                                              Eliminar
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Historial de consultas */}
                          <div className="mt-2.5 border-t border-[#323240] pt-2.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleUserHistory(u.uid)}
                              className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-0 text-xs font-semibold text-[#d7d7d9] hover:text-white"
                            >
                              <span>{isExpanded ? 'Ocultar historial' : 'Ver historial de consultas'}</span>
                              <span className="text-[10px] text-[#a8a8b3]">
                                {isExpanded ? '▲' : '▼'}
                              </span>
                            </button>

                            {isExpanded && (
                              <div className="mt-2.5 flex flex-col gap-1.5">
                                {userQueriesLoadingUid === u.uid ? (
                                  <div className="py-2 text-xs text-[#a8a8b3]">Cargando historial...</div>
                                ) : uQueries.length === 0 ? (
                                  <div className="py-2 text-xs text-[#9c9ca6]">
                                    Sin consultas registradas.
                                  </div>
                                ) : (
                                  uQueries.map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex items-center justify-between gap-2 rounded border border-[#323240] bg-[#252531] px-2.5 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate font-semibold text-white">
                                          {item.nickname}{' '}
                                          <span className="font-normal text-[#a8a8b3]">
                                            ({item.playerId})
                                          </span>
                                        </div>
                                        <div className="text-[10px] text-[#9c9ca6]">
                                          {item.server} · {formatTimestamp(item.createdAt)}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteQueryItem(u.uid, item.id)}
                                        title="Eliminar consulta"
                                        className="shrink-0 cursor-pointer rounded border border-[#3f3f4e] bg-transparent px-2 py-1 text-[10px] text-[#fca5a5] hover:border-[#e4372e] hover:bg-[#e4372e]/20"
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
              )}

              {/* Own history (regular user always, admin when on mi-historial tab) */}
              {(!isAdmin || adminTab === 'mi-historial') && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[#d7d7d9]">
                      Historial de consultas ({ownQueries.length})
                    </h4>
                    {!isAdmin && (
                      <button
                        type="button"
                        onClick={() => void refreshOwnQueries()}
                        className="cursor-pointer rounded border border-[#3f3f4e] bg-[#1e1e26] px-2 py-1 text-[11px] text-[#d7d7d9] hover:bg-[#353542]"
                      >
                        Actualizar
                      </button>
                    )}
                  </div>
                  {ownQueriesLoading ? (
                    <div className="py-5 text-center text-xs text-[#a8a8b3]">Cargando historial...</div>
                  ) : ownQueries.length === 0 ? (
                    <div className="rounded-lg border border-[#3a3a47] bg-[#1e1e26] py-5 text-center text-xs text-[#9c9ca6]">
                      No tienes consultas registradas todavía.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {ownQueries.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#3a3a47] bg-[#1e1e26] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-white">
                              {item.nickname}{' '}
                              <span className="font-normal text-[#a8a8b3]">({item.playerId})</span>
                            </div>
                            <div className="text-[10px] text-[#9c9ca6]">
                              {item.server} · {formatTimestamp(item.createdAt)}
                            </div>
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteQueryItem(user.uid, item.id)}
                              className="shrink-0 cursor-pointer rounded border border-[#3f3f4e] bg-transparent px-2 py-1 text-[10px] text-[#fca5a5] hover:border-[#e4372e] hover:bg-[#e4372e]/20"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
