import { Image, useComputedColorScheme } from '@mantine/core';

/** Brand logo. Source art lives in /branding; web copies are in /public. Picks the light-text variant in dark mode. */
export function Logo({ variant = 'horizontal', height = 32 }: { variant?: 'horizontal' | 'stacked' | 'mark'; height?: number }) {
  const dark = useComputedColorScheme('light') === 'dark';
  const src = variant === 'mark' ? '/logo-mark.png' : variant === 'stacked' ? "/logo-stacked.png" : dark ? '/logo-horizontal-dark.png' : '/logo-horizontal.png';
  return <Image src={src} alt="Livoriyo" h={height} w="auto" fit="contain" style={{ display: 'block' }} />;
}
