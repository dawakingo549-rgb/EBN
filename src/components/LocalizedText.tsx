import { forwardRef, type ReactNode } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps } from 'react-native';
import { useAppSettings } from '@/lib/app-settings';

function localizeChildren(children: ReactNode, t: (value: string) => string): ReactNode {
  if (typeof children === 'string') return t(children);
  if (Array.isArray(children)) return children.map((child) => localizeChildren(child, t));
  return children;
}

export function LocalizedText({ children, ...props }: TextProps) {
  const { t } = useAppSettings();
  return <NativeText {...props}>{localizeChildren(children, t)}</NativeText>;
}

export const LocalizedTextInput = forwardRef<NativeTextInput, TextInputProps>(function LocalizedTextInput(props, ref) {
  const { t } = useAppSettings();
  return <NativeTextInput {...props} ref={ref} placeholder={props.placeholder ? t(props.placeholder) : undefined} />;
});
