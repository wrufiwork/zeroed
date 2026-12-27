import { useEffect, useState } from 'react';
import { Image, Modal, ScrollView, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Receipt as ReceiptIcon, X } from 'lucide-react-native';
import { receiptUrl } from '@/data/api';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import { Pressable } from '@/ui/Pressable';

/** A new receipt picked on this device: what to show now, and what to upload on save. */
export type PickedReceipt = { uri: string; base64: string };

/**
 * Pick a receipt photo with the phone's own picker (no permission needed) and
 * shrink it: longest side 1400 px, JPEG, small enough to upload on a slow line.
 */
export async function pickReceipt(): Promise<PickedReceipt | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 1400) ctx.resize(a.width >= a.height ? { width: 1400 } : { height: 1400 });
  const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  if (!out.base64) throw new Error('Could not read that photo. Try another.');
  return { uri: out.uri, base64: out.base64 };
}

/** Turns a stored receipt path into something an Image can show (a short-lived private link online). */
export function useReceiptUri(path: string | undefined) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setUri(null);
    if (path) receiptUrl(path).then((u) => { if (alive) setUri(u); }).catch(() => {});
    return () => { alive = false; };
  }, [path]);
  return uri;
}

/** A receipt thumbnail; tap to see it full screen. */
export function ReceiptThumb({ uri, label = 'Receipt' }: { uri: string | null; label?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <>
      <Pressable onPress={() => uri && setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}, show large`} ring={radius.md}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <View style={{ width: 64, height: 64, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          {uri ? <Image source={{ uri }} style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors /> : <ReceiptIcon size={24} color={c.textFaint} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="label">{label}</Text>
          <Text variant="sm" tone="muted">{uri ? 'Tap to see it large' : 'Loading...'}</Text>
        </View>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: space[2] }}>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close receipt" ring={22}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <X size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          {/* Pinch to zoom on phones; scroll for long receipts. */}
          <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center' }}>
            {uri ? <Image source={{ uri }} accessibilityLabel={`${label}, full size`} resizeMode="contain"
              style={{ width: width - 16, height: height - insets.top - insets.bottom - 80 }} /> : null}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

/** The receipt row on the add or edit form. */
export function ReceiptField({ uri, onPick, onRemove, busy }: { uri: string | null; onPick: () => void; onRemove: () => void; busy?: boolean }) {
  const { c } = useTheme();
  if (!uri) {
    return <Button label="Add a receipt photo" variant="secondary" size="sm" loading={busy} icon={<ReceiptIcon size={16} color={c.text} />} onPress={onPick} />;
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <View style={{ flex: 1 }}><ReceiptThumb uri={uri} /></View>
      <Button label="Change" variant="ghost" size="sm" onPress={onPick} />
      <Button label="Remove" variant="ghost" size="sm" onPress={onRemove} />
    </View>
  );
}
