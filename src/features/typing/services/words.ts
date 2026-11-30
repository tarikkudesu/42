import type { TypingWordMode } from '../types';

const STANDARD_WORDS = [
  'about', 'above', 'across', 'action', 'actual', 'after', 'again', 'against', 'almost', 'alone',
  'along', 'always', 'among', 'anchor', 'another', 'answer', 'around', 'arrive', 'aspect', 'balance',
  'beacon', 'became', 'because', 'become', 'before', 'begin', 'behind', 'believe', 'below', 'beside',
  'between', 'beyond', 'bridge', 'bright', 'bring', 'brother', 'build', 'button', 'calm', 'canvas',
  'center', 'certain', 'chance', 'change', 'chapter', 'charge', 'choose', 'circle', 'clear', 'close',
  'cloud', 'coffee', 'column', 'common', 'company', 'compare', 'complete', 'control', 'corner', 'could',
  'course', 'cover', 'create', 'current', 'custom', 'daily', 'dance', 'decade', 'decide', 'detail',
  'develop', 'direct', 'divide', 'doctor', 'dollar', 'double', 'dream', 'driven', 'during', 'early',
  'earth', 'easily', 'editor', 'effect', 'effort', 'either', 'energy', 'engine', 'enough', 'ensure',
  'enter', 'entire', 'equal', 'escape', 'event', 'every', 'exact', 'example', 'except', 'expand',
  'expect', 'expert', 'explain', 'extend', 'factor', 'family', 'famous', 'father', 'feature', 'field',
  'figure', 'filter', 'final', 'finger', 'finish', 'first', 'flight', 'focus', 'follow', 'force',
  'forest', 'forget', 'format', 'former', 'forward', 'found', 'frame', 'friend', 'front', 'future',
  'garden', 'gather', 'general', 'gentle', 'global', 'golden', 'govern', 'ground', 'group', 'growth',
  'handle', 'happen', 'harbor', 'health', 'heart', 'heavy', 'helper', 'hidden', 'history', 'holder',
  'honest', 'horizon', 'human', 'hundred', 'ideal', 'image', 'impact', 'import', 'improve', 'include',
  'index', 'inside', 'instead', 'intent', 'island', 'issue', 'journal', 'journey', 'keeper', 'kernel',
  'keyboard', 'knowledge', 'lantern', 'large', 'later', 'launch', 'layer', 'leader', 'learn', 'letter',
  'level', 'library', 'light', 'limit', 'listen', 'little', 'local', 'logic', 'longer', 'manage',
  'manner', 'margin', 'market', 'master', 'matter', 'measure', 'member', 'memory', 'mental', 'method',
  'middle', 'minute', 'mirror', 'mobile', 'modern', 'moment', 'month', 'morning', 'motion', 'mountain',
  'native', 'nature', 'nearby', 'nearly', 'network', 'never', 'normal', 'notice', 'number', 'object',
  'observe', 'obtain', 'office', 'often', 'option', 'orange', 'order', 'origin', 'other', 'output',
  'paper', 'parent', 'partner', 'passage', 'pattern', 'peace', 'people', 'period', 'permit', 'person',
  'phrase', 'picture', 'piece', 'place', 'plain', 'planet', 'player', 'please', 'pocket', 'point',
  'policy', 'portal', 'power', 'practice', 'prepare', 'present', 'press', 'pretty', 'price', 'primary',
  'print', 'private', 'problem', 'process', 'produce', 'program', 'project', 'promise', 'protect', 'provide',
  'public', 'purpose', 'python', 'quality', 'quarter', 'quiet', 'quick', 'quietly', 'radio', 'random',
  'range', 'rather', 'reader', 'ready', 'reason', 'receive', 'record', 'reduce', 'reflect', 'region',
  'remain', 'remember', 'remote', 'remove', 'render', 'repair', 'repeat', 'report', 'require', 'reserve',
  'resolve', 'respect', 'result', 'return', 'reveal', 'review', 'rhythm', 'river', 'robust', 'route',
  'sample', 'school', 'screen', 'search', 'season', 'second', 'secret', 'section', 'select', 'sense',
  'series', 'server', 'service', 'session', 'settle', 'shadow', 'shape', 'share', 'shift', 'should',
  'signal', 'silent', 'silver', 'simple', 'simply', 'single', 'sister', 'small', 'smooth', 'social',
  'solid', 'solve', 'source', 'space', 'speak', 'special', 'speech', 'speed', 'spirit', 'stable',
  'stage', 'stand', 'standard', 'start', 'state', 'station', 'steady', 'still', 'stone', 'story',
  'stream', 'street', 'strong', 'study', 'style', 'subject', 'submit', 'sudden', 'summer', 'supply',
  'support', 'surface', 'switch', 'symbol', 'system', 'table', 'target', 'teach', 'temple', 'theory',
  'there', 'these', 'thing', 'think', 'third', 'thought', 'thread', 'three', 'through', 'ticket',
  'timber', 'today', 'together', 'tomorrow', 'touch', 'toward', 'track', 'trade', 'train', 'travel',
  'treat', 'trend', 'trial', 'trust', 'truth', 'under', 'union', 'unique', 'until', 'update',
  'useful', 'usual', 'valley', 'value', 'vector', 'version', 'vessel', 'vision', 'visit', 'visual',
  'voice', 'volume', 'wander', 'water', 'weather', 'weight', 'where', 'which', 'while', 'white',
  'whole', 'window', 'winter', 'within', 'without', 'wonder', 'worker', 'world', 'write', 'young',
];

const CODE42_WORDS = [
  'malloc', 'calloc', 'realloc', 'free', 'pointer', 'struct', 'typedef', 'sizeof', 'printf', 'write',
  'read', 'open', 'close', 'fork', 'execve', 'waitpid', 'pipe', 'dup2', 'signal', 'sigaction',
  'pthread', 'mutex', 'unlock', 'deadlock', 'philosopher', 'libft', 'gnl', 'push-swap', 'minishell', 'cub3d',
  'inception', 'transcendence', 'norminette', 'makefile', 'header', 'static', 'extern', 'volatile', 'const', 'unsigned',
  'buffer', 'offset', 'stack', 'heap', 'linked', 'list', 'binary', 'tree', 'graph', 'vertex',
  'socket', 'epoll', 'select', 'poll', 'listen', 'accept', 'bind', 'connect', 'http', 'server',
  'client', 'request', 'response', 'status', 'router', 'proxy', 'docker', 'compose', 'container', 'volume',
  'kernel', 'syscall', 'errno', 'valgrind', 'leak', 'segfault', 'compile', 'linker', 'object', 'flag',
  'wall', 'wextra', 'werror', 'debug', 'trace', 'radix', 'quicksort', 'mergesort', 'hash', 'bucket',
  'class', 'method', 'virtual', 'override', 'template', 'vector', 'iterator', 'string', 'stream', 'thread',
  'async', 'await', 'promise', 'module', 'export', 'import', 'schema', 'query', 'token', 'oauth',
];

export function generateWords(count: number, mode: TypingWordMode): string {
  const pool = mode === 'code42' ? CODE42_WORDS : STANDARD_WORDS;
  const chosen: string[] = [];
  let prev = '';

  for (let i = 0; i < count; i++) {
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && next === prev) {
      next = pool[(pool.indexOf(next) + 1) % pool.length];
    }
    chosen.push(next);
    prev = next;
  }

  return chosen.join(' ');
}
