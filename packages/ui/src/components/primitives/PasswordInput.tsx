/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Input, type InputProps } from '@template/ui/components/primitives/Input';
import { cn } from '@template/ui/lib/utils';
import { type EDITOR_FIELD, isEditorField } from '@template/ui/store/editors/editorField';
import * as React from 'react';

export type PasswordInputProps = Omit<InputProps, 'type'> & {
  /** Secret/password inputs must live in local React state, never Zustand `editors`. */
  readonly [EDITOR_FIELD]?: never;
};

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    if (isEditorField(props) || isEditorField(props.onChange)) {
      throw new Error(
        'PasswordInput cannot bind to Zustand editor state; keep secrets in local React state.',
      );
    }

    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={cn('pr-10', className)}
          autoComplete="current-password"
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring"
          disabled={props.disabled || Boolean(props.disabledText)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? (
            <Icon icon="lucide:eye-off" className="h-4 w-4" />
          ) : (
            <Icon icon="lucide:eye" className="h-4 w-4" />
          )}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';

export { PasswordInput };
