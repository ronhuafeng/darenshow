import type { z } from 'zod';
import { collabOperations } from './collab.ts';
import type { Operation } from './define.ts';
import { jobOperations } from './jobs.ts';
import { lineupOperations } from './lineup.ts';
import { projectOperations } from './projects.ts';

/** 界面上能改动项目的全部操作。网页、HTTP 接口和 MCP 工具用同一份。 */
export const operations = {
  ...lineupOperations,
  ...projectOperations,
  ...jobOperations,
  ...collabOperations,
};
export type OperationName = keyof typeof operations;
export type InputOf<N extends OperationName> = z.input<
  (typeof operations)[N]['input']
>;
export const isOperation = (name: string): name is OperationName =>
  Object.hasOwn(operations, name);
export const operation = (name: OperationName): Operation => operations[name];
