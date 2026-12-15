// TOOLING (not shipped in the app): decide whether a site's robots.txt lets us fetch a path.
// Follows the usual rules: the group naming our agent beats the "*" group, the longest matching
// rule wins, Allow wins a tie, "*" matches any text and a trailing "$" means the end of the path.

interface Rule {
  allow: boolean;
  pattern: string;
}

interface Group {
  agents: string[];
  rules: Rule[];
}

function parseGroups(robotsTxt: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent') {
      // Consecutive User-agent lines share one group; one after rules starts a new group.
      if (current === null || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((field === 'allow' || field === 'disallow') && current !== null) {
      current.rules.push({ allow: field === 'allow', pattern: value });
    }
  }
  return groups;
}

function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}${anchored ? '$' : ''}`);
}

/** `path` includes the query string, e.g. "/Recipe-Details.aspx?id=12". */
export function isAllowedByRobots(robotsTxt: string, userAgent: string, path: string): boolean {
  const product = userAgent.split('/')[0].trim().toLowerCase();
  const groups = parseGroups(robotsTxt);
  const named = groups.filter((group) => group.agents.some((agent) => agent !== '*' && agent !== '' && product.includes(agent)));
  const applicable = named.length > 0 ? named : groups.filter((group) => group.agents.includes('*'));

  let best: { length: number; allow: boolean } | null = null;
  for (const rule of applicable.flatMap((group) => group.rules)) {
    if (rule.pattern === '' || !patternToRegExp(rule.pattern).test(path)) continue;
    const length = rule.pattern.length;
    if (best === null || length > best.length || (length === best.length && rule.allow)) {
      best = { length, allow: rule.allow };
    }
  }
  return best === null ? true : best.allow;
}
