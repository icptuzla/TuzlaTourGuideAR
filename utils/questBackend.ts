export interface QuestCompletionArgs {
  p_quest_id: string;
  p_qr_payload: string;
  p_lat: number | null;
  p_lon: number | null;
}

export interface QuestCompletionResult {
  ok: boolean;
  code?: string;
  xp_awarded?: number;
  xp_total?: number;
  level?: number;
}

export function isQuestCompletionResult(value: unknown): value is QuestCompletionResult {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !('ok' in value)) return false;
  return typeof value.ok === 'boolean';
}

export function getQuestCompletionArgs(
  questId: string,
  qrPayload: string,
  position: { lat: number; lon: number } | null,
): QuestCompletionArgs {
  return {
    p_quest_id: questId === 'palacinkara' ? 'palancinkara' : questId,
    p_qr_payload: qrPayload.trim(),
    p_lat: position?.lat ?? null,
    p_lon: position?.lon ?? null,
  };
}
