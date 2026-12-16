import { PAD_CURVES, PAD_EXPRESSION_MIN_TICKS, PAD_EXPRESSION_TAIL, PAD_LEVELS, padCurve, type PadCurve } from './padExpression';

const names = Object.keys(PAD_CURVES) as PadCurve[];
const id = (name?: PadCurve) => name ? 'PAD_EXPR_' + name.toUpperCase() : 'PAD_EXPR_NONE';
const pair = (fn: (flag: boolean) => string) => `{ ${fn(false)}, ${fn(true)} }`;
const selector = [0, 1, 2, 3].map(swell => pair(button => pair(jazz =>
  `{ ${[0, 1, 2].map(state => id(padCurve(swell, button, state === 0, state === 1, false, jazz))).join(', ')} }`
)));
const level = (v: number | string) => typeof v === 'number' ? v : 'd->' + v;
const cases = names.map(name => {
  const shape = PAD_CURVES[name];
  const [a, b, c] = shape.levels.map(level);
  const middle = `duration * ${shape.middlePct} / 100`;
  const midpoint = 'middleLimit' in shape ? `(${middle} < ${shape.middleLimit} ? ${middle} : ${shape.middleLimit})` : middle;
  const end = 'cutLevel' in shape ? `cut ? ${shape.cutLevel} : ${c}` : c;
  return `    case ${id(name)}:
        return pad_expression_point(buf, last, start, ${a}) &&
               pad_expression_point(buf, last, start + ${midpoint}, ${b}) &&
               pad_expression_point(buf, last, start + duration * ${shape.endPct} / 100, ${end});`;
});
const [tailStart, tailMid, tailEnd] = PAD_EXPRESSION_TAIL;

export const padExpressionSource = `
/* L2 emits channel-independent contour points. The host owns CC setup and projection. */
typedef struct { uint32_t grid_tick, tick; uint8_t value; } PadExpressionPoint;
typedef struct { PadExpressionPoint *items; size_t count, capacity; } PadExpressionBuffer;
typedef struct { uint8_t entrance, peak, fall, floor, release; } PadLevels;
static const PadLevels ESP_RODATA PAD_LEVELS[101] = {
    ${PAD_LEVELS.map(l => `{${l.entrance},${l.peak},${l.fall},${l.floor},${l.release}}`).join(',\n    ')}
};
enum { PAD_EXPR_NONE, ${names.map(id).join(', ')} };
static const uint8_t ESP_RODATA PAD_CURVE_MAP[4][2][2][3] = {
    ${selector.join(',\n    ')}
};

static inline bool pad_expression_point(PadExpressionBuffer *buf, uint8_t *last, int32_t at, uint8_t value) {
    if (*last == value) return true;
    if (buf) {
        if (!buf->items || buf->count >= buf->capacity) return false;
        buf->items[buf->count++] = (PadExpressionPoint){.grid_tick = (uint32_t)at, .value = value};
    }
    *last = value;
    return true;
}

static inline bool pad_expression_tail(PadExpressionBuffer *buf, uint8_t *last, int32_t start, int32_t end) {
    int32_t mid = start + (end - start) / 2;
    return pad_expression_point(buf, last, start, ${tailStart}) &&
           pad_expression_point(buf, last, mid < end - 120 ? mid : end - 120, ${tailMid}) &&
           pad_expression_point(buf, last, start + 120 > end - 48 ? start + 120 : end - 48, ${tailEnd});
}

static inline bool pad_expression_write(PadExpressionBuffer *buf, uint8_t *last, int32_t start,
        int32_t duration, int energy, uint8_t swell, bool button, bool fresh, bool attack, bool cut, bool jazz) {
    if (duration < ${PAD_EXPRESSION_MIN_TICKS}) return true;
    if (swell > 3 || energy < 0 || energy > 100) return false;
    const PadLevels *d = &PAD_LEVELS[energy];
    switch (PAD_CURVE_MAP[swell][button][jazz][fresh ? 0 : (attack || cut ? 1 : 2)]) {
${cases.join('\n')}
    default: return true;
    }
}
`;
