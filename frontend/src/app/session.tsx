import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Role } from './platform';

/**
 * Sesión mínima para elegir shell y rutas.
 * Temporal: FE2 (login y perfil) la reemplazará por el *store* de sesión en `core/store`,
 * que dará el rol, la zona y el turno reales tras el inicio de turno (P01).
 */
export interface SessionValue {
  role: Role;
  zone: string | null;
  shift: string | null;
  setRole: (role: Role) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

interface SessionProviderProps {
  children: ReactNode;
  initialRole?: Role;
  zone?: string | null;
  shift?: string | null;
}

export function SessionProvider({
  children,
  initialRole = 'operario',
  zone = null,
  shift = null,
}: SessionProviderProps) {
  const [role, setRole] = useState<Role>(initialRole);
  const value = useMemo(() => ({ role, zone, shift, setRole }), [role, zone, shift]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession debe usarse dentro de <SessionProvider>.');
  }
  return context;
}
