import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';

const useColor = output.isTTY && !process.env.NO_COLOR;
const wrap = (code) => (str) => (useColor ? `\x1b[${code}m${str}\x1b[0m` : str);

export const color = {
  bold: wrap('1'),
  dim: wrap('2'),
  red: wrap('31'),
  green: wrap('32'),
  yellow: wrap('33'),
  cyan: wrap('36'),
};

/**
 * Prompt for a single line of text with a default value.
 */
export async function textPrompt({ message, defaultValue }) {
  const rl = readline.createInterface({ input, output });
  try {
    const suffix = defaultValue ? ` ${color.dim(`(${defaultValue})`)}` : '';
    const answer = await new Promise((resolve) => {
      rl.question(`${color.cyan('?')} ${color.bold(message)}${suffix} `, resolve);
    });
    return answer.trim() || defaultValue;
  } finally {
    rl.close();
  }
}

/**
 * Vite-style interactive arrow-key selector.
 * Falls back to numbered input if stdin does not support raw mode.
 */
export async function selectPrompt({ message, choices }) {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return fallbackSelect(message, choices);
  }

  let selectedIndex = 0;
  let renderedLines = 0;

  const render = (final = false) => {
    if (renderedLines > 0) {
      output.write(`\x1b[${renderedLines}A\x1b[0J`);
    }

    if (final) {
      const chosen = choices[selectedIndex];
      output.write(`${color.green('✔')} ${color.bold(message)} ${color.cyan(chosen.label)}\n`);
      renderedLines = 0;
      return;
    }

    const lines = [
      `${color.cyan('?')} ${color.bold(message)} ${color.dim('(Use arrow keys)')}`,
      ...choices.map((choice, idx) => {
        const isSelected = idx === selectedIndex;
        const pointer = isSelected ? color.cyan('❯') : ' ';
        const label = isSelected ? color.cyan(color.bold(choice.label)) : choice.label;
        const hint = choice.hint ? ` ${color.dim(`— ${choice.hint}`)}` : '';
        return `  ${pointer} ${label}${hint}`;
      }),
    ];

    output.write(lines.join('\n') + '\n');
    renderedLines = lines.length;
  };

  readline.emitKeypressEvents(input);
  const wasRaw = input.isRaw;
  input.setRawMode(true);
  input.resume();
  output.write('\x1b[?25l'); // Hide cursor

  try {
    render(false);

    return await new Promise((resolve, reject) => {
      const onKeypress = (_str, key = {}) => {
        if (key.ctrl && key.name === 'c') {
          cleanup();
          reject(new Error('Cancelled by user'));
          return;
        }
        if (key.name === 'up' || key.name === 'k') {
          selectedIndex = (selectedIndex - 1 + choices.length) % choices.length;
          render(false);
        } else if (key.name === 'down' || key.name === 'j') {
          selectedIndex = (selectedIndex + 1) % choices.length;
          render(false);
        } else if (key.name === 'return' || key.name === 'enter') {
          cleanup();
          render(true);
          resolve(choices[selectedIndex].value);
        }
      };

      const cleanup = () => {
        input.removeListener('keypress', onKeypress);
      };

      input.on('keypress', onKeypress);
    });
  } finally {
    output.write('\x1b[?25h'); // Restore cursor
    if (typeof input.setRawMode === 'function') {
      input.setRawMode(Boolean(wasRaw));
    }
    input.pause();
  }
}

async function fallbackSelect(message, choices) {
  const rl = readline.createInterface({ input, output });
  try {
    output.write(`${color.cyan('?')} ${color.bold(message)}\n`);
    choices.forEach((choice, idx) => {
      output.write(`  ${idx + 1}) ${choice.label}\n`);
    });
    const answer = await new Promise((resolve) => {
      rl.question(`Select [1-${choices.length}] (default 1): `, resolve);
    });
    const parsed = Number.parseInt(answer.trim(), 10);
    const idx = parsed >= 1 && parsed <= choices.length ? parsed - 1 : 0;
    return choices[idx].value;
  } finally {
    rl.close();
  }
}
