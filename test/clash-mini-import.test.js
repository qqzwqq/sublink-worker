import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { parseClashMiniIni } from '../src/parsers/parseClashMiniIni.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';

describe('Clash Mini INI import', () => {
  const sample = [
    'ruleset=✨ AI1,https://example.com/AI.list',
    'ruleset=🎬 流媒体,https://example.com/Netflix.list',
    'ruleset=🎬 流媒体,https://example.com/Netflix.list',
    'ruleset=➡️ 国内,[]FINAL',
    'custom_proxy_group=✨ AI1`select`[]DIRECT`[]所有-手动`[]香港-自动',
    'custom_proxy_group=➡️ 国内`select`[]DIRECT`[]所有-手动',
    'custom_proxy_group=所有-手动`select`.*',
    'custom_proxy_group=香港-自动`url-test`(香港|HK|🇭🇰)`https://www.gstatic.com/generate_204`180,5,100'
  ].join('\n');

  it('parses remote providers, strategy groups and final rules without duplicates', () => {
    const parsed = parseClashMiniIni(sample);
    expect(Object.keys(parsed.providers)).toHaveLength(2);
    expect(parsed.rules).toHaveLength(3);
    expect(parsed.rules[2]).toEqual({ type: 'MATCH', target: '➡️ 国内' });
    expect(parsed.groups.map(group => group.name)).toEqual(['✨ AI1', '➡️ 国内', '所有-手动', '香港-自动']);
  });

  it('returns empty structures for empty input', () => {
    expect(parseClashMiniIni('')).toEqual({ providers: {}, groups: [], rules: [] });
  });

  it('integrates imported providers, node groups and routing into Clash output', async () => {
    const nodes = [
      'ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#香港-01',
      'ss://YWVzLTEyOC1nY206dGVzdA@example.com:444#美国-01'
    ].join('\n');
    const builder = new ClashConfigBuilder(nodes, 'minimal', [], null, 'zh-CN', 'mihomo', false, false, '', '', true, sample);
    const output = yaml.load(await builder.build());
    expect(Object.values(output['rule-providers']).some(provider => provider.url === 'https://example.com/AI.list')).toBe(true);
    expect(output.rules).toContain('RULE-SET,AI,✨ AI1');
    // Upstream rules must be evaluated before generated category rules.
    expect(output.rules[0]).toBe('RULE-SET,AI,✨ AI1');
    expect(output.rules).toContain('MATCH,➡️ 国内');
    expect(output['proxy-groups'].some(group => group.name === '香港-自动' && group.proxies.includes('香港-01'))).toBe(true);
    expect(output['proxy-groups'].some(group => group.name === '所有-手动' && group.proxies.includes('美国-01'))).toBe(true);
  });

  it('does not emit empty imported node groups when there are no subscription nodes', async () => {
    const builder = new ClashConfigBuilder('', 'minimal', [], null, 'zh-CN', 'mihomo', false, false, '', '', true, sample);
    const output = yaml.load(await builder.build());
    expect(output['proxy-groups'].some(group => group.name === '所有-手动')).toBe(false);
  });
});
