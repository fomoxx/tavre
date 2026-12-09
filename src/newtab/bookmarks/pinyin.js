const PINYIN_LETTERS = 'abcdefghjklmnopqrstwxyz';
const PINYIN_BOUNDARIES = '吖八嚓哒妸发旮哈讥咔垃妈拿噢啪七然仨他挖夕丫匝';
const CJK_CHAR_RE = /[\u4e00-\u9fff]/;

const POLYPHONE_INITIALS = {
  重: ['z', 'c'],
  长: ['c', 'z'],
  查: ['c', 'z'],
  行: ['h', 'x'],
  藏: ['c', 'z'],
  乐: ['l', 'y'],
  调: ['d', 't'],
  传: ['c', 'z'],
  参: ['c', 's'],
  解: ['j', 'x'],
  校: ['x', 'j'],
  数: ['s'],
  读: ['d'],
  便: ['b', 'p'],
  朝: ['c', 'z'],
};

let collator = null;
const getCollator = () => {
  if (!collator) {
    collator = new Intl.Collator('zh-CN-u-co-pinyin');
  }
  return collator;
};

const initialCache = new Map();

export const getCharPinyinInitial = (ch = '') => {
  if (!ch || !CJK_CHAR_RE.test(ch)) return '';
  if (initialCache.has(ch)) return initialCache.get(ch);
  const cmp = getCollator();
  let found = '';
  for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i -= 1) {
    if (cmp.compare(ch, PINYIN_BOUNDARIES[i]) >= 0) {
      found = PINYIN_LETTERS[i];
      break;
    }
  }
  initialCache.set(ch, found);
  return found;
};

const getCharInitialOptions = (ch = '') => {
  if (Object.hasOwn(POLYPHONE_INITIALS, ch)) {
    return POLYPHONE_INITIALS[ch];
  }
  const primary = getCharPinyinInitial(ch);
  return primary ? [primary] : [];
};

const convertTextVariants = (text = '', maxVariants = 4) => {
  const input = String(text || '').trim();
  if (!input) return [''];

  let variants = [''];
  let prevWasSpace = false;

  for (const ch of input) {
    if (CJK_CHAR_RE.test(ch)) {
      const options = getCharInitialOptions(ch);
      if (!options.length) continue;
      if (options.length === 1 || variants.length >= maxVariants) {
        const letter = options[0];
        variants = variants.map((prefix) => prefix + letter);
      } else {
        const next = [];
        for (const prefix of variants) {
          for (const letter of options) {
            if (next.length < maxVariants) next.push(prefix + letter);
          }
        }
        variants = next;
      }
      prevWasSpace = false;
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      const lower = ch.toLowerCase();
      variants = variants.map((prefix) => prefix + lower);
      prevWasSpace = false;
    } else if (/\s/.test(ch)) {
      if (!prevWasSpace && variants[0].length > 0) {
        variants = variants.map((prefix) => `${prefix} `);
        prevWasSpace = true;
      }
    }
  }

  return variants.map((entry) => entry.trim().replace(/\s+/g, ' ')).filter(Boolean);
};

export const getPinyinInitials = (text = '') => convertTextVariants(text, 1)[0] || '';

export const getPinyinInitialVariants = (text = '', maxVariants = 4) => [
  ...new Set(convertTextVariants(text, maxVariants)),
];

export const getWordInitials = (text = '') => {
  const raw = String(text || '').trim();
  if (!raw) return '';
  let result = '';
  const segments = raw.split(/[^a-zA-Z0-9\u4e00-\u9fff]+/).filter(Boolean);

  for (const segment of segments) {
    const tokens = segment.match(/[\u4e00-\u9fff]|[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])/g) || [];
    for (const part of tokens) {
      if (CJK_CHAR_RE.test(part)) {
        result += getCharPinyinInitial(part);
      } else if (part) {
        result += part[0].toLowerCase();
      }
    }
  }
  return result;
};

export const matchesInitials = (text = '', token = '') => {
  const cleanToken = String(token || '')
    .trim()
    .toLowerCase();
  if (!cleanToken || !/^[a-z0-9]+$/.test(cleanToken)) return false;

  const wordInitials = getWordInitials(text);
  if (wordInitials && wordInitials.includes(cleanToken)) return true;

  for (const variant of getPinyinInitialVariants(text)) {
    const compact = variant.replace(/\s+/g, '');
    if (compact.includes(cleanToken) || variant.includes(cleanToken)) {
      return true;
    }
  }

  return false;
};
