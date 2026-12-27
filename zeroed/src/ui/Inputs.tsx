import { useState } from 'react';
import { Platform, ScrollView, Switch, TextInput, View, type TextInputProps } from 'react-native';
import { Eye, EyeOff, X } from 'lucide-react-native';
import { currency } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space, type } from '@/theme/tokens';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Avatar, colorFor } from './Avatar';

const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

type FieldProps = TextInputProps & { label: string; helper?: string; error?: string; disabled?: boolean };

export function TextField({ label, helper, error, disabled, style, secureTextEntry, ...rest }: FieldProps) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  // Password fields get a show / hide button, so people can check what they typed.
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: space[1], opacity: disabled ? 0.5 : 1 }}>
      <Text variant="label" tone="muted">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <TextInput
        {...rest}
        secureTextEntry={secureTextEntry && !shown}
        editable={!disabled}
        accessibilityLabel={label}
        placeholderTextColor={c.textFaint}
        onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
        style={[{
          height: 48, fontFamily: fonts['500'], fontSize: type.base.size, color: c.text,
          borderBottomWidth: 2, borderColor: error ? c.danger : focused ? c.focus : c.borderInput, flex: 1,
          paddingRight: secureTextEntry ? 44 : 0,
        }, noWebOutline, style]}
      />
      {secureTextEntry ? (
        <Pressable onPress={() => setShown((v) => !v)} accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'}
          style={{ position: 'absolute', right: 0, height: 44, width: 44, alignItems: 'center', justifyContent: 'center' }}>
          {shown ? <EyeOff size={20} color={c.textMuted} /> : <Eye size={20} color={c.textMuted} />}
        </Pressable>
      ) : null}
      </View>
      {error ? <Text variant="xs" tone="danger" accessibilityLiveRegion="polite">{error}</Text>
        : helper ? <Text variant="xs" tone="muted">{helper}</Text> : null}
    </View>
  );
}

type AmountProps = {
  value: string;
  onChangeText: (s: string) => void;
  code: string;
  onCurrencyPress?: () => void;
  error?: string;
  autoFocus?: boolean;
};

// The hero amount on S17. Numbers only, decimals from the currency.
export function AmountInput({ value, onChangeText, code, onCurrencyPress, error, autoFocus }: AmountProps) {
  const { c } = useTheme();
  const cur = currency(code);
  const clean = (s: string) => {
    let t = s.replace(/[^\d.]/g, '');
    if (cur.decimals === 0) return t.replace(/\./g, '');
    const [w, ...f] = t.split('.');
    return f.length ? `${w}.${f.join('').slice(0, cur.decimals)}` : w;
  };
  return (
    <View style={{ gap: space[2], alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Pressable onPress={onCurrencyPress} accessibilityRole="button" accessibilityLabel={`Currency ${cur.code}, change`}
          ring={radius.pill}
          style={({ pressed }) => ({ paddingHorizontal: space[3], height: 44, justifyContent: 'center', borderRadius: radius.pill,
            backgroundColor: pressed ? c.border : c.surface2 })}>
          <Text variant="label">{cur.code}</Text>
        </Pressable>
        <TextInput
          value={value}
          onChangeText={(s) => onChangeText(clean(s))}
          keyboardType={cur.decimals ? 'decimal-pad' : 'number-pad'}
          placeholder={cur.decimals ? `0.${'0'.repeat(cur.decimals)}` : '0'}
          placeholderTextColor={c.textFaint}
          autoFocus={autoFocus}
          accessibilityLabel={`Amount in ${cur.code}`}
          style={[{
            fontFamily: fonts['800'], fontSize: type.money.size, letterSpacing: type.money.tracking,
            color: error ? c.danger : c.text, flex: 1, minWidth: 0, width: '100%', fontVariant: ['tabular-nums'],
          }, noWebOutline]}
        />
      </View>
      {error ? <Text variant="xs" tone="danger" accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
}

type Token = { text: string; onPress: () => void; label: string; invalid?: boolean };

// "Paid by [you] and split [equally]." Plain words with tappable chips.
export function SentencePicker({ parts }: { parts: (string | Token)[] }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: space[2] }}>
      {parts.map((p, i) => typeof p === 'string'
        ? <Text key={i} variant="base" tone="muted">{p}</Text>
        : (
          <Pressable key={i} onPress={p.onPress} accessibilityRole="button" accessibilityLabel={p.label} ring={radius.pill}
            style={({ pressed }) => ({
              paddingHorizontal: space[3], height: 36, justifyContent: 'center', borderRadius: radius.pill,
              backgroundColor: p.invalid ? c.oweSoft : pressed ? c.border : c.accentSoft,
            })}>
            <Text variant="label" tone={p.invalid ? 'owe' : 'accent'}>{p.text}</Text>
          </Pressable>
        ))}
    </View>
  );
}

export function Chip({ name, invited, onRemove }: { name: string; invited?: boolean; onRemove?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], paddingLeft: 4, paddingRight: onRemove ? 2 : space[3],
      height: 40, borderRadius: radius.pill, backgroundColor: invited ? c.surface2 : `${colorFor(name)}1F` }}>
      <Avatar name={name} size={32} invited={invited} />
      <Text variant="label">{name}</Text>
      {onRemove && (
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${name}`} ring={radius.pill}
          style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.border : 'transparent' })}>
          <X size={16} color={c.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { c } = useTheme();
  return (
    // One row; slides sideways when the options do not fit (never wraps onto a second line).
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, alignSelf: 'flex-start', maxWidth: '100%' }}>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, gap: 4, borderRadius: radius.pill, backgroundColor: c.surface2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            ring={radius.pill}
            style={{ paddingHorizontal: space[4], height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: on ? c.inkFill : 'transparent' }}>
            <Text variant="label" tone={on ? 'onInk' : 'muted'}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
    </ScrollView>
  );
}

export function Toggle({ value, onValueChange, label, disabled }: { value: boolean; onValueChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={label}
      trackColor={{ false: c.borderInput, true: c.accent }}
      thumbColor="#FFFFFF"
      {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : null)}
    />
  );
}
