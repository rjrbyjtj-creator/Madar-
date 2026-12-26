export type GeminiApiKeySource = {
  GEMINI_API_KEY?: string | null;
  GEMINI_API_KEY_2?: string | null;
  GEMINI_API_KEY_3?: string | null;
  GEMINI_API_KEY_4?: string | null;
  GEMINI_API_KEY_5?: string | null;
  GEMINI_API_KEY_6?: string | null;
  GEMINI_API_KEY_7?: string | null;
  "GEMINI_API_KEY-1"?: string | null;
};

/** Return configured Gemini keys in stable priority order. */
export function getConfiguredGeminiApiKeys(source: GeminiApiKeySource): string[] {
  const values = [
    source.GEMINI_API_KEY,
    source.GEMINI_API_KEY_2,
    source.GEMINI_API_KEY_3,
    source.GEMINI_API_KEY_4,
    source.GEMINI_API_KEY_5,
    source.GEMINI_API_KEY_6,
    source.GEMINI_API_KEY_7,
    source["GEMINI_API_KEY-1"],
  ];
  return [...new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))];
}
