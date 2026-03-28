function maskBaseUrl(value: string | undefined) {
  if (!value) {
    return "<empty>";
  }

  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}`;
  } catch {
    return "<invalid>";
  }
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const tinyFishKeyLoaded = Boolean(process.env.TINYFISH_API_KEY);
  const openAiKeyLoaded = Boolean(process.env.OPENAI_API_KEY);
  const tinyFishBaseUrl = maskBaseUrl(process.env.TINYFISH_API_BASE_URL);

  console.info(
    `[phishCentral] Runtime env check: TINYFISH_API_KEY=${tinyFishKeyLoaded ? "loaded" : "missing"}, TINYFISH_API_BASE_URL=${tinyFishBaseUrl}, OPENAI_API_KEY=${openAiKeyLoaded ? "loaded" : "missing"}`,
  );
}
