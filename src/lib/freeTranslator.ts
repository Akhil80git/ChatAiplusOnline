import type { TranslationMode } from '../types';

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const HINGLISH_WORDS = new Set([
  'aaj', 'ab', 'abhi', 'accha', 'achha', 'acha', 'agar', 'aap', 'aapka', 'aapki', 'aapke',
  'aana', 'aaya', 'aayi', 'aaye', 'aao', 'aur', 'baat', 'baatein', 'bahut', 'bata', 'batao',
  'batana', 'bhai', 'bhej', 'bheja', 'bhejo', 'bhi', 'bilkul', 'bol', 'bolo', 'bolna',
  'chahiye', 'chal', 'chalo', 'chale', 'chai', 'chhod', 'de', 'dekh', 'dekho', 'dena',
  'din', 'dost', 'ek', 'fir', 'phir', 'gaya', 'gayi', 'gaye', 'ghar', 'ha', 'haan',
  'hai', 'hain', 'ham', 'hum', 'hamara', 'humara', 'ho', 'hoga', 'hogi', 'honge',
  'hoon', 'hu', 'hua', 'hui', 'hue', 'idhar', 'udhar', 'isko', 'isliye', 'itna',
  'ja', 'jaa', 'jaana', 'jana', 'jao', 'jaisa', 'jaise', 'jab', 'jahan', 'ji',
  'ka', 'kaam', 'kab', 'kahan', 'kaisa', 'kaise', 'kaisi', 'kal', 'kam', 'kar',
  'kara', 'kare', 'karein', 'karna', 'karo', 'karta', 'karti', 'karte', 'ke', 'kha',
  'khana', 'kuch', 'kuchh', 'kya', 'kyon', 'kyu', 'kyunki', 'le', 'lekin', 'lena',
  'likh', 'likha', 'likho', 'log', 'maaf', 'mai', 'main', 'mast', 'mat', 'matlab',
  'mein', 'me', 'mera', 'meri', 'mere', 'mil', 'mila', 'mili', 'mile', 'milte',
  'mujhe', 'mujhko', 'na', 'nahi', 'nhi', 'naam', 'ne', 'nikal', 'paani', 'pani',
  'par', 'pasand', 'pe', 'pehle', 'pahle', 'pyar', 'pyaar', 'raat', 'raha', 'rahi',
  'rahe', 'rahna', 'rakho', 'rakhna', 'ruk', 'ruko', 'saath', 'sath', 'sab', 'sahi',
  'samajh', 'samjhe', 'se', 'shaam', 'sham', 'shukriya', 'so', 'soch', 'subah',
  'sun', 'suno', 'tab', 'tak', 'tera', 'teri', 'tere', 'tha', 'thi', 'the',
  'theek', 'thik', 'to', 'toh', 'tum', 'tumhara', 'tumhari', 'tumhe', 'udhar',
  'usko', 'usse', 'vaah', 'wah', 'vahan', 'wahan', 'wala', 'wali', 'wale', 'woh',
  'wo', 'yahan', 'yaha', 'yaar', 'yar', 'ye', 'yeh', 'zindagi', 'zyada', 'jyada',
]);

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI_RE.test(text);
}

export function isMostlyDevanagari(text: string): boolean {
  const devCount = (text.match(/[\u0900-\u097F]/g) || []).length;
  const latinCount = (text.match(/[a-zA-Z]/g) || []).length;
  if (devCount === 0) return false;
  return devCount >= latinCount;
}

export function looksLikeHinglish(text: string): boolean {
  if (hasDevanagari(text)) return false;
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  if (words.length === 0) return false;
  let hits = 0;
  for (const w of words) {
    if (HINGLISH_WORDS.has(w)) {
      hits++;
    }
  }
  return hits >= 2 || (words.length <= 4 && hits >= 1);
}

// Deterministic Devanagari -> Conversational Hinglish transliterator (offline, 0ms)
const DEV_WORDS: Record<string, string> = {
  'मैं': 'main',
  'मेरा': 'mera',
  'मेरी': 'meri',
  'मेरे': 'mere',
  'मुझे': 'mujhe',
  'हम': 'hum',
  'हमारा': 'humara',
  'तुम': 'tum',
  'तुम्हें': 'tumhe',
  'तुम्हारा': 'tumhara',
  'तुम्हारी': 'tumhari',
  'आप': 'aap',
  'आपका': 'aapka',
  'आपकी': 'aapki',
  'आपके': 'aapke',
  'वह': 'woh',
  'वो': 'wo',
  'यह': 'yeh',
  'ये': 'ye',
  'क्या': 'kya',
  'क्यों': 'kyon',
  'क्योंकि': 'kyunki',
  'कैसे': 'kaise',
  'कैसा': 'kaisa',
  'कैसी': 'kaisi',
  'कहाँ': 'kahan',
  'कब': 'kab',
  'कौन': 'kaun',
  'है': 'hai',
  'हैं': 'hain',
  'हूँ': 'hoon',
  'हुआ': 'hua',
  'हुई': 'hui',
  'हुए': 'hue',
  'हो': 'ho',
  'था': 'tha',
  'थी': 'thi',
  'थे': 'the',
  'नहीं': 'nahi',
  'हाँ': 'haan',
  'जी': 'ji',
  'और': 'aur',
  'या': 'ya',
  'पर': 'par',
  'लेकिन': 'lekin',
  'अगर': 'agar',
  'तो': 'toh',
  'भी': 'bhi',
  'ही': 'hi',
  'से': 'se',
  'को': 'ko',
  'का': 'ka',
  'की': 'ki',
  'के': 'ke',
  'में': 'mein',
  'कर': 'kar',
  'रहा': 'raha',
  'रही': 'rahi',
  'रहे': 'rahe',
  'गया': 'gaya',
  'गई': 'gayi',
  'गए': 'gaye',
  'आया': 'aaya',
  'आई': 'aayi',
  'आए': 'aaye',
  'जा': 'ja',
  'आ': 'aa',
  'दो': 'do',
  'लो': 'lo',
  'सब': 'sab',
  'कुछ': 'kuch',
  'बहुत': 'bahut',
  'अच्छा': 'accha',
  'अच्छी': 'acchi',
  'ठीक': 'theek',
  'आज': 'aaj',
  'कल': 'kal',
  'अभी': 'abhi',
  'फिर': 'phir',
  'घर': 'ghar',
  'चाय': 'chai',
  'दोस्त': 'dost',
  'भाई': 'bhai',
  'यार': 'yaar',
  'बात': 'baat',
  'नाम': 'naam',
  'काम': 'kaam',
  'दिन': 'din',
  'रात': 'raat',
  'सुबह': 'subah',
  'शाम': 'shaam',
  'बताओ': 'batao',
  'सुनाओ': 'sunao',
  'चलो': 'chalo',
  'नमस्ते': 'namaste',
  'धन्यवाद': 'shukriya',
  'शुक्रिया': 'shukriya',
};

const VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o',
};

const MATRAS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o',
};

const CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};

function transliterateDevanagariWord(word: string): string {
  if (DEV_WORDS[word]) return DEV_WORDS[word];

  const chars = Array.from(word);
  let out = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Check nukta combinations
    if (next === '़' && CONSONANTS[ch + next]) {
      const base = CONSONANTS[ch + next];
      const after = chars[i + 2];
      out += base;
      i++; // skip nukta
      if (after === '्') {
        i++;
      } else if (after && MATRAS[after]) {
        out += MATRAS[after];
        i++;
      } else if (after && after !== 'ं' && after !== 'ँ' && i < chars.length - 1) {
        out += 'a';
      }
      continue;
    }

    if (VOWELS[ch]) {
      out += VOWELS[ch];
    } else if (CONSONANTS[ch]) {
      out += CONSONANTS[ch];
      if (next === '्') {
        i++;
      } else if (next && MATRAS[next]) {
        out += MATRAS[next];
        i++;
      } else if (next === 'ं' || next === 'ँ') {
        out += 'an';
        i++;
      } else if (i < chars.length - 1 && (CONSONANTS[next] || VOWELS[next])) {
        out += 'a';
      }
    } else if (MATRAS[ch]) {
      out += MATRAS[ch];
    } else if (ch === 'ं' || ch === 'ँ') {
      out += 'n';
    } else if (ch === 'ः') {
      out += 'h';
    } else if (ch === '।') {
      out += '.';
    } else if (ch !== '्' && ch !== '़') {
      out += ch;
    }
  }

  return out;
}

export function devanagariToHinglish(text: string): string {
  return text.replace(/[\u0900-\u097F]+/g, (word) => transliterateDevanagariWord(word));
}

async function googleGtxTranslate(
  text: string,
  tl: 'hi' | 'en',
  sl = 'auto'
): Promise<{ text: string; roman?: string } | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&dt=rm&q=${encodeURIComponent(
      text
    )}`;
    const res = await fetch(url, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as unknown[];
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const segments = data[0] as unknown[][];
    const translated = segments
      .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    const roman = segments
      .map((seg) => (typeof seg?.[3] === 'string' ? seg[3] : typeof seg?.[2] === 'string' ? seg[2] : ''))
      .filter(Boolean)
      .join(' ')
      .trim();
    if (!translated) return null;
    return { text: translated, roman: roman || undefined };
  } catch {
    return null;
  }
}

async function googleInputToolsHinglishToHindi(text: string): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(
      text
    )}&itc=hi-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8`;
    const res = await fetch(url, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as unknown[];
    if (data?.[0] === 'SUCCESS' && Array.isArray(data[1])) {
      const first = (data[1] as unknown[])[0];
      if (Array.isArray(first) && Array.isArray(first[1]) && typeof first[1][0] === 'string') {
        return first[1][0];
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function googleInputToolsWordsMap(words: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = Array.from(new Set(words.map((w) => w.trim()).filter(Boolean)));
  if (unique.length === 0) return map;
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(
      unique.join(',')
    )}&itc=hi-t-i0-und&num=1`;
    const res = await fetch(url, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) return map;
    const data = (await res.json()) as unknown[];
    if (data?.[0] === 'SUCCESS' && Array.isArray(data[1])) {
      for (const item of data[1] as unknown[]) {
        if (
          Array.isArray(item) &&
          typeof item[0] === 'string' &&
          Array.isArray(item[1]) &&
          typeof item[1][0] === 'string'
        ) {
          map.set(item[0].toLowerCase(), item[1][0]);
        }
      }
    }
  } catch {
    // Ignore network error
  }
  return map;
}

async function convertHinglishTokensToDevanagari(
  text: string,
  onlyHinglishWords: boolean
): Promise<string> {
  const tokens = text.match(/[a-zA-Z]+/g) || [];
  const targetWords = onlyHinglishWords
    ? tokens.filter((w) => HINGLISH_WORDS.has(w.toLowerCase()))
    : tokens;
  if (targetWords.length === 0) return text;
  const map = await googleInputToolsWordsMap(targetWords);
  return text.replace(/[a-zA-Z]+/g, (word) => {
    const lower = word.toLowerCase();
    if (onlyHinglishWords && !HINGLISH_WORDS.has(lower)) return word;
    return map.get(lower) || word;
  });
}

async function myMemoryTranslate(text: string, from: 'en' | 'hi', to: 'en' | 'hi'): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text
    )}&langpair=${from}|${to}&mt=1`;
    const res = await fetch(url, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
      matches?: Array<{ translation?: string; 'created-by'?: string }>;
    };
    if (data.responseStatus !== 200) return null;
    const candidates = [
      data.responseData?.translatedText,
      ...(data.matches || [])
        .sort((a, b) => (a['created-by'] === 'MT!' ? -1 : b['created-by'] === 'MT!' ? 1 : 0))
        .map((m) => m.translation),
    ]
      .map((s) => s?.trim() || '')
      .filter(Boolean);

    for (const cand of candidates) {
      if (to === 'hi' && hasDevanagari(cand)) return cand;
      if (to === 'en' && !hasDevanagari(cand) && cand.toLowerCase() !== text.trim().toLowerCase()) {
        return cand;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function serverFreeTranslate(text: string, targetMode: 'english' | 'hindi' | 'hinglish'): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4500);
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetMode }),
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { translatedText?: string };
    return data.translatedText?.trim() || null;
  } catch {
    return null;
  }
}

export async function translateFree(
  text: string,
  targetMode: TranslationMode
): Promise<{ text: string; translated: boolean }> {
  const clean = text.trim();
  if (!clean || targetMode === 'off') {
    return { text, translated: false };
  }

  // 1. HINDI TO HINDI: Convert English or Hinglish Mix -> pure Devanagari Hindi
  if (targetMode === 'hindi') {
    if (isMostlyDevanagari(clean) && !/[a-zA-Z]{2,}/.test(clean)) {
      return { text: clean, translated: false };
    }

    const hinglishDetected = looksLikeHinglish(clean);

    // If Roman Hinglish / Mixed Hinglish+English, convert Hinglish precisely first
    if (hinglishDetected) {
      const fullInputTools = await googleInputToolsHinglishToHindi(clean);
      if (fullInputTools && hasDevanagari(fullInputTools) && !/[a-zA-Z]{2,}/.test(fullInputTools)) {
        return { text: fullInputTools, translated: true };
      }

      // Mixed English + Hinglish: convert Hinglish words via InputTools, translate remaining English chunks via GTX
      let mixed = await convertHinglishTokensToDevanagari(clean, true);
      const remainingAscii = mixed.match(/[a-zA-Z]+(?:\s+[a-zA-Z]+)*/g) || [];
      for (const span of remainingAscii) {
        const gtxSpan = await googleGtxTranslate(span, 'hi', 'en');
        const mmSpan = !gtxSpan ? await myMemoryTranslate(span, 'en', 'hi') : null;
        const tr = gtxSpan?.text || mmSpan;
        if (tr && hasDevanagari(tr)) {
          mixed = mixed.replace(span, tr);
        }
      }
      if (/[a-zA-Z]{2,}/.test(mixed)) {
        mixed = await convertHinglishTokensToDevanagari(mixed, false);
      }
      if (hasDevanagari(mixed) && mixed.trim() !== clean) {
        return { text: mixed, translated: true };
      }
    }

    // Pure English -> Hindi via Google GTX in browser
    const gtxOut = await googleGtxTranslate(clean, 'hi', 'auto');
    if (gtxOut && hasDevanagari(gtxOut.text)) {
      return { text: gtxOut.text, translated: gtxOut.text.trim() !== clean };
    }

    if (!hinglishDetected) {
      const mmOut = await myMemoryTranslate(clean, 'en', 'hi');
      if (mmOut && hasDevanagari(mmOut)) {
        return { text: mmOut, translated: mmOut.trim() !== clean };
      }
    }

    const srvOut = await serverFreeTranslate(clean, 'hindi');
    if (srvOut && srvOut !== clean) {
      return { text: srvOut, translated: true };
    }

    const fallbackScript = await convertHinglishTokensToDevanagari(clean, false);
    if (fallbackScript && fallbackScript !== clean) {
      return { text: fallbackScript, translated: true };
    }

    return { text: clean, translated: false };
  }

  // 2. ENGLISH TO ENGLISH: Convert Devanagari Hindi or Hinglish Mix -> natural English
  if (targetMode === 'english') {
    const devDetected = hasDevanagari(clean);
    const hinglishDetected = looksLikeHinglish(clean);

    if (!devDetected && !hinglishDetected) {
      return { text: clean, translated: false };
    }

    // Convert Roman Hinglish words to Devanagari first so translators understand mixed sentences accurately
    let sourceForEnglish = clean;
    if (!devDetected && hinglishDetected) {
      const asHindi = await googleInputToolsHinglishToHindi(clean);
      if (asHindi && hasDevanagari(asHindi) && !/[a-zA-Z]{2,}/.test(asHindi)) {
        sourceForEnglish = asHindi;
      } else {
        sourceForEnglish = await convertHinglishTokensToDevanagari(clean, true);
      }
    }

    const gtxOut = await googleGtxTranslate(
      sourceForEnglish,
      'en',
      hasDevanagari(sourceForEnglish) ? 'hi' : 'auto'
    );
    if (gtxOut && gtxOut.text && !hasDevanagari(gtxOut.text)) {
      return { text: gtxOut.text, translated: gtxOut.text.trim() !== clean };
    }

    const srvOut = await serverFreeTranslate(clean, 'english');
    if (srvOut && srvOut !== clean && !hasDevanagari(srvOut)) {
      return { text: srvOut, translated: true };
    }

    const mmOut = await myMemoryTranslate(sourceForEnglish, 'hi', 'en');
    if (mmOut && !hasDevanagari(mmOut)) {
      return { text: mmOut, translated: mmOut.trim() !== clean };
    }

    return { text: clean, translated: false };
  }

  // 3. HINGLISH MIX: Convert Devanagari Hindi or pure English -> Roman Hinglish
  if (targetMode === 'hinglish') {
    if (!hasDevanagari(clean) && looksLikeHinglish(clean)) {
      return { text: clean, translated: false };
    }

    if (hasDevanagari(clean)) {
      const roman = devanagariToHinglish(clean);
      return { text: roman, translated: roman.trim() !== clean };
    }

    const gtxHi = await googleGtxTranslate(clean, 'hi', 'en');
    if (gtxHi && hasDevanagari(gtxHi.text)) {
      const roman = devanagariToHinglish(gtxHi.text);
      return { text: roman, translated: roman.trim() !== clean };
    }

    const srvOut = await serverFreeTranslate(clean, 'hinglish');
    if (srvOut && srvOut !== clean) {
      return { text: srvOut, translated: true };
    }

    const mmHi = await myMemoryTranslate(clean, 'en', 'hi');
    if (mmHi && hasDevanagari(mmHi)) {
      const roman = devanagariToHinglish(mmHi);
      return { text: roman, translated: roman.trim() !== clean };
    }

    return { text: clean, translated: false };
  }

  return { text: clean, translated: false };
}
