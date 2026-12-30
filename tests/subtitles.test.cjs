'use strict';

// 在项目根目录运行 node --test tests/subtitles.test.cjs。所有输入均为合成样例。
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const K = require('../src/subtitles.js');

const vtt = readFileSync(join(__dirname, 'fixtures', 'low-tide.vtt'), 'utf8').replace(/\r\n/g, '\n');
const cue = (start, end, text = '海面', more = {}) => ({
  start, end, text, id: '', settings: '', notes: [], ...more,
});
const srtDoc = cues => ({ kind: 'srt', header: 'WEBVTT', preamble: [], tail: [], cues });
const times = cues => cues.map(c => [c.start, c.end]);

describe('时码和编码', () => {
  test('短时码、全角数字、逗号小数及近百小时的边界', () => {
    assert.equal(K.parse(' ０１：２３：４５，６７ '), 5025670);
    assert.equal(K.parse('02:05.3'), 125300);
    assert.equal(K.format(3425, 'short'), '00:03.425');
    assert.equal(K.format(3600001, 'short'), '01:00:00.001');
    assert.equal(K.format(K.MAX, 'srt'), '99:59:59,999');
    assert.equal(K.format(K.MAX, 'vtt'), '99:59:59.999');
    for (const n of [0, 1, 10, 90, 999, 1000, 59999, 60000, 3599999, 3600000, K.MAX]) {
      for (const kind of ['short', 'srt', 'vtt', 'edit']) {
        assert.equal(K.parse(K.format(n, kind)), n);
      }
    }
  });
  test('拒绝非整数毫秒、越界时间和不完整的字段', () => {
    for (const value of [1.25, -1, NaN, Infinity, K.MAX + 1, '2000']) {
      assert.throws(() => K.format(value), /时间/);
    }
    for (const value of ['', '-00:03', '60:00', '00:60.00', '00:00:02.0011', '100:00:00', '4秒']) {
      assert.throws(() => K.parse(value), /时间/);
    }
  });
  test('正负偏移精确到毫秒，拒绝指数、单位和多余小数', () => {
    assert.equal(K.delta('−.123'), -123);
    assert.equal(K.delta('＋１，０５'), 1050);
    assert.equal(K.delta('0.001'), 1);
    assert.equal(K.delta('-1.255'), -1255);
    assert.equal(K.delta('0'), 0);
    for (const value of ['-.', '4s', '1e3', '1.5001', '3:20', '1 2', '']) {
      assert.throws(() => K.delta(value));
    }
  });
  test('自动检测 UTF-8、UTF-16LE/BE 的 BOM，并接受仅含有效字节的子视图', () => {
    const sample = '潮汐 🌊\r\nA\u0301';
    const little = Buffer.from('\ufeff' + sample, 'utf16le');
    assert.equal(K.decode(Buffer.from('\ufeff' + sample)), sample);
    assert.equal(K.decode(little), sample);
    assert.equal(K.decode(Buffer.from(little).swap16()), sample);
    assert.equal(K.decode(new TextEncoder().encode(sample).buffer), sample);
    const withPadding = Buffer.from('\0' + sample + '\0');
    assert.equal(K.decode(withPadding.subarray(1, -1)), sample);
  });
  test('显式 GB18030 可读中文，自动识别失败不给替换字符', () => {
    const legacy = Uint8Array.of(0xd6, 0xd0, 0xce, 0xc4);
    assert.equal(K.decode(legacy, 'gb18030'), '中文');
    assert.throws(() => K.decode(legacy), /编码/);
    assert.throws(() => K.decode(Uint8Array.of(0xff, 0xfe, 0x41)), /编码/);
    assert.throws(() => K.decode(Uint8Array.of(0xe5, 0x9b)), /编码/);
    assert.throws(() => K.decode(Uint8Array.of(65, 0, 66)), /二进制/);
    assert.throws(() => K.decode(legacy, 'unknown-encoding'), /编码/);
  });
  test('字节上限对原文件与解码后的 UTF-8 文本分别生效', () => {
    assert.equal(K.MAX_BYTES, 4 * 1024 * 1024);
    const bytes = new Uint8Array(K.MAX_BYTES + 1).fill(65);
    assert.equal(K.decode(bytes.subarray(0, K.MAX_BYTES)).length, K.MAX_BYTES);
    assert.throws(() => K.decode(bytes), /4 MiB/);
    assert.throws(() => K.read('潮'.repeat(Math.ceil(K.MAX_BYTES / 3))), /4 MiB/);
  });
});

describe('导入与导出', () => {
  test('独立脚本入口与 CommonJS 接口一致，无打包器也能回读 WebVTT', () => {
    // 只加载项目自己的静态脚本。字幕内容仅传入 read，绝不作为代码执行。
    const filename = require.resolve('../src/subtitles.js');
    const context = { TextEncoder, TextDecoder };
    runInNewContext(readFileSync(filename, 'utf8'), context, { filename });
    const api = context.CueTime;
    assert.ok(Object.isFrozen(api));
    assert.deepEqual(Object.keys(api).sort(), Object.keys(K).sort());
    assert.equal(api.write(api.read(vtt), 'vtt'), vtt);
    assert.equal(api.split([cue(0, 100, '潮声')], 0, 50, 1)[1].text, '声');
  });
  test('SRT 兼容旧式换行、序号缺失和中文多行，重排编号并使用 CRLF', () => {
    const source = '\ufeff19\r00:00:00,001 --> 00:00:01,002\r海风\r吹过了\r\r00:00:03,000 --> 00:00:04,500\r帆影\r';
    const initial = srtDoc([cue(1, 1002, '海风\n吹过了'), cue(3000, 4500, '帆影')]);
    assert.deepEqual(K.read(source), initial);
    const text = K.write(initial, 'srt');
    assert.equal(text, '1\r\n00:00:00,001 --> 00:00:01,002\r\n海风\r\n吹过了\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,500\r\n帆影\r\n');
    assert.deepEqual(K.read(text), initial);
  });
  test('无元数据的 SRT 和 WebVTT 可以往返', () => {
    const original = srtDoc([cue(0, 1234, '初潮'), cue(1234, K.MAX, '末潮')]);
    const converted = K.read(K.write(original, 'vtt'));
    assert.equal(converted.kind, 'vtt');
    assert.equal(K.metadata(converted), false);
    assert.deepEqual(K.read(K.write(converted, 'srt')), original);
  });
  test('WebVTT 完整保留头部、样式、区域、三种位置的备注、标识和布局', () => {
    const doc = K.read(vtt);
    assert.equal(doc.kind, 'vtt');
    assert.equal(doc.header, 'WEBVTT Low tide');
    assert.equal(doc.preamble.length, 3);
    assert.match(doc.preamble[0], /^NOTE Keep/);
    assert.match(doc.preamble[1], /^STYLE\n::cue/);
    assert.match(doc.preamble[2], /^REGION\nid:inlet/);
    assert.equal(doc.cues[0].id, 'drift-1');
    assert.equal(doc.cues[0].settings, 'region:inlet align:start');
    assert.deepEqual(doc.cues[1].notes, ['NOTE\nThe wind fades here.']);
    assert.deepEqual(doc.tail, ['NOTE End of the walk.']);
    assert.equal(K.write(doc, 'vtt'), vtt);
    const shifted = { ...doc, cues: K.shift(doc.cues, 25) };
    assert.deepEqual(K.read(K.write(shifted, 'vtt')), shifted);
    assert.equal(K.write(doc, 'vtt'), vtt);
  });
  test('有损转为 SRT 须显式确认，确认后仍保留时间和字幕原文', () => {
    const doc = K.read(vtt);
    assert.ok(K.metadata(doc));
    assert.throws(() => K.write(doc, 'srt'), /确认/);
    const srt = K.write(doc, 'srt', true);
    assert.doesNotMatch(srt, /NOTE|STYLE|REGION|drift-1|region:inlet|WEBVTT/);
    assert.deepEqual(K.read(srt).cues, doc.cues.map(c => cue(c.start, c.end, c.text)));
    assert.equal(K.write(doc, 'vtt'), vtt);
    for (const more of [{ id: 'only' }, { settings: 'align:end' }, { notes: ['NOTE one'] }]) {
      const single = srtDoc([cue(0, 1, '潮', more)]);
      assert.throws(() => K.write(single, 'srt'), /确认/);
    }
  });
  test('导出前拦截空文档、未知格式、WebVTT 倒序与不兼容箭头', () => {
    assert.throws(() => K.write(srtDoc([]), 'vtt'));
    assert.throws(() => K.write(K.read(vtt), 'txt'));
    assert.throws(() => K.write(srtDoc([cue(2, 3), cue(0, 1)]), 'vtt'), /排序/);
    const doc = srtDoc([cue(1, 2, '向前 --> 看')]);
    assert.throws(() => K.write(doc, 'vtt'), /-->/);
    assert.deepEqual(K.read(K.write(doc, 'srt')), doc);
  });
  test('无效文档、非数字 SRT 序号、定位信息、残缺时间行、缺空行均报错', () => {
    const first = '00:00:00,000 --> 00:00:01,000';
    const second = '00:00:01,000 --> 00:00:02,000';
    for (const bad of [null, '', '   ', 'WEBVTT\n\nNOTE alone', first + '\n\0',
      'A\n' + first + '\n甲', first + ' X1:1\n甲', first + '\n', '00:00:00,000 -> 00:00:01,000\n甲',
      first + '\n甲\n2\n' + second + '\n乙', 'WEBVTT\n00:00.000 --> 00:01.000\n甲',
      'WEBVTT\n\n00:00.000 --> 00:01.000\n甲\n\nSTYLE\n::cue { color: green; }']) {
      assert.throws(() => K.read(bad));
    }
  });
  test('第二句错误会指出字幕序号', () => {
    const source = '1\n00:00:01,000 --> 00:00:02,000\n甲\n\n2\n00:00:02,000 --> 00:00:02,000\n乙';
    assert.throws(() => K.read(source), /第\s*2\s*句/);
  });
  test('不把缺少分隔符的时间行吞进 WebVTT 备注、样式或区域', () => {
    for (const block of ['NOTE Editor', 'STYLE\n::cue { color: red; }', 'REGION\nid:bay']) {
      const malformed = 'WEBVTT\n\n' + block + '\n00:00.000 --> 00:01.000\n甲\n\n00:02.000 --> 00:04.000\n乙';
      assert.throws(() => K.read(malformed));
    }
    assert.throws(() => K.read('WEBVTT\n\n00:00.000 --> 00:01.000 --> end\n甲'));
  });
  test('正文编辑后不会导出包含嵌套时间行、裸回车或破损字符的 SRT', () => {
    for (const bad of ['甲\n2\n00:00:01,100 --> 00:00:02,500\n乙', '甲\r\r乙', '甲\ud83d', '\udc00乙']) {
      assert.throws(() => K.write(srtDoc([cue(1, 2, bad)]), 'srt'));
    }
  });
  test('预览去除常见样式、说话人与时间，实体仅展开一层', () => {
    const text = '<v Tide><i>岸</i><c.sun>边</c></v><00:01.500> &amp; &lt;b&gt; &amp;lt; &nbsp;&lrm;&rlm;';
    assert.equal(K.plain(text), '岸边 & <b> &lt; \u00a0\u200e\u200f');
    assert.equal(K.plain('<lang en><u>Left</u></lang>\n<b>右</b>'), 'Left\n右');
  });
});

describe('校时与拆合', () => {
  test('平移只改指定闭区间，保留前后引用和句内元数据，原件可直接撤销', () => {
    const list = K.read(vtt).cues;
    const before = structuredClone(list);
    const out = K.shift(list, -100, [0, 0]);
    assert.deepEqual(out[0], { ...before[0], start: 50, end: 2525 });
    assert.strictEqual(out[1], list[1]);
    assert.deepEqual(list, before);
    assert.deepEqual(K.shift(out, 100, [0, 0]), list);
    assert.deepEqual(times(K.shift(list, 850)), [[1000, 3475], [3475, 5850]]);
  });
  test('越界或非法范围应整体失败，不能留下部分完成的改动', () => {
    const list = [cue(0, 500), cue(K.MAX - 500, K.MAX)];
    const before = structuredClone(list);
    for (const offset of [1, -1, 0.2, Infinity, NaN, '200']) {
      assert.throws(() => K.shift(list, offset));
    }
    for (const range of [[1, 0], [-1, 0], [0, 2], [0, 1.5], []]) {
      assert.throws(() => K.shift(list, 0, range));
    }
    assert.deepEqual(list, before);
  });
  test('两点校准包含插值、外推、范围选择与恰好半毫秒的进位', () => {
    const lines = [cue(0, 1000), cue(1500, 2000), cue(3000, 4000)];
    const anchors = [1000, 1250, 3000, 3450];
    const out = K.sync(lines, ...anchors);
    assert.deepEqual(times(out), [[150, 1250], [1800, 2350], [3450, 4550]]);
    assert.deepEqual(K.sync(lines, ...anchors, [1, 1]), [lines[0], out[1], lines[2]]);
    // 直接使用浮点数 7 * (61 / 14) 会产生 30.499999999999996。
    assert.deepEqual(times(K.sync([cue(7, 14)], 0, 0, 14, 61)), [[31, 61]]);
    const long = [cue(1, K.MAX - 1), cue(K.MAX - 100, K.MAX)];
    assert.deepEqual(K.sync(long, 0, 0, K.MAX, K.MAX), long);
  });
  test('拒绝逆序锚点、负时间、越界及舍入后时长归零', () => {
    const sample = [cue(1, 2)];
    for (const anchors of [[0, 0, 0, 2], [0, 9, 2, 8], [1, 0, 1.5, 2], [0, 0, 100, 1],
      [100, 0, 200, 100], [0, 20, 1, K.MAX]]) {
      assert.throws(() => K.sync(sample, ...anchors));
    }
  });
  test('拒绝逐字时间戳，避免句子已平移、词级时间却保持原位', () => {
    for (const stamp of ['<00:01.250>', '<00:00:01.250>']) {
      assert.throws(() => K.read('WEBVTT\n\n00:00.000 --> 00:02.000\n甲' + stamp + '乙'), /时间戳/);
    }
  });
  test('拆分按字素簇吸附，光标落在家庭表情、肤色、旗帜或组合音标中也不拆字', () => {
    for (const grapheme of ['👨‍👩‍👧', '👍🏽', '🇨🇳', 'e\u0301', '𠀀']) {
      const source = [cue(0, 4000, grapheme + '潮')];
      const split = K.split(source, 0, 1500, 1);
      assert.deepEqual(split, [cue(0, 1500, grapheme), cue(1500, 4000, '潮')]);
      assert.throws(() => K.split([cue(0, 1_000, grapheme)], 0, 1, 1));
    }
  });
  test('自动按时间占比拆分，备注与标识留在前句，布局继承，合并后范围完整', () => {
    const more = { notes: ['NOTE Hold'], id: 'crest', settings: 'align:start' };
    const source = [cue(600, 4600, '涟漪轻荡', more)];
    const parts = K.split(source, 0, 1600, 0);
    assert.deepEqual(parts, [cue(600, 1600, '涟', more), cue(1600, 4600, '漪轻荡', { settings: 'align:start' })]);
    assert.deepEqual(K.merge(parts, 0), [cue(600, 4600, '涟\n漪轻荡', more)]);
    assert.equal(source[0].text, '涟漪轻荡');
    assert.deepEqual(K.merge([cue(50, 90, '风'), cue(1, 60, '雨')], 0), [cue(1, 90, '风\n雨')]);
  });
  test('保护起止边界、格式标签和字符实体，合并时拒绝丢弃后句的独立信息', () => {
    const single = [cue(10, 30, '云层')];
    for (const at of [9, 10, 30, 31, 10.1]) assert.throws(() => K.split(single, 0, at, 1));
    for (const text of ['<b>海面</b>', '海&amp;面', '海&#38;面', '海&#x26;面']) {
      assert.throws(() => K.split([cue(0, 1000, text)], 0, 500, 4), /格式|标记|标签/);
    }
    assert.throws(() => K.merge(single, 0));
    for (const more of [{ id: 'later' }, { notes: ['NOTE Hold'] }, { settings: 'line:70%' }]) {
      assert.throws(() => K.merge([...single, cue(31, 41, '雨水', more)], 0));
    }
  });
  test('插入、替换、删除有界且可逆，拒绝空白句、空行、超长句与错置时间', () => {
    const original = [cue(10, 30)];
    const extra = cue(40, 60, '岸边');
    const next = K.insert(original, 1, 0, [extra]);
    assert.deepEqual(next, [original[0], extra]);
    assert.deepEqual(K.insert(next, 1, 1, []), original);
    assert.deepEqual(K.insert(original, 0, 1, [extra]), [extra]);
    for (const args of [[-1, 0], [2, 0], [0, -1], [1, 1], [0, 1.5]]) {
      assert.throws(() => K.insert(original, ...args, []));
    }
    assert.equal(K.checkCue(cue(0, 1, '海'.repeat(K.MAX_TEXT))).text.length, K.MAX_TEXT);
    for (const text of [' ', '\n甲', '甲\n', '甲\n\t \n乙', '海\n　\n面', '甲\n\u00a0\n乙', '甲\0乙', '潮'.repeat(K.MAX_TEXT + 1)]) {
      assert.throws(() => K.insert(original, 1, 0, [cue(1, 2, text)]));
    }
    for (const [start, end] of [[5, 4], [0, 0], [-1, 10], [0.1, 10], [0, K.MAX + 1]]) {
      assert.throws(() => K.checkCue(cue(start, end)));
    }
    assert.deepEqual(original, [cue(10, 30)]);
  });
});

describe('检查、排序和播放定位', () => {
  test('错序 SRT 与 WebVTT 均能读入，按起点稳定排序后才导出 WebVTT', () => {
    const lines = [cue(2000, 3000, '二'), cue(1000, 1300, '一'), cue(1000, 1200, '同起点')];
    const fromSrt = K.read(K.write(srtDoc(lines), 'srt'));
    const fromVtt = K.read('WEBVTT\n\n00:02.000 --> 00:03.000\n二\n\n00:01.000 --> 00:01.300\n一\n\n00:01.000 --> 00:01.200\n同起点');
    for (const doc of [fromSrt, fromVtt]) {
      const check = K.analyze(doc.cues);
      assert.deepEqual(check.order, [1, 2, 0]);
      assert.equal(check.unsorted, 1);
      assert.equal(check.overlaps, 1);
      assert.equal(check.count, 2);
      assert.throws(() => K.write(doc, 'vtt'), /排序/);
      const sorted = K.ordered(doc.cues);
      assert.deepEqual(K.read(K.write({ ...doc, cues: sorted }, 'vtt')).cues, [lines[1], lines[2], lines[0]]);
      assert.throws(() => K.trimOverlaps(doc.cues), /同时/);
      assert.deepEqual(doc.cues, lines);
    }
  });
  test('长句覆盖多个短句时所有相交句均标记，邻接端点按左闭右开计算', () => {
    const lines = [cue(0, 9000), cue(500, 1000), cue(1000, 2000), cue(9000, 10000)];
    const check = K.analyze(lines, 9000);
    assert.equal(check.overlaps, 2);
    assert.equal(check.outside, 1);
    assert.equal(check.count, 4);
    assert.equal(check.reach, 10000);
    assert.deepEqual(check.issues, [['重叠'], ['重叠'], ['重叠'], ['超时']]);
    assert.deepEqual(check.at(-1), []);
    assert.deepEqual(check.at(0), [0]);
    assert.deepEqual(check.at(999), [1, 0]);
    assert.deepEqual(check.at(1000), [2, 0]);
    assert.deepEqual(check.at(2000), [0]);
    assert.deepEqual(check.at(9000), [3]);
    assert.deepEqual(check.at(10000), []);
    assert.equal(K.analyze([]).reach, 0);
    assert.deepEqual(K.analyze([]).at(1), []);
  });
  test('修剪只缩短重叠句尾，保留间隔与元数据，不动输入', () => {
    const lines = [cue(600, 700), cue(100, 500, '雾', { id: 'fog' }), cue(300, 400)];
    const trimmed = K.trimOverlaps(lines);
    assert.deepEqual(trimmed, [{ ...lines[1], end: 300 }, lines[2], lines[0]]);
    assert.equal(K.analyze(trimmed).count, 0);
    assert.equal(lines[1].end, 500);
  });
  test('乱序密集重叠的播放结果与逐句扫描一致，最多展示最近三句', () => {
    const lines = Array.from({ length: 431 }, (_, i) => {
      const start = i * 273 % 1000;
      return cue(start, start + 1 + (i * 103 % 53));
    });
    const check = K.analyze(lines);
    for (let ms = 0; ms <= 1060; ms += 7) {
      const expected = lines.map((_, i) => i)
        .filter(i => lines[i].start <= ms && ms < lines[i].end)
        .sort((a, b) => lines[b].start - lines[a].start || b - a).slice(0, 3);
      assert.deepEqual(check.at(ms), expected, '播放位置 ' + ms);
    }
  });
});

describe('导出边界与大文件', () => {
  test('文件名去除路径、方向控制符、非法字符，不允许任意扩展名', () => {
    assert.equal(K.filename('../folder/风声.SRT', 'vtt'), '风声-已校对.vtt');
    assert.equal(K.filename('C:\\folder\\雨声.WEBVTT', 'srt'), '雨声-已校对.srt');
    assert.equal(K.filename('...\x00<>:"|?*\u202e岸\u2069. .vtt', 'srt'), '岸-已校对.srt');
    assert.equal(K.filename('....srt', 'srt'), '字幕-已校对.srt');
    assert.throws(() => K.filename('甲.srt', '../../nested/srt'));
    for (const char of ['a', '海', '🌊']) {
      const name = K.filename(char.repeat(300) + '.srt', 'srt');
      assert.ok(Buffer.byteLength(name, 'utf8') <= 255);
      assert.equal(Buffer.from(name).toString('utf8'), name);
      assert.ok(name.startsWith(char) && name.endsWith('-已校对.srt'));
    }
  });
  test('输出按实际 UTF-8 字节和换行计算，恰好 4 MiB 能重读，多 1 字节即拒绝', () => {
    for (const kind of ['srt', 'vtt']) {
      const text = '潮'.repeat(K.MAX_TEXT);
      const lines = Array.from({ length: 69 }, (_, i) => cue(2 * i, 2 * i + 1, text));
      const last = cue(139, 140, 'a');
      const doc = srtDoc([...lines, last]);
      const spare = K.MAX_BYTES - Buffer.byteLength(K.write(doc, kind)) + 1;
      last.text = '潮'.repeat(Math.floor(spare / 3)) + 'a'.repeat(spare % 3);
      const output = K.write(doc, kind);
      assert.equal(Buffer.byteLength(output), K.MAX_BYTES);
      assert.deepEqual(K.read(output).cues, doc.cues);
      last.text += 'a';
      assert.throws(() => K.write(doc, kind), /4 MiB/);
    }
  });
  test('两万句可回读、整轨校准和定位，超过上限的导入、追加、拆分被阻止', () => {
    assert.equal(K.MAX_CUES, 20000);
    const lines = Array.from({ length: K.MAX_CUES }, (_, i) => cue(i * 200, i * 200 + 150, '潮' + i));
    const saved = K.write(srtDoc(lines), 'srt');
    const read = K.read(saved);
    assert.deepEqual(read.cues, lines);
    const synced = K.sync(read.cues, 0, 1, 1000, 1001);
    assert.deepEqual(synced, K.shift(lines, 1));
    const check = K.analyze(synced);
    assert.equal(check.count, 0);
    assert.equal(check.reach, 3999951);
    for (const i of [0, 1, 9999, 19998, 19999]) {
      assert.deepEqual(check.at(i * 200 + 1), [i]);
      assert.deepEqual(check.at(i * 200 + 151), []);
    }
    assert.throws(() => K.read(saved + '\r\n20001\r\n01:07:00,000 --> 01:07:00,200\r\n潮'), /20,000/);
    const tooMany = srtDoc([...lines, cue(4000000, 4000100)]);
    for (const kind of ['srt', 'vtt']) assert.throws(() => K.write(tooMany, kind), /20,000/);
    assert.throws(() => K.insert(lines, 0, 0, [cue(1, 2)]), /20,000/);
    assert.throws(() => K.split(lines, 0, 100, 1), /20,000/);
  });
});
