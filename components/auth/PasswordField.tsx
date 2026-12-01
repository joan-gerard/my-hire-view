'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';
import { EyeIcon, EyeOffIcon } from '@/components/admin/icons';
import {
  AUTH_INPUT_CLASS,
  AUTH_LABEL_CLASS,
} from '@/components/auth/auth-form-styles';

type PasswordFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'className'
> & {
  label: string;
  /** When true, show a visible uppercase label (auth layout). */
  labelVisible?: boolean;
  className?: string;
};

/**
 * Password input with a show / hide toggle (F2-059).
 */
export default function PasswordField({
  id,
  label,
  labelVisible = false,
  className = '',
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <>
      <label
        htmlFor={inputId}
        className={labelVisible ? AUTH_LABEL_CLASS : 'sr-only'}
      >
        {label}
      </label>
      <div className="mhv-auth-password-wrap">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={`${AUTH_INPUT_CLASS} ${className}`}
          {...props}
        />
        <button
          type="button"
          className="mhv-auth-eye"
          onClick={() => setVisible((v) => !v)}
          aria-label={
            visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`
          }
          aria-pressed={visible}
        >
          {visible ? (
            <EyeOffIcon className="h-5 w-5" />
          ) : (
            <EyeIcon className="h-5 w-5" />
          )}
        </button>
      </div>
    </>
  );
}
