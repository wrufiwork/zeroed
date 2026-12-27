import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

// The zeroed mark: two half rings closing into a zero. Same geometry as
// brand/_tools/build.js (viewBox cropped to the mark plus 4 units).
const LEFT = 'M47 12.5A37.5 37.5 0 0 0 47 87.5L47 72.5A22.5 22.5 0 0 1 47 27.5Z';
const RIGHT = 'M53 12.5A37.5 37.5 0 0 1 53 87.5L53 72.5A22.5 22.5 0 0 0 53 27.5Z';

type Props = { size?: number; mono?: boolean; faint?: boolean };

export function Mark({ size = 32, mono, faint }: Props) {
  const { c } = useTheme();
  const a = faint ? c.border : c.text;
  const b = faint ? c.border : mono ? c.text : c.accent;
  return (
    <Svg width={size} height={(size * 83) / 89} viewBox="5.5 8.5 89 83" accessibilityLabel="zeroed">
      <Path d={LEFT} fill={a} />
      <Path d={RIGHT} fill={b} />
    </Svg>
  );
}
