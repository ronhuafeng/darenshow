import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { say } from '../state/studio.ts';

/** 按字段名取值；没有的字段和未勾选的框为空字符串。 */
export type Values = (name: string) => string;

export const valuesOf =
  (form: HTMLFormElement): Values =>
  (name) => {
    const value = new FormData(form).get(name);
    return typeof value === 'string' ? value : '';
  };

/** 必填项只填空格也算没填。 */
export function Form({
  id,
  className,
  onSubmit,
  onInput,
  children,
}: {
  id: string;
  className?: string;
  onSubmit: (values: Values) => void;
  onInput?: (values: Values) => void;
  children: ReactNode;
}) {
  return (
    <form
      id={id}
      className={className}
      autoComplete="off"
      onInput={(e) => onInput?.(valuesOf(e.currentTarget))}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const blank = [...form.elements].some(
          (x) =>
            (x instanceof HTMLInputElement ||
              x instanceof HTMLTextAreaElement) &&
            x.required &&
            !x.value.trim(),
        );
        if (blank) say('请填写实际内容。');
        else onSubmit(valuesOf(form));
      }}
    >
      {children}
    </form>
  );
}

export const Field = ({
  label,
  required = true,
  ...rest
}: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="field">
    <span>{label}</span>
    <input required={required} {...rest} />
  </label>
);
export const Area = ({
  label,
  rows = 3,
  required = true,
  ...rest
}: { label: ReactNode } & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <label className="field">
    <span>{label}</span>
    <textarea rows={rows} required={required} {...rest} />
  </label>
);
export type Option = string | readonly [string | number, string];
export const Options = ({ options }: { options: readonly Option[] }) =>
  options.map((x) => {
    const [value, label] = typeof x === 'string' ? [x, x] : x;
    return (
      <option key={value} value={value}>
        {label}
      </option>
    );
  });
export const Pick = ({
  label,
  options,
  ...rest
}: {
  label: ReactNode;
  options: readonly Option[];
} & SelectHTMLAttributes<HTMLSelectElement>) => (
  <label className="field">
    <span>{label}</span>
    <select {...rest}>
      <Options options={options} />
    </select>
  </label>
);
export const Check = ({
  children,
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) => (
  <label className="inline">
    <input type="checkbox" {...rest} />
    {children}
  </label>
);
