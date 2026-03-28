export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();

  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    }

    parsed.hash = "";
    return parsed.toString();
  } catch {
    try {
      const parsed = new URL(`https://${trimmed}`);
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return null;
    }
  }
}
