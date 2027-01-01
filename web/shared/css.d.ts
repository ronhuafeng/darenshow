import 'react';

declare module 'react' {
  interface CSSProperties {
    /** 头像尺寸。 */
    '--face'?: string;
  }
}
