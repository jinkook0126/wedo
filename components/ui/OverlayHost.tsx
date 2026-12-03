import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

export type HostFrame = { x: number; y: number; width: number; height: number };

type Measurable = ViewInstance & {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
};

type OverlayContextValue = {
  measureHost: (callback: (frame: HostFrame) => void) => void;
  setOverlay: (node: ReactNode) => void;
};

const OverlayContext = createContext<OverlayContextValue | null>(null);

export function OverlayHost({ children }: { children: ReactNode }) {
  const hostRef = useRef<ViewInstance>(null);
  const [overlay, setOverlay] = useState<ReactNode>(null);

  const measureHost = useCallback((callback: (frame: HostFrame) => void) => {
    (hostRef.current as Measurable | null)?.measureInWindow((x, y, width, height) => {
      callback({ x, y, width, height });
    });
  }, []);

  const value = useMemo(() => ({ measureHost, setOverlay }), [measureHost]);

  return (
    <OverlayContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        <View
          ref={hostRef}
          collapsable={false}
          pointerEvents={overlay ? 'box-none' : 'none'}
          style={StyleSheet.absoluteFill}>
          {overlay}
        </View>
      </View>
    </OverlayContext.Provider>
  );
}

export function useOverlayHost() {
  const value = useContext(OverlayContext);
  if (!value) {
    throw new Error('useOverlayHost must be used within OverlayHost');
  }
  return value;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
