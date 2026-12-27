import { useState, type ReactNode } from 'react';
import { Modal, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleAlert, CircleCheck, CloudOff, Undo2 } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius, space } from '@/theme/tokens';
import { Button } from './Button';
import { Mark } from './Mark';
import { Pressable } from './Pressable';
import { Text } from './Text';

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ alignItems: 'center', gap: space[3], paddingVertical: space[9], paddingHorizontal: space[6] }}>
      <Mark size={64} faint />
      <Text variant="lg" align="center">{title}</Text>
      <Text variant="sm" tone="muted" align="center" style={{ maxWidth: 320 }}>{body}</Text>
      {action && <View style={{ marginTop: space[2] }}><Button label={action.label} onPress={action.onPress} /></View>}
    </View>
  );
}

type ToastKind = 'success' | 'error' | 'undo' | 'offline';

export function Toast({ kind, message, onAction }: { kind: ToastKind; message: string; onAction?: () => void }) {
  const { c } = useTheme();
  const Icon = { success: CircleCheck, error: CircleAlert, undo: CircleCheck, offline: CloudOff }[kind];
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={{
      flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 52, paddingVertical: space[3], paddingLeft: space[4], paddingRight: kind === 'undo' && onAction ? space[2] : space[4],
      borderRadius: radius.lg, backgroundColor: c.inkFill, alignSelf: 'stretch',
    }}>
      <Icon size={20} color={kind === 'error' ? c.owe : c.onInk} />
      <Text variant="label" tone="onInk" style={{ flex: 1 }}>{message}</Text>
      {kind === 'undo' && onAction && (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel="Undo" ring={radius.pill}
          style={{ height: 44, paddingHorizontal: space[3], flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Undo2 size={18} color={c.onInk} />
          <Text variant="label" tone="onInk">Undo</Text>
        </Pressable>
      )}
    </View>
  );
}

// Bottom sheet on phones, centred dialog on wide screens.
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= layout.breakpoints.md;
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* The sheet rises with the keyboard so search fields inside it stay visible. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: wide ? 'center' : 'stretch' }}>
        <Pressable onPress={onClose} accessibilityLabel="Close" accessibilityRole="button"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, opacity: 0.4 }} />
        <View accessibilityViewIsModal style={{
          backgroundColor: c.surface, padding: space[6], gap: space[4], width: wide ? 480 : undefined,
          borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
          borderBottomLeftRadius: wide ? radius.xl : 0, borderBottomRightRadius: wide ? radius.xl : 0,
          paddingBottom: wide ? space[6] : space[6] + insets.bottom,
        }}>
          {!wide && <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginTop: -space[3] }} />}
          <Text variant="lg" accessibilityRole="header">{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * "Are you sure?" before something that cannot be taken back in one tap
 * (log out, remove, leave). Cancel is always the easy, safe choice.
 */
export function Confirm({ visible, title, body, action, danger, onConfirm, onClose }: {
  visible: boolean; title: string; body: string; action: string; danger?: boolean;
  onConfirm: () => void | Promise<void>; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Text tone="muted">{body}</Text>
      <Button label={action} variant={danger ? 'danger' : 'primary'} full loading={busy}
        onPress={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); onClose(); } }} />
      <Button label="Cancel" variant="ghost" full onPress={onClose} />
    </Sheet>
  );
}
