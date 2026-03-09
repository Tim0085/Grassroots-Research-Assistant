const SESSION_KEY_PREFIX = "interview_session";

export function buildSessionStorageKey(shareCode: string) {
  return `${SESSION_KEY_PREFIX}:${shareCode}`;
}
