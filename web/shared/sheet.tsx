import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { closeSheet } from '../state/studio.ts';
import { CloseIcon, IconButton } from './elements.tsx';

/** 弹窗。原生 dialog 负责焦点范围、Esc 和关闭后把焦点还给打开它的按钮。 */
export function Sheet({
  title,
  size = '',
  foot,
  children,
}: {
  title: string;
  size?: '' | 'wide' | 'compact';
  foot?: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    el.querySelector<HTMLElement>('.sheetHead button')?.focus({
      preventScroll: true,
    });
    return () => el.close();
  }, []);
  // 换了内容后，原来有焦点的按钮可能已经不在。
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.contains(document.activeElement))
      el.focus({ preventScroll: true });
  });
  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={'sheet ' + size}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        closeSheet();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSheet();
      }}
    >
      <div className="sheetFrame">
        <div className="sheetHead">
          <h2>{title}</h2>
          <IconButton icon={CloseIcon} label="关闭" onClick={closeSheet} />
        </div>
        <div className="sheetBody">{children}</div>
        {foot && <div className="sheetFoot">{foot}</div>}
      </div>
    </dialog>
  );
}
