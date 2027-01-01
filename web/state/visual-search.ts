import { creators } from '../../src/domain/creators.ts';
import { inPool } from '../../src/domain/eligibility.ts';
import extra from '../art/extra.webp';
import frames from '../art/frames.webp';
import {
  closeSheet,
  getState,
  noFilters,
  project,
  say,
  update,
} from './studio.ts';

const SIDE = 12;
/** 两张拼图里各有 3 × 4 帧。 */
const PER_SHEET = 12;

/** 按颜色分布和构图区域找相似作品，只在本机比较，不影响资格与评分。 */
export async function searchByImage(input: number | File): Promise<void> {
  try {
    const sheets = await Promise.all(
      [frames, extra].map(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      }),
    );
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) throw new Error('无法读取画面');
    const pixels = (
      img: HTMLImageElement | ImageBitmap,
      col = 0,
      row = 0,
      cols = 1,
      rows = 1,
    ) => {
      const w = img.width / cols;
      const h = img.height / rows;
      g.drawImage(
        img,
        col * w + 1,
        row * h + 1,
        w - 2,
        h - 2,
        0,
        0,
        SIDE,
        SIDE,
      );
      return g.getImageData(0, 0, SIDE, SIDE).data;
    };
    const frame = (id: number) => {
      const sheet = sheets[Math.floor(id / PER_SHEET)];
      if (!sheet) throw new Error('没有这一帧');
      return pixels(sheet, id % 3, Math.floor((id % PER_SHEET) / 3), 3, 4);
    };
    let target: Uint8ClampedArray;
    if (typeof input === 'number') target = frame(input);
    else {
      const bitmap = await createImageBitmap(input);
      target = pixels(bitmap);
      bitmap.close();
    }
    const distance = (id: number) =>
      frame(id).reduce((sum, x, i) => sum + (x - (target[i] ?? 0)) ** 2, 0);
    const sight = creators
      .filter((c) => inPool(project(), c.id))
      .map((c) => ({
        id: c.id,
        gap: Math.min(...c.works.map((w) => distance(w.frame))),
      }))
      .sort((a, b) => a.gap - b.gap)
      .map((x) => x.id);
    const { page } = getState();
    closeSheet();
    update({
      filters: { ...noFilters, sight },
      page: page === 'match' ? page : 'library',
    });
    say('已按画面相似度重排，匹配分保持不变');
  } catch {
    say('暂时无法读取图片，请选择 JPG、PNG 或 WebP。');
  }
}
