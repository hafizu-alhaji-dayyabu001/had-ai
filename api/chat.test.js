import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTextFromResponse, getModelPool, normalizeContents, normalizeSystemInstruction } from './chat.js';

test('uses a valid Gemini fallback model pool', () => {
  const models = getModelPool();
  assert.deepEqual(models, ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
});

test('extracts text from Gemini candidate parts', () => {
  const text = extractTextFromResponse({
    candidates: [
      { content: { parts: [{ text: 'Hello' }, { text: 'World' }, { inlineData: { data: 'abc' } }] } },
      { content: { parts: [{ text: 'Again' }] } }
    ]
  });

  assert.equal(text, 'Hello\nWorld\nAgain');
});

test('normalizes system instructions from multiple input shapes', () => {
  assert.deepEqual(normalizeSystemInstruction('Be concise'), { parts: [{ text: 'Be concise' }] });
  assert.deepEqual(normalizeSystemInstruction({ text: 'Be helpful' }), { parts: [{ text: 'Be helpful' }] });
  assert.deepEqual(normalizeSystemInstruction([{ text: 'A' }, { text: 'B' }]), { parts: [{ text: 'A' }, { text: 'B' }] });
});

test('normalizes and removes invalid chat contents', () => {
  assert.deepEqual(normalizeContents(['Hello', '', null, { text: 'Hi', role: 'model' }]), [
    { role: 'user', parts: [{ text: 'Hello' }] },
    { role: 'model', parts: [{ text: 'Hi' }] }
  ]);
});

test('converts frontend messages to Gemini contents', () => {
  assert.deepEqual(normalizeContents(undefined, [
    { role: 'user', content: 'What is malaria?' },
    { role: 'assistant', content: 'A mosquito-borne disease.' }
  ]), [
    { role: 'user', parts: [{ text: 'What is malaria?' }] },
    { role: 'model', parts: [{ text: 'A mosquito-borne disease.' }] }
  ]);
});
