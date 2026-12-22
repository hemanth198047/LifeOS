/** Phones draw the app edge to edge, so the keyboard covers the bottom of the screen. This works out how much to lift the content. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const Ctx = createContext(0);
/** Bottom space (dp) the keyboard is covering; 0 when it is hidden. */
export const useKeyboardPad = () => useContext(Ctx);

export function KeyboardProvider({ children }: { children: React.ReactNode }) {
  const inset = useSafeAreaInsets(); const [kb, setKb] = useState(0); const [height, setHeight] = useState(0); const full = useRef(0); const open = useRef(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => { open.current = true; setKb(e.endCoordinates.height); });
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => { open.current = false; setKb(0); });
    return () => { a.remove(); b.remove(); };
  }, []);
  // Android reports the keyboard height without the navigation bar. If the window already shrank by itself, do not lift twice.
  const resized = full.current && height ? Math.max(0, full.current - height) : 0;
  const pad = kb ? Math.max(0, kb + (Platform.OS === 'android' ? inset.bottom : 0) - resized) : 0;
  return (
    <View style={{ flex: 1 }} onLayout={(e) => { const h = e.nativeEvent.layout.height; if (!open.current) full.current = h; setHeight(h); }}>
      <Ctx.Provider value={pad}>{children}</Ctx.Provider>
    </View>
  );
}
