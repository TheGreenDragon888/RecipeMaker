// TOOLING: reading a site's robots.txt (tools/recipe-images/robots.ts).
import { isAllowedByRobots } from '../../../tools/recipe-images/robots';

const AGENT = 'RecipeMakerStudentProject';

describe('isAllowedByRobots', () => {
  it('allows everything when robots.txt is empty', () => {
    expect(isAllowedByRobots('', AGENT, '/recipe/1')).toBe(true);
  });

  it('blocks every path when the * group disallows /', () => {
    expect(isAllowedByRobots('User-agent: *\nDisallow: /', AGENT, '/recipe/1')).toBe(false);
  });

  it('blocks only paths that start with a disallowed prefix', () => {
    const robots = 'User-agent: *\nDisallow: /private/';
    expect(isAllowedByRobots(robots, AGENT, '/private/a')).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, '/recipe/a')).toBe(true);
  });

  it('allows everything when Disallow is empty', () => {
    expect(isAllowedByRobots('User-agent: *\nDisallow:', AGENT, '/anything')).toBe(true);
  });

  it('lets a longer Allow rule beat a shorter Disallow rule', () => {
    const robots = 'User-agent: *\nDisallow: /recipes/\nAllow: /recipes/public/';
    expect(isAllowedByRobots(robots, AGENT, '/recipes/public/1')).toBe(true);
    expect(isAllowedByRobots(robots, AGENT, '/recipes/secret/1')).toBe(false);
  });

  it('lets Allow win when Allow and Disallow match equally well', () => {
    expect(isAllowedByRobots('User-agent: *\nDisallow: /a\nAllow: /a', AGENT, '/a')).toBe(true);
  });

  it('uses the group that names our agent instead of the * group', () => {
    const robots = 'User-agent: *\nDisallow: /\n\nUser-agent: RecipeMakerStudentProject\nDisallow: /admin/';
    expect(isAllowedByRobots(robots, AGENT, '/recipe/1')).toBe(true);
    expect(isAllowedByRobots(robots, AGENT, '/admin/x')).toBe(false);
  });

  it('matches the agent name without regard to capitals or version suffix', () => {
    const robots = 'User-agent: recipemakerstudentproject\nDisallow: /';
    expect(isAllowedByRobots(robots, 'RecipeMakerStudentProject/1.0', '/x')).toBe(false);
  });

  it('shares one rule set between consecutive User-agent lines', () => {
    const robots = 'User-agent: SomeBot\nUser-agent: *\nDisallow: /x/';
    expect(isAllowedByRobots(robots, AGENT, '/x/1')).toBe(false);
  });

  it('ignores comments, blank lines and capitals in field names', () => {
    const robots = '# hello\n\nUSER-AGENT: *   # everyone\ndisallow: /nope   # no\n';
    expect(isAllowedByRobots(robots, AGENT, '/nope/1')).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, '/yes')).toBe(true);
  });

  it('supports * inside a rule', () => {
    const robots = 'User-agent: *\nDisallow: /*/print';
    expect(isAllowedByRobots(robots, AGENT, '/recipe/1/print')).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, '/recipe/1')).toBe(true);
  });

  it('supports $ as the end of the path', () => {
    const robots = 'User-agent: *\nDisallow: /*.pdf$';
    expect(isAllowedByRobots(robots, AGENT, '/menu.pdf')).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, '/menu.pdf.html')).toBe(true);
  });

  it('checks the query string too, since some sites keep the recipe in it', () => {
    const robots = 'User-agent: *\nDisallow: /Recipe-Details.aspx?id=9';
    expect(isAllowedByRobots(robots, AGENT, '/Recipe-Details.aspx?id=912')).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, '/Recipe-Details.aspx?id=12')).toBe(true);
  });

  it('allows everything when no group applies to us', () => {
    expect(isAllowedByRobots('User-agent: OtherBot\nDisallow: /', AGENT, '/x')).toBe(true);
  });
});
