import type { GenerateMessagePayload, GenerateMessageResponse, Language, OccasionId, ToneId } from '../src/lib/types';
import { FLOWER_MAP } from '../src/data/flowers';

const MAX_MESSAGE = 280;

const OCCASION_EN: Record<OccasionId, string[]> = {
  birthday: [
    'Happy birthday! May your new year bloom as beautifully as these {flowers}.',
    'Wishing you a birthday full of small joys and big wishes come true — starting with these {flowers}.',
  ],
  thankyou: [
    'Thank you for everything you do. These {flowers} are a small way of saying it truly mattered.',
    'Just a little thank-you, carried by {flowers}. I am so grateful for you.',
  ],
  congratulations: [
    'Congratulations on this wonderful milestone! Here is to everything blooming beautifully next.',
    'You did it! Celebrating you today with these {flowers} and a heart full of pride.',
  ],
  getwell: [
    'Wishing you comfort and a speedy recovery. Let these {flowers} keep you company while you rest.',
    'Sending gentle thoughts and a little brightness — feel better soon, and take all the time you need.',
  ],
  anniversary: [
    'Happy anniversary to the person who makes every season sweeter.',
    'Another year of us, and still my favorite place is wherever you are. Happy anniversary.',
  ],
  graduation: [
    'Congratulations, graduate! The whole world is opening up like a spring garden.',
    'You worked so hard for this moment. Step forward proudly — and take these {flowers} with you.',
  ],
  justbecause: [
    'No occasion, no reason — just because you crossed my mind and deserved {flowers}.',
    'Just because. Because it is you, because it is today, and because I wanted to make you smile.',
  ],
  encouragement: [
    'You are doing better than you think. Take a breath, and let these {flowers} cheer you on.',
    'One step at a time. I believe in you, and I am saving you a seat to celebrate when this is done.',
  ],
  friendship: [
    'For my friend — thank you for being the kind of person who makes life bloom.',
    'Some people are like sunshine in a room. Thank you for being that person for me.',
  ],
};

const OCCASION_ZH: Record<OccasionId, string[]> = {
  birthday: [
    '祝你生日快乐，新的一岁像这些{flowers}一样自在盛放。',
    '生日快乐！愿你新的一岁，小小欢喜不断，大大愿望成真。',
  ],
  thankyou: [
    '谢谢你一直以来的用心，这些{flowers}是我小小的心意。',
    '一句谢谢或许不够，但还是想借这几枝{flowers}认真说给你听。',
  ],
  congratulations: [
    '恭喜你迎来这个闪闪发光的时刻，愿接下来的日子好事连连。',
    '你做到了！用这束{flowers}为你庆祝，也为你感到骄傲。',
  ],
  getwell: [
    '愿你早日康复，好好休息，让这些{flowers}陪你度过安静的日子。',
    '送去一点温柔的惦记，愿你快点好起来，慢慢来，不着急。',
  ],
  anniversary: [
    '纪念日快乐，谢谢你让每一个平凡的日子都值得纪念。',
    '又一起走过一年，最好的地方，依然是有你在的地方。',
  ],
  graduation: [
    '毕业快乐！愿你带着勇气和好奇，走向更辽阔的天地。',
    '这一路辛苦了。带着这束{flowers}，自信地往前走吧。',
  ],
  justbecause: [
    '没有特别的理由，只是突然想起你，想把这几枝{flowers}送给你。',
    '就是想送你一束花。因为是你，因为是今天，因为想看你笑。',
  ],
  encouragement: [
    '你已经做得很好了，深呼吸，让这些{flowers}为你加油。',
    '一步一步来就好，我相信你，也留好了庆功的位置等你。',
  ],
  friendship: [
    '致我最珍贵的朋友，谢谢你让生活一直有花开的理由。',
    '有些人就像房间里的阳光，谢谢你一直做我的那束光。',
  ],
};

const TONE_EN: Record<ToneId, { open: string; close: string }> = {
  warm: { open: 'A little bouquet to remind you:', close: 'With warmth and care.' },
  romantic: { open: 'For you, my favorite person —', close: 'Always yours.' },
  minimal: { open: '', close: '—' },
  playful: { open: 'Surprise! A bouquet has arrived.', close: 'Consider yourself flower-bombed.' },
  poetic: { open: 'Some feelings are better said in petals.', close: 'May these blooms keep what words cannot.' },
  elegant: { open: 'It is my pleasure to present these blooms.', close: 'With admiration and grace.' },
};

const TONE_ZH: Record<ToneId, { open: string; close: string }> = {
  warm: { open: '把这一束小小的花送给你，', close: '愿你今天也被温柔以待。' },
  romantic: { open: '亲爱的，这束花替我说一句：', close: '往后的每一季，都想和你一起看花。' },
  minimal: { open: '', close: '花会替我表达。' },
  playful: { open: '叮咚！你的专属花束已送达，', close: '记得给送花的人一个好评哦。' },
  poetic: { open: '有些心意，适合交给花瓣慢慢说——', close: '愿花香替我把话说完。' },
  elegant: { open: '谨以这一束花，', close: '愿一切美好如期而至。' },
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function flowerList(flowerIds: string[], language: Language): string {
  const unique = Array.from(new Set(flowerIds)).slice(0, 3);
  const names = unique.map((id) => FLOWER_MAP[id]?.name[language]).filter(Boolean) as string[];
  if (names.length === 0) return language === 'zh' ? '小花' : 'flowers';
  if (language === 'zh') return names.join('、');
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} and ${names[2]}`;
}

function clampMessage(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_MESSAGE) return clean;
  const cut = clean.slice(0, MAX_MESSAGE - 1);
  const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'), cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'));
  return `${(lastStop > 120 ? cut.slice(0, lastStop + 1) : cut).trim()}…`;
}

/** Offline inspiration composer used when DeepSeek is not configured or unreachable. */
export function composeLocalMessage(payload: GenerateMessagePayload): string {
  const { occasion, tone, language, flowers } = payload;
  const names = flowerList(flowers, language);
  const core = pick(language === 'zh' ? OCCASION_ZH[occasion] : OCCASION_EN[occasion]).replace(/\{flowers\}/g, names);
  const t = language === 'zh' ? TONE_ZH[tone] : TONE_EN[tone];
  const parts = [t.open, core, t.close].filter(Boolean);
  if (language === 'zh') {
    // Chinese fragments join naturally without spaces (open + core + close).
    return clampMessage(parts.join(''));
  }
  return clampMessage(parts.join(' '));
}

function buildDeepSeekPrompt(payload: GenerateMessagePayload): { system: string; user: string } {
  const namesEn = flowerList(payload.flowers, 'en');
  const namesZh = flowerList(payload.flowers, 'zh');
  const system =
    'You are the resident poet at BLOOM STUDIO, a cozy pixel-art flower atelier. ' +
    'Write ONE short, heartfelt gift-card message that will open together with a hand-arranged bouquet. ' +
    'Rules: output only the final message (no quotes, no markdown, no labels, no explanation); ' +
    'keep it under 240 characters; at most 3 short sentences; sound human and specific, never corporate; ' +
    'you may weave in the flower names naturally; match the requested language exactly.';
  const user = [
    `Language: ${payload.language === 'zh' ? 'Simplified Chinese (简体中文)' : 'English'}`,
    `Occasion: ${payload.occasion}`,
    `Tone: ${payload.tone}`,
    `Bouquet size: ${payload.size}`,
    `Flowers in the bouquet: ${namesEn}${namesZh !== namesEn ? ` (${namesZh})` : ''}`,
    payload.language === 'zh'
      ? '请写一段可直接放在礼物卡片上的中文留言，不超过 240 个字符，只输出留言本身。'
      : 'Write the gift-card message now. Output only the message.',
  ].join('\n');
  return { system, user };
}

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
