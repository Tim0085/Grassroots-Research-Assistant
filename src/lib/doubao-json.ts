function normalizeJsonContent(value: string) {
  return value.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
}

function tryParseJsonObject<T extends object>(value: string) {
  if (!value.trim()) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as T;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    return null;
  }

  return null;
}

function extractFirstJsonObject(value: string) {
  const source = normalizeJsonContent(value);
  let startIndex = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{") {
      if (depth === 0) {
        startIndex = index;
      }
      depth += 1;
      continue;
    }

    if (char === "}") {
      if (depth === 0) {
        continue;
      }

      depth -= 1;
      if (depth === 0 && startIndex >= 0) {
        return source.slice(startIndex, index + 1);
      }
    }
  }

  return null;
}

export function parseDoubaoJsonResponse<T extends object>(value: string): T {
  const normalized = normalizeJsonContent(value);
  const direct = tryParseJsonObject<T>(normalized);
  if (direct) {
    return direct;
  }

  const extracted = extractFirstJsonObject(normalized);
  if (extracted) {
    const parsed = tryParseJsonObject<T>(extracted);
    if (parsed) {
      return parsed;
    }
  }

  throw new Error(`Unable to parse Doubao JSON response: ${normalized.slice(0, 240)}`);
}
