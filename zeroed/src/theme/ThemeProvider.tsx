import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { dark, light, type Palette } from './tokens';

type Scheme = 'light' | 'dark';
export type Preference = 'system' | Scheme;
type Theme = { scheme: Scheme; c: Palette; preference: Preference; setOverride: (s: Scheme | null) => void };

const ThemeContext = createContext<Theme | null>(null);

// Follows the phone's setting unless the user picks light or dark (S25, fixes.md #7).
// Pass `preference` and `onPreference` to keep the choice somewhere durable.
export function ThemeProvider({ children, preference, onPreference }: {
  children: ReactNode; preference?: Preference; onPreference?: (p: Preference) => void;
}) {
  const system = useColorScheme();
  const [local, setLocal] = useState<Preference>('system');
  const pref = preference ?? local;
  const scheme: Scheme = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  const value = useMemo<Theme>(() => ({
    scheme, c: scheme === 'dark' ? dark : light, preference: pref,
    setOverride: (s) => (onPreference ? onPreference(s ?? 'system') : setLocal(s ?? 'system')),
  }), [scheme, pref, onPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme must be used inside ThemeProvider');
  return t;
}
