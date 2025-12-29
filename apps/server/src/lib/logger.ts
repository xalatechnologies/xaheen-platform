/**
 * Logger utility using Winston
 */

import winston from 'winston';

const LOG_LEVEL = process.env.LOG_LEVEL || 'info';
const LOG_FILE = process.env.LOG_FILE;

const format = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, context, ...meta }) => {
    const ctx = context ? `[${context}]` : '';
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} ${level.toUpperCase()} ${ctx} ${message}${metaStr}`;
  })
);

const transports: winston.transport[] = [
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      format
    ),
  }),
];

if (LOG_FILE) {
  transports.push(
    new winston.transports.File({
      filename: LOG_FILE,
      format,
    })
  );
}

const logger = winston.createLogger({
  level: LOG_LEVEL,
  transports,
});

export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  debug(message: string, meta?: Record<string, unknown>): void;
}

export function createLogger(context: string): Logger {
  return {
    info: (message: string, meta?: Record<string, unknown>) => 
      logger.info(message, { context, ...meta }),
    warn: (message: string, meta?: Record<string, unknown>) => 
      logger.warn(message, { context, ...meta }),
    error: (message: string, meta?: Record<string, unknown>) => 
      logger.error(message, { context, ...meta }),
    debug: (message: string, meta?: Record<string, unknown>) => 
      logger.debug(message, { context, ...meta }),
  };
}

export default logger;
