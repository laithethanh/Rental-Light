export const ROLE_SCOPE_LABELS: Readonly<Record<string, string>> = {
  platform: "Toàn hệ thống",
  self: "Dữ liệu của mình",
};

export const getRoleScopeLabel = (scope: string): string =>
  ROLE_SCOPE_LABELS[scope] ?? scope;
