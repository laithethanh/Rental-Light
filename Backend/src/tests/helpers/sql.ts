import { readFileSync } from 'node:fs';
import { createConnection, type Connection, type ConnectionOptions } from 'mysql2/promise';

const DELIMITER_DIRECTIVE = /^[ \t]*DELIMITER[ \t]+(\S+)/i;
const DATABASE_STATEMENT = /^(?:CREATE\s+DATABASE|DROP\s+DATABASE|USE)\b/i;

const stripLeadingComments = (statement: string): string => {
  let remaining = statement;

  while (remaining.length > 0) {
    const trimmed = remaining.trimStart();

    if (trimmed.startsWith('--') || trimmed.startsWith('#')) {
      const newlineIndex = trimmed.indexOf('\n');
      remaining = newlineIndex === -1 ? '' : trimmed.slice(newlineIndex + 1);
      continue;
    }

    if (trimmed.startsWith('/*')) {
      const endIndex = trimmed.indexOf('*/', 2);
      remaining = endIndex === -1 ? '' : trimmed.slice(endIndex + 2);
      continue;
    }

    return trimmed;
  }

  return '';
};

/**
 * Splits a MySQL script into executable statements.
 *
 * Supports quoted strings/identifiers, `--`, `#` and block comments, and
 * `DELIMITER` directives used by trigger/procedure files.
 */
export const splitSqlStatements = (script: string): string[] => {
  const statements: string[] = [];
  let delimiter = ';';
  let buffer = '';
  let quote: "'" | '"' | '`' | null = null;
  let inLineComment = false;
  let inBlockComment = false;
  let atLineStart = true;
  let index = 0;

  const flush = (): void => {
    const statement = buffer.trim();
    buffer = '';

    if (statement.length > 0 && stripLeadingComments(statement).length > 0) {
      statements.push(statement);
    }
  };

  while (index < script.length) {
    if (atLineStart && quote === null && !inLineComment && !inBlockComment) {
      const directive = DELIMITER_DIRECTIVE.exec(script.slice(index));

      if (directive !== null) {
        delimiter = directive[1];
        index += directive[0].length;

        while (index < script.length && script[index] !== '\n') {
          index += 1;
        }

        if (index < script.length) {
          index += 1;
        }

        atLineStart = true;
        continue;
      }
    }

    const character = script[index];
    const next = script[index + 1];

    if (inLineComment) {
      buffer += character;
      index += 1;

      if (character === '\n') {
        inLineComment = false;
        atLineStart = true;
      }

      continue;
    }

    if (inBlockComment) {
      buffer += character;
      index += 1;

      if (character === '*' && next === '/') {
        buffer += next;
        index += 1;
        inBlockComment = false;
      }

      continue;
    }

    if (quote !== null) {
      buffer += character;
      index += 1;

      if (character === '\\' && index < script.length) {
        buffer += script[index];
        index += 1;
        continue;
      }

      if (character === quote) {
        if (script[index] === quote) {
          buffer += script[index];
          index += 1;
          continue;
        }

        quote = null;
      }

      continue;
    }

    if (character === "'" || character === '"' || character === '`') {
      quote = character;
      buffer += character;
      index += 1;
      atLineStart = false;
      continue;
    }

    if (
      character === '-' &&
      next === '-' &&
      (script[index + 2] === undefined || /\s/.test(script[index + 2]))
    ) {
      inLineComment = true;
      buffer += character;
      index += 1;
      atLineStart = false;
      continue;
    }

    if (character === '#') {
      inLineComment = true;
      buffer += character;
      index += 1;
      atLineStart = false;
      continue;
    }

    if (character === '/' && next === '*') {
      inBlockComment = true;
      buffer += '/*';
      index += 2;
      atLineStart = false;
      continue;
    }

    if (script.startsWith(delimiter, index)) {
      index += delimiter.length;
      flush();
      atLineStart = false;
      continue;
    }

    buffer += character;
    index += 1;
    atLineStart = character === '\n';
  }

  flush();
  return statements;
};

export interface ApplySqlOptions {
  skipDatabaseStatements?: boolean;
}

export const applySqlScript = async (
  connection: Connection,
  script: string,
  options: ApplySqlOptions = {},
): Promise<void> => {
  for (const statement of splitSqlStatements(script)) {
    if (options.skipDatabaseStatements && DATABASE_STATEMENT.test(stripLeadingComments(statement))) {
      continue;
    }

    await connection.query(statement);
  }
};

export const readSqlFile = (filePath: string): string =>
  readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');

export const applySqlFile = async (
  connection: Connection,
  filePath: string,
  options: ApplySqlOptions = {},
): Promise<void> => {
  await applySqlScript(connection, readSqlFile(filePath), options);
};

export const createSqlConnection = async (
  options: ConnectionOptions,
): Promise<Connection> =>
  createConnection({
    // Test MySQL containers use caching_sha2_password without TLS; allow the
    // mysql2 client to fetch the server public key over the local Docker network.
    allowPublicKeyRetrieval: true,
    ...options,
    charset: 'utf8mb4',
    multipleStatements: false,
  } as ConnectionOptions);


