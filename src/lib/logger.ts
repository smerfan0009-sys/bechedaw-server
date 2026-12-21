let consoleRedirect: typeof console = console;

// Allow test harness to redirect console.error if needed
export function setConsole(redirect: typeof console) {
  consoleRedirect = redirect;
}

export const logger = {
  error(message: string, ...optionalParams: unknown[]) {
    consoleRedirect.error(`[ERROR] ${message}`, ...optionalParams);
  },
};