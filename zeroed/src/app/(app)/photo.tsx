import { useRef, useState } from 'react';
import { Image, View, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { ImagePlus, Minus, Plus, Trash2 } from 'lucide-react-native';
import { removeAvatar, uploadAvatar } from '@/data/api';
import { useMe } from '@/data/hooks';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Avatar, Button, Confirm, IconButton, Text } from '@/ui';

// Profile photo: pick one, then drag to place it and zoom in or out (buttons, or pinch on a phone)
// inside the circle friends will see. Saved as a 512 x 512 JPEG.
const VIEW = 280;
const MIN = 1;
const MAX = 4;
type Picked = { uri: string; width: number; height: number };
type Place = { zoom: number; x: number; y: number };

const clampPlace = (p: Place, img: Picked): Place => {
  const base = VIEW / Math.min(img.width, img.height);
  const w = img.width * base * p.zoom, h = img.height * base * p.zoom;
  return { zoom: p.zoom, x: Math.min(0, Math.max(VIEW - w, p.x)), y: Math.min(0, Math.max(VIEW - h, p.y)) };
};
/** Zoom about the middle of the circle, so what is in the middle stays there. */
const zoomTo = (p: Place, zoom: number, img: Picked): Place => {
  const z = Math.min(MAX, Math.max(MIN, zoom));
  const k = z / p.zoom;
  return clampPlace({ zoom: z, x: VIEW / 2 - (VIEW / 2 - p.x) * k, y: VIEW / 2 - (VIEW / 2 - p.y) * k }, img);
};

export default function Photo() {
  const { c } = useTheme();
  const me = useMe();
  const [img, setImg] = useState<Picked | null>(null);
  const [asking, setAsking] = useState(false);
  const [place, setPlace] = useState<Place>({ zoom: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Where the finger (or two fingers) started; read only inside touch handlers.
  const start = useRef<{ place: Place; dist: number | null; x: number; y: number }>({ place, dist: null, x: 0, y: 0 });
  const twoFingers = (e: GestureResponderEvent) => {
    const t = e.nativeEvent.touches;
    return t.length >= 2 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : null;
  };
  const onGrant = (e: GestureResponderEvent) => { start.current = { place, dist: twoFingers(e), x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; };
  const onMove = (e: GestureResponderEvent) => {
    if (!img) return;
    const d = twoFingers(e);
    if (d && start.current.dist) setPlace(zoomTo(start.current.place, start.current.place.zoom * (d / start.current.dist), img));
    else if (d) start.current = { place, dist: d, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    else {
      const s0 = start.current;
      setPlace(clampPlace({ ...s0.place, x: s0.place.x + e.nativeEvent.pageX - s0.x, y: s0.place.y + e.nativeEvent.pageY - s0.y }, img));
    }
  };

  if (!me) return null;

  const pick = async () => {
    setError('');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const picked = { uri: a.uri, width: a.width, height: a.height };
    const base = VIEW / Math.min(a.width, a.height);
    setImg(picked);
    setPlace(clampPlace({ zoom: 1, x: (VIEW - a.width * base) / 2, y: (VIEW - a.height * base) / 2 }, picked));
  };

  const save = async () => {
    if (!img) return;
    setBusy(true); setError('');
    try {
      const scale = (VIEW / Math.min(img.width, img.height)) * place.zoom;
      const size = Math.min(img.width, img.height, Math.round(VIEW / scale));
      const originX = Math.max(0, Math.min(img.width - size, Math.round(-place.x / scale)));
      const originY = Math.max(0, Math.min(img.height - size, Math.round(-place.y / scale)));
      const ctx = ImageManipulator.manipulate(img.uri);
      ctx.crop({ originX, originY, width: size, height: size });
      ctx.resize({ width: 512, height: 512 });
      const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      if (!out.base64) throw new Error('Could not read that photo. Try another.');
      await uploadAvatar(out.base64);
      if (router.canGoBack()) router.back(); else router.replace('/account');
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  const base = img ? VIEW / Math.min(img.width, img.height) : 1;
  return (
    <Screen back title="Profile photo" footer={img ? (
      <View style={{ gap: space[2] }}>
        {error ? <Text variant="sm" tone="danger" accessibilityLiveRegion="polite">{error}</Text> : null}
        <Button label="Save photo" variant="primary" size="lg" full loading={busy} onPress={save} />
      </View>
    ) : undefined}>
      {!img ? (
        <View style={{ alignItems: 'center', gap: space[5], paddingTop: space[6] }}>
          <Avatar name={me.name} size={88} uri={me.avatarUrl} />
          <Text tone="muted" align="center">Friends see your photo next to your name in groups and on their friends list.</Text>
          <Button label={me.avatarUrl ? 'Choose a different photo' : 'Choose a photo'} variant="primary" size="lg" full icon={<ImagePlus size={20} color={c.onAccent} />} onPress={pick} />
          {me.avatarUrl ? (
            <Button label="Remove photo" variant="danger" full icon={<Trash2 size={18} color={c.danger} />}
              onPress={() => setAsking(true)} />
          ) : null}
          {error ? <Text variant="sm" tone="danger">{error}</Text> : null}
          <Confirm visible={asking} title="Remove your photo?" action="Remove photo" danger onClose={() => setAsking(false)}
            body="Friends will see your initials instead. You can add a photo again any time."
            onConfirm={async () => { try { await removeAvatar(); } catch (e) { setError((e as Error).message); } }} />
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: space[4], paddingTop: space[3] }}>
          <Text variant="sm" tone="muted" align="center">Drag to move it. Zoom in or out with the buttons, or pinch.</Text>
          <View onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={onGrant} onResponderMove={onMove}
            accessible accessibilityLabel="Photo, drag to move it"
            style={{ width: VIEW, height: VIEW, borderRadius: VIEW / 2, overflow: 'hidden', backgroundColor: c.surface2 }}>
            <Image source={{ uri: img.uri }} style={{ position: 'absolute', left: place.x, top: place.y,
              width: img.width * base * place.zoom, height: img.height * base * place.zoom }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
            <IconButton icon={Minus} label="Zoom out" variant="filled" onPress={() => setPlace((p) => zoomTo(p, p.zoom - 0.25, img))} />
            <View style={{ width: 120, height: 8, borderRadius: radius.pill, backgroundColor: c.surface2 }}>
              <View style={{ width: `${((place.zoom - MIN) / (MAX - MIN)) * 100}%`, height: 8, borderRadius: radius.pill, backgroundColor: c.accent }} />
            </View>
            <IconButton icon={Plus} label="Zoom in" variant="filled" onPress={() => setPlace((p) => zoomTo(p, p.zoom + 0.25, img))} />
          </View>
          <Text variant="xs" tone="muted" accessibilityLiveRegion="polite">{`Zoom ${Math.round(place.zoom * 100)}%`}</Text>
          <Button label="Choose a different photo" variant="ghost" onPress={pick} />
        </View>
      )}
    </Screen>
  );
}
