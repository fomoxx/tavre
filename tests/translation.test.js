import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_MODEL,
  getDefaultTranslationConfig,
  normalizeTranslationConfig,
  buildOpenAIChatCompletionsUrl,
  renderTranslationPrompt,
  parseOpenAIResponse,
  translateText,
  resolveTranslationEndpointUrl,
  validateTranslationConfig,
  testTranslationConfig,
} from '../src/newtab/translation.js';

test('translation config normalization, legacy migration, and response handling', async () => {
  const defaults = getDefaultTranslationConfig();
  assert.equal(defaults.baseUrl, DEFAULT_OPENAI_BASE_URL);
  assert.equal(defaults.model, DEFAULT_OPENAI_MODEL);

  const migrated = normalizeTranslationConfig({
    activeServiceId: 'custom-openrouter',
    services: [
      { id: 'deeplx-default', provider: 'deeplx', baseUrl: 'https://api.deeplx.org/{{apiKey}}/translate' },
      {
        id: 'custom-openrouter',
        provider: 'openai',
        baseUrl: 'https://openrouter.ai/api/v1',
        model: 'openai/gpt-4o-mini',
        apiKey: 'sk-or-v1',
      },
    ],
  });
  assert.deepEqual(migrated, {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    apiKey: 'sk-or-v1',
    systemPrompt: defaults.systemPrompt,
    defaultSourceLang: 'auto',
    defaultTargetLang: 'zh',
  });

  assert.equal(
    buildOpenAIChatCompletionsUrl('https://openrouter.ai/api/v1/'),
    'https://openrouter.ai/api/v1/chat/completions'
  );
  assert.match(
    renderTranslationPrompt('', { sourceLang: 'auto', targetLang: 'ja' }),
    /detected source language.*Japanese/
  );
  assert.equal(parseOpenAIResponse({ choices: [{ message: { content: [{ text: 'hello' }] } }] }), 'hello');

  let payload;
  const result = await translateText({
    text: 'hi',
    config: getDefaultTranslationConfig(),
    fetchTransport: async (p) => {
      payload = p;
      return { ok: true, text: JSON.stringify({ choices: [{ message: { content: '你好' } }] }) };
    },
  });
  assert.equal(result, '你好');
  assert.equal(payload.headers.Authorization, undefined);

  await assert.rejects(
    translateText({
      text: 'hi',
      config: getDefaultTranslationConfig(),
      fetchTransport: async () => ({ permissionDenied: true }),
    }),
    /translationPermissionRequired/
  );
});

test('OpenAI endpoints preserve custom paths and report response errors', async () => {
  for (const [base, path] of [
    ['https://example.com', '/v1/chat/completions'],
    ['https://example.com/api/v1/', '/api/v1/chat/completions'],
    ['https://example.com/v1beta/openai', '/v1beta/openai/chat/completions'],
    ['https://example.com/v1/chat/completions', '/v1/chat/completions'],
  ]) {
    assert.equal(new URL(buildOpenAIChatCompletionsUrl(base)).pathname, path);
  }
  let calls = 0;
  await assert.rejects(
    translateText({
      text: 'one\n\ntwo',
      config: getDefaultTranslationConfig(),
      fetchTransport: async () => {
        calls++;
        return { ok: false, status: 400, text: '{"error":{"message":"bad model"}}' };
      },
    }),
    /bad model/
  );
  assert.equal(calls, 1);
});

test('OpenAI authorization and local optional-key configuration work with test transport', async () => {
  const response = { ok: true, text: JSON.stringify({ choices: [{ message: { content: '你好' } }] }) };
  for (const [config, expected] of [
    [{ baseUrl: 'https://example.com/v1', model: 'model', apiKey: 'secret' }, 'Bearer secret'],
    [{ baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:7b', apiKey: '' }, undefined],
  ]) {
    let payload;
    assert.equal(
      await testTranslationConfig({
        config,
        fetchTransport: async (request) => {
          payload = request;
          return response;
        },
      }),
      '你好'
    );
    assert.equal(payload.headers.Authorization, expected);
  }
});

test('OpenAI errors use JSON messages or plain text snippets', async () => {
  for (const [text, expected] of [
    ['plain failure', /plain failure/],
    ['{"error":{"message":"json failure"}}', /json failure/],
  ]) {
    await assert.rejects(
      translateText({
        text: 'hello',
        config: getDefaultTranslationConfig(),
        fetchTransport: async () => ({ ok: false, status: 429, text }),
      }),
      expected
    );
  }
});

test('translation source has no Chrome native translation APIs', async () => {
  const source = await readFile(new URL('../src/newtab/translation.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bTranslator\b|\bLanguageDetector\b|chrome\.ai/);
});

test('endpoint resolution and validation handle custom URLs and missing fields cleanly', () => {
  assert.equal(
    resolveTranslationEndpointUrl({ baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' }),
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
  );
  assert.equal(validateTranslationConfig({ baseUrl: 'not-a-url', model: 'm' }).reasonKey, 'translationErrorInvalidUrl');
  assert.equal(
    validateTranslationConfig({ baseUrl: 'https://api.openai.com/v1', model: '' }).reasonKey,
    'translationErrorMissingModel'
  );
  assert.deepEqual(validateTranslationConfig({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }), {
    valid: true,
    reasonKey: '',
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
  });
});
