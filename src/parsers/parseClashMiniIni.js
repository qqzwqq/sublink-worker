/**
 * Parser for subconverter-style Clash Mini INI files.
 * Supports ruleset= and custom_proxy_group= directives used by Clash Mini.
 */
export function parseClashMiniIni(source = '') {
  if (typeof source !== 'string' || !source.trim()) return { providers: {}, groups: [], rules: [] };
  const providers = {};
  const groups = [];
  const rules = [];
  const groupNames = new Set();
  const ruleKeys = new Set();
  const lines = source.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('ruleset=')) {
      const value = line.slice(8);
      const comma = value.indexOf(',');
      if (comma < 1) continue;
      const group = value.slice(0, comma).trim();
      const url = value.slice(comma + 1).trim();
      if (!group || !/^https?:\/\//i.test(url)) {
        if (url !== '[]FINAL') continue;
      }
      if (url === '[]FINAL') {
        rules.push({ type: 'MATCH', target: group });
        continue;
      }
      let name = url.split('/').pop().replace(/\.list(?:\?.*)?$/i, '').replace(/[^\w-]/g, '-');
      if (!name) name = 'remote-' + (Object.keys(providers).length + 1);
      const base = name;
      let suffix = 2;
      while (providers[name] && providers[name].url !== url) name = base + '-' + suffix++;
      providers[name] = {
        type: 'http', behavior: 'classical', format: 'text',
        url, path: `./ruleset/clash-mini/${name}.yaml`, interval: 86400
      };
      const ruleKey = name + '|' + group;
      if (!ruleKeys.has(ruleKey)) {
        rules.push({ type: 'RULE-SET', provider: name, target: group });
        ruleKeys.add(ruleKey);
      }
      continue;
    }
    if (line.startsWith('custom_proxy_group=')) {
      const parts = line.slice(19).split('`');
      if (parts.length < 3) continue;
      const name = parts[0].trim();
      const type = parts[1].trim();
      if (!name || !['select', 'url-test', 'fallback', 'load-balance'].includes(type)) continue;
      const tokens = parts.slice(2);
      const group = { name, type, proxies: [] };
      let filter = null;
      for (const token of tokens) {
        const item = token.trim();
        if (!item) continue;
        if (item.startsWith('[]')) group.proxies.push(item.slice(2));
        else if (item.startsWith('(') && item.endsWith(')')) filter = item.slice(1, -1);
        else if (/^https?:\/\//i.test(item)) group.url = item;
        else if (/^\d+(?:,\d+){1,2}$/.test(item)) {
          const [interval, tolerance, ...rest] = item.split(',').map(Number);
          group.interval = interval;
          if (tolerance) group.tolerance = tolerance;
          if (rest.length) group.lazy = rest[0] === 0;
        } else if (item === '.*') filter = '.*';
      }
      if (filter) group.filter = filter;
      if (group.type !== 'select' && !group.url) group.url = 'https://www.gstatic.com/generate_204';
      if (!group.interval && group.type !== 'select') group.interval = 300;
      if (!groupNames.has(name)) { groups.push(group); groupNames.add(name); }
    }
  }
  // De-duplicate remote providers while retaining the first rule position.
  return { providers, groups, rules };
}
