export const PG_USER: string;
export const PG_HOST: string;
export function pgBin(name: string): string;
export function clusterUrl(port: number, database: string): string;
export function freePort(): Promise<number>;
export function initCluster(dataDir: string): boolean;
export function isRunning(dataDir: string): boolean;
export function runningPort(dataDir: string): number;
export function startCluster(
  dataDir: string,
  options: { port: number; settings?: Record<string, string | number> },
): void;
export function stopCluster(dataDir: string, mode?: 'smart' | 'fast' | 'immediate'): boolean;
export function startTemporaryCluster(): Promise<{
  dataDir: string;
  port: number;
  url: string;
  stop: () => void;
}>;
