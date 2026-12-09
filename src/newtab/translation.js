import { storage } from './shared/index.js';

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const MAX_SEGMENT_LENGTH = 2600;
const SINGLE_OPENAI_REQUEST_LIMIT = 6000;

const TRANSLATION_LANGUAGES = [
  { labelKey: 'translationLangAuto', value: 'auto', source: true, target: false },
  { labelKey: 'translationLangChinese', value: 'zh', source: true, target: true },
  { labelKey: 'translationLangEnglish', value: 'en', source: true, target: true },
  { labelKey: 'translationLangJapanese', value: 'ja', source: true, target: true },
  { labelKey: 'translationLangKorean', value: 'ko', source: true, target: true },
  { labelKey: 'translationLangFrench', value: 'fr', source: true, target: true },
  { labelKey: 'translationLangGerman', value: 'de', source: true, target: true },
  { labelKey: 'translationLangSpanish', value: 'es', source: true, target: true },
  { labelKey: 'translationLangItalian', value: 'it', source: true, target: true },
  { labelKey: 'translationLangPortuguese', value: 'pt', source: true, target: true },
  { labelKey: 'translationLangRussian', value: 'ru', source: true, target: true },
];

const DEFAULT_TRANSLATION_PROMPT =
  'Translate from {{sourceLang}} to {{targetLang}} naturally. Preserve formatting and line breaks. Output only the translated text.';

const getDefaultTranslationConfig = () => ({
  baseUrl: DEFAULT_OPENAI_BASE_URL,
  model: DEFAULT_OPENAI_MODEL,
  apiKey: '',
  systemPrompt: DEFAULT_TRANSLATION_PROMPT,
  defaultSourceLang: 'auto',
  defaultTargetLang: 'zh',
});

const pickLegacyOpenAIService = (raw = {}) => {
  if (!Array.isArray(raw.services) || !raw.services.length) return null;
  return (
    raw.services.find((service) => service?.id === raw.activeServiceId && service?.provider !== 'deeplx') ||
    raw.services.find((service) => service?.provider !== 'deeplx') ||
    null
  );
};

const normalizeTranslationConfig = (config = {}) => {
  const raw = config && typeof config === 'object' ? config : {};
  const defaults = getDefaultTranslationConfig();
  const legacyService = pickLegacyOpenAIService(raw);
  const resolvedBaseUrl =
    raw.baseUrl !== undefined
      ? raw.baseUrl
      : raw.baseURL !== undefined
        ? raw.baseURL
        : (legacyService?.baseUrl ?? defaults.baseUrl);
  const resolvedModel = raw.model !== undefined ? raw.model : (legacyService?.model ?? defaults.model);
  const resolvedApiKey = raw.apiKey !== undefined ? raw.apiKey : (legacyService?.apiKey ?? defaults.apiKey);

  return {
    baseUrl: String(resolvedBaseUrl ?? '').trim(),
    model: String(resolvedModel ?? '').trim(),
    apiKey: String(resolvedApiKey ?? ''),
    systemPrompt:
      typeof raw.systemPrompt === 'string' && raw.systemPrompt.trim() ? raw.systemPrompt : defaults.systemPrompt,
    defaultSourceLang:
      typeof raw.defaultSourceLang === 'string' && raw.defaultSourceLang.trim()
        ? raw.defaultSourceLang
        : defaults.defaultSourceLang,
    defaultTargetLang:
      typeof raw.defaultTargetLang === 'string' && raw.defaultTargetLang.trim()
        ? raw.defaultTargetLang
        : defaults.defaultTargetLang,
  };
};

/** Resolve any OpenAI-compatible base URL into its /chat/completions endpoint URL. */
const buildOpenAIChatCompletionsUrl = (baseUrl = '') => {
  try {
    const url = new URL(String(baseUrl || '').trim());
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    let path = url.pathname.replace(/\/+$/, '');
    if (!path.endsWith('/chat/completions')) {
      path = path ? `${path}/chat/completions` : '/v1/chat/completions';
    }
    url.pathname = path;
    return url.toString();
  } catch {
    return '';
  }
};

const resolveTranslationEndpointUrl = (config) => buildOpenAIChatCompletionsUrl(config?.baseUrl);

/** Synchronously validate translation config and return localized error keys when invalid. */
const validateTranslationConfig = (config) => {
  const endpointUrl = resolveTranslationEndpointUrl(config);
  if (!endpointUrl) {
    return { valid: false, reasonKey: 'translationErrorInvalidUrl', endpointUrl: '' };
  }
  if (!String(config?.model || '').trim()) {
    return { valid: false, reasonKey: 'translationErrorMissingModel', endpointUrl };
  }
  return { valid: true, reasonKey: '', endpointUrl };
};

/** Render a translation system prompt template with readable source/target language labels. */
const renderTranslationPrompt = (template, { sourceLang = 'auto', targetLang = 'zh' } = {}) => {
  const labels = {
    auto: 'detected source language',
    zh: 'Chinese',
    en: 'English',
    ja: 'Japanese',
    ko: 'Korean',
    fr: 'French',
    de: 'German',
    es: 'Spanish',
    it: 'Italian',
    pt: 'Portuguese',
    ru: 'Russian',
  };
  return String(template || DEFAULT_TRANSLATION_PROMPT)
    .replace(/\{\{sourceLang\}\}/g, labels[sourceLang] || sourceLang)
    .replace(/\{\{targetLang\}\}/g, labels[targetLang] || targetLang);
};

const parseOpenAIResponse = (rawBody) => {
  let body;
  try {
    body = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
  } catch {
    throw new Error('Invalid OpenAI response JSON');
  }
  if (body?.error) {
    throw new Error(body.error.message || 'OpenAI request failed');
  }
  const content = body?.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.map((part) => part?.text || '').join('') : content;
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Missing OpenAI response text');
  }
  return text;
};

const getTranslationConfig = async () => normalizeTranslationConfig(await storage.get('translationConfig'));

const saveTranslationConfig = async (config = {}) => {
  const nextConfig = normalizeTranslationConfig(config);
  await storage.set('translationConfig', nextConfig);
  return nextConfig;
};

const extensionFetch = (payload) =>
  new Promise((resolve, reject) => {
    const fallbackFetch = () => {
      fetch(payload.url, {
        method: payload.method || 'GET',
        headers: payload.headers || {},
        body: payload.body || null,
        cache: 'no-store',
      })
        .then(async (response) => ({
          ok: response.ok,
          status: response.status,
          statusText: response.statusText,
          text: await response.text(),
        }))
        .then(resolve)
        .catch((error) => reject(new Error(error?.message || 'Network request failed')));
    };

    if (typeof chrome === 'undefined' || typeof chrome.runtime?.sendMessage !== 'function') {
      fallbackFetch();
      return;
    }

    chrome.runtime.sendMessage(
      {
        type: 'TRANSLATION_FETCH',
        payload,
      },
      (response) => {
        if (chrome.runtime.lastError) {
          const message = chrome.runtime.lastError.message || '';
          if (message.includes('message port closed') || message.includes('Receiving end does not exist')) {
            fallbackFetch();
            return;
          }

          reject(new Error(message));
          return;
        }

        resolve(response?.data || null);
      }
    );
  });

const splitOversizedText = (text, maxLength = MAX_SEGMENT_LENGTH) => {
  const result = [];
  let rest = text;

  while (rest.length > maxLength) {
    const windowText = rest.slice(0, maxLength);
    const breakIndex = Math.max(
      windowText.lastIndexOf('\n'),
      windowText.lastIndexOf('。'),
      windowText.lastIndexOf('. '),
      windowText.lastIndexOf('! '),
      windowText.lastIndexOf('? '),
      windowText.lastIndexOf('; ')
    );
    const splitAt = breakIndex > maxLength * 0.45 ? breakIndex + 1 : maxLength;
    result.push(rest.slice(0, splitAt));
    rest = rest.slice(splitAt);
  }

  if (rest) result.push(rest);
  return result;
};

const splitTranslationText = (text = '') => {
  const normalizedText = String(text || '');
  if (!normalizedText.trim()) return [];

  const chunks = normalizedText.split(/(\n{2,})/);
  const segments = [];

  for (const chunk of chunks) {
    if (!chunk) continue;
    if (/^\n{2,}$/.test(chunk)) {
      segments.push({ type: 'separator', text: chunk });
      continue;
    }

    for (const part of splitOversizedText(chunk)) {
      segments.push({ type: 'text', text: part });
    }
  }

  return segments;
};

const translateText = async ({
  text,
  sourceLang = 'auto',
  targetLang = 'zh',
  config = null,
  onProgress = null,
  fetchTransport = extensionFetch,
}) => {
  const resolvedConfig = normalizeTranslationConfig(config || (await getTranslationConfig()));
  const rawText = String(text || '');
  const segments =
    rawText.length <= SINGLE_OPENAI_REQUEST_LIMIT && rawText.trim()
      ? [{ type: 'text', text: rawText }]
      : splitTranslationText(rawText);
  const translatableSegments = segments.filter((segment) => segment.type === 'text' && segment.text.trim());
  const translatedSegments = [];
  let completed = 0;

  if (!translatableSegments.length) {
    return '';
  }

  const url = buildOpenAIChatCompletionsUrl(resolvedConfig.baseUrl);
  if (!url) throw new Error('Invalid translation URL');
  if (!resolvedConfig.model?.trim()) throw new Error('Translation model is required');

  const headers = { 'Content-Type': 'application/json' };
  if (resolvedConfig.apiKey?.trim()) headers.Authorization = `Bearer ${resolvedConfig.apiKey.trim()}`;

  for (const segment of segments) {
    if (segment.type !== 'text' || !segment.text.trim()) {
      translatedSegments.push(segment.text);
      continue;
    }

    const response = await fetchTransport({
      url,
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: resolvedConfig.model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content: renderTranslationPrompt(resolvedConfig.systemPrompt, { sourceLang, targetLang }),
          },
          { role: 'user', content: segment.text },
        ],
      }),
    });
    if (response?.permissionDenied) throw new Error('translationPermissionRequired');
    if (response?.error) throw new Error(response.error);
    if (!response?.ok) {
      let detail = String(response?.text || '')
        .trim()
        .slice(0, 200);
      try {
        detail = JSON.parse(response.text)?.error?.message || detail;
      } catch {
        // Non-JSON error bodies fall back to a truncated text excerpt.
      }
      throw new Error(`OpenAI request failed (HTTP ${response?.status})${detail ? `: ${detail}` : ''}`);
    }

    const translated = parseOpenAIResponse(response.text);
    completed += 1;
    onProgress?.({ completed, total: translatableSegments.length });
    translatedSegments.push(translated);
  }

  return translatedSegments.join('');
};

const testTranslationConfig = async (input = null) => {
  const options = input && ('config' in input || 'fetchTransport' in input) ? input : { config: input };
  const config = normalizeTranslationConfig(options.config || (await getTranslationConfig()));
  return translateText({
    text: 'Hello',
    sourceLang: 'en',
    targetLang: config.defaultTargetLang || 'zh',
    ...options,
    config,
  });
};

export {
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_MODEL,
  DEFAULT_TRANSLATION_PROMPT,
  TRANSLATION_LANGUAGES,
  buildOpenAIChatCompletionsUrl,
  extensionFetch,
  getDefaultTranslationConfig,
  getTranslationConfig,
  normalizeTranslationConfig,
  parseOpenAIResponse,
  renderTranslationPrompt,
  resolveTranslationEndpointUrl,
  saveTranslationConfig,
  splitTranslationText,
  testTranslationConfig,
  translateText,
  validateTranslationConfig,
};
