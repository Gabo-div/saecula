import { Image } from 'expo-image';
import { View } from 'tamagui';

import { Text } from '@/components/ui';
import { useAppTheme } from '@/store/themeStore';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.svg module typings in this project */
const POSES = {
  rest: require('../../assets/tino/rest.svg'),
  hello: require('../../assets/tino/hello.svg'),
  read: require('../../assets/tino/read.svg'),
  pray: require('../../assets/tino/pray.svg'),
  talk: require('../../assets/tino/talk.svg'),
  party: require('../../assets/tino/party.svg'),
};
const HEAD = require('../../assets/tino/head.svg');
/* eslint-enable @typescript-eslint/no-require-imports */

export type TinoPose = keyof typeof POSES;

// Tino, the peacock whose body is the S of Saecula.
export function Tino({ pose = 'rest', size }: { pose?: TinoPose; size: number }) {
  return <Image source={POSES[pose]} style={{ width: size, height: size }} contentFit="contain" />;
}

export function TinoAvatar({ size = 44 }: { size?: number }) {
  const c = useAppTheme();
  return (
    <View
      width={size}
      height={size}
      rounded={size / 2}
      overflow="hidden"
      bg={'#eceef2' as never}
      borderWidth={Math.max(2, Math.round(size / 32))}
      borderColor={c.fill}
    >
      <Image source={HEAD} style={{ width: '100%', height: '100%' }} contentFit="cover" />
    </View>
  );
}

// A completed day is one eye of Tino's tail; the other days are plain discs.
export function StreakDay({
  day,
  done,
  today,
  size,
}: {
  day: number;
  done: boolean;
  today: boolean;
  size: number;
}) {
  const c = useAppTheme();
  if (!done) {
    return (
      <View
        width={size}
        height={size}
        rounded={size / 2}
        items="center"
        justify="center"
        bg={c.raised}
        borderWidth={today ? 2 : 0}
        borderColor={c.accent}
      >
        <Text color={today ? c.text : c.muted} fontSize={15} fontWeight={today ? '700' : '600'}>
          {day}
        </Text>
      </View>
    );
  }
  const ring = (d: number, color: string, child: React.ReactNode) => (
    <View width={d} height={d} rounded={d / 2} items="center" justify="center" bg={color as never}>
      {child}
    </View>
  );
  return ring(
    size,
    '#1f9a8a',
    ring(
      size * 0.81,
      '#f0ae35',
      ring(
        size * 0.62,
        '#1f4690',
        <Text color={'#ffffff' as never} fontSize={13} fontWeight="800">
          {day}
        </Text>,
      ),
    ),
  );
}
