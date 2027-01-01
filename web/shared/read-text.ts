import { say } from '../state/studio.ts';

export async function readText(
  file: File,
  done: (text: string) => void,
): Promise<void> {
  if (file.size > 3_000_000) return say('请使用小于 3 MB 的文本文件。');
  try {
    done(await file.text());
  } catch {
    say('文本读取失败，请检查编码。');
  }
}
