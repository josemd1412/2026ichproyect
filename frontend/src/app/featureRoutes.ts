import type { ReactNode } from 'react';
import type { Platform, Role } from './platform';

/**
 * Registro automático de rutas por feature (grafo §4.3).
 *
 * Cada feature crea `src/features/<feature>/routes.tsx` y exporta sus rutas, ya sea como
 * `export const routes: FeatureRoute[]` o como `export default`. El router las descubre con
 * `import.meta.glob`, así que agregar una feature no exige editar ningún archivo central.
 *
 * ```tsx
 * // src/features/operario/routes.tsx
 * import type { FeatureRoute } from '../../app/featureRoutes';
 * import { MainScreen } from './P02MainScreen';
 *
 * export const routes: FeatureRoute[] = [
 *   { path: '/operario', title: 'Mantén para hablar', element: <MainScreen />,
 *     roles: ['operario'], platforms: ['mobile'] },
 * ];
 * ```
 */
export interface FeatureRoute {
  /** Ruta absoluta, por ejemplo `/operario/reportes`. */
  path: string;
  element: ReactNode;
  /** Título visible en la navegación (español). Si falta, la ruta no aparece en los menús. */
  title?: string;
  /** Roles que pueden abrirla. Sin valor: todos. */
  roles?: readonly Role[];
  /** Interfaces en las que existe. Sin valor: ambas. */
  platforms?: readonly Platform[];
  /** Oculta la cabecera del shell (p. ej., semáforo a pantalla completa P04 o emergencia P06). */
  fullScreen?: boolean;
}

export interface RegisteredRoute extends FeatureRoute {
  /** Nombre de la carpeta de la feature que la registró. */
  feature: string;
}

export interface FeatureRouteModule {
  routes?: readonly FeatureRoute[];
  default?: readonly FeatureRoute[];
}

const FEATURE_NAME = /features\/([^/]+)\/routes\.[jt]sx?$/;

/**
 * Convierte el resultado de `import.meta.glob(..., { eager: true })` en una lista de rutas.
 * Es una función pura para poder probarla con módulos de ejemplo.
 */
export function collectFeatureRoutes(
  modules: Record<string, FeatureRouteModule>,
): RegisteredRoute[] {
  const seen = new Map<string, string>();
  const result: RegisteredRoute[] = [];

  for (const [file, mod] of Object.entries(modules)) {
    const feature = FEATURE_NAME.exec(file)?.[1] ?? file;
    const routes = mod.routes ?? mod.default;
    if (!routes) {
      throw new Error(`La feature "${feature}" (${file}) no exporta "routes" ni un default.`);
    }
    for (const route of routes) {
      if (!route.path.startsWith('/')) {
        throw new Error(`La ruta "${route.path}" de "${feature}" debe empezar con "/".`);
      }
      const owner = seen.get(route.path);
      if (owner) {
        throw new Error(`La ruta "${route.path}" está registrada por "${owner}" y "${feature}".`);
      }
      seen.set(route.path, feature);
      result.push({ ...route, feature });
    }
  }

  return result.sort((a, b) => a.path.localeCompare(b.path));
}

/** Rutas de todas las features presentes en `src/features/*\/routes.tsx`. */
export function discoverFeatureRoutes(): RegisteredRoute[] {
  const modules = import.meta.glob<FeatureRouteModule>('../features/*/routes.{ts,tsx}', {
    eager: true,
  });
  return collectFeatureRoutes(modules);
}

/** ¿La ruta está disponible para este rol en esta interfaz? */
export function isRouteAllowed(route: FeatureRoute, role: Role, platform: Platform): boolean {
  const roleOk = !route.roles || route.roles.includes(role);
  const platformOk = !route.platforms || route.platforms.includes(platform);
  return roleOk && platformOk;
}
