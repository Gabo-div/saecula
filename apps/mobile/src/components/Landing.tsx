import { useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import type { Spot } from '@/lib/flight';
import { useOpeningStore } from '@/store/openingStore';

// A picture of Ignis where the opening may end. It stays hidden until he gets there.
export function Landing({ size, bird, children }: { size: number; bird: Spot; children: ReactNode }) {
  const node = useRef<View>(null);
  const done = useOpeningStore((s) => s.done);
  return (
    <View
      ref={node}
      collapsable={false}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', opacity: done ? 1 : 0 }}
      onLayout={() => {
        if (!done && size && node.current) {
          useOpeningStore.setState({ landing: { node: node.current, size, bird, picture: children } });
        }
      }}
    >
      {children}
    </View>
  );
}
