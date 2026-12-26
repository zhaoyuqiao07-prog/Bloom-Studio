import type { GenerateMessagePayload, GenerateMessageResponse } from '../src/lib/types';
import { buildDeepSeekPrompt, clampMessage, composeLocalMessage } from '../src/lib/localMessages';

export { composeLocalMessage };

function cleanModelOutput(raw: string): string {
  let text = raw.trim();
  text = text.replace(/^```[a-z]*\s*/i, '').replace(/```$/i, '').trim();
  // strip wrapping quotes if the whole message is quoted
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith('“') && text.endsWith('”'))) {
    text = text.slice(1, -1).trim();
  }
  text = text.replace(/^(message|留言|gift card message)\s*[:：]\s*/i, '').trim();
  return clampMessage(text);
}

export async function generateMessage(payload: GenerateMessagePayload): Promise<GenerateMessageResponse> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return {
      message: composeLocalMessage(payload),
      provider: 'local',
      note: 'DEEPSEEK_API_KEY is not configured; using offline inspiration templates.',
    };
  }

  const baseUrl = (process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(/\/$/, '');
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
  const { system, user } = buildDeepSeekPrompt(payload);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.95,
        max_tokens: 220,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`DeepSeek responded ${res.status}: ${detail.slice(0, 200)}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('DeepSeek returned an empty message.');
    return { message: cleanModelOutput(content), provider: 'deepseek' };
  } catch (error) {
    console.error('[messages] DeepSeek generation failed, falling back to offline inspiration:', error);
    return {
      message: composeLocalMessage(payload),
      provider: 'local',
      note: 'DeepSeek was unavailable; using offline inspiration templates.',
    };
  } finally {
    clearTimeout(timer);
  }
}
