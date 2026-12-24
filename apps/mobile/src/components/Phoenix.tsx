import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { View } from '@/components/box';
import { Text } from '@/components/ui';
import { useAppTheme } from '@/store/themeStore';

// Drawn from assets/phoenix/*.svg by scripts/phoenix.py.
/* eslint-disable @typescript-eslint/no-require-imports -- no *.webp module typings in this project */
const POSES = {
  rest: require('../../assets/phoenix/pictures/rest.webp'),
  hello: require('../../assets/phoenix/pictures/hello.webp'),
  read: require('../../assets/phoenix/pictures/read.webp'),
  pray: require('../../assets/phoenix/pictures/pray.webp'),
  talk: require('../../assets/phoenix/pictures/talk.webp'),
  rise: require('../../assets/phoenix/pictures/rise.webp'),
  party: require('../../assets/phoenix/pictures/party.webp'),
};
const SMALL: Partial<typeof POSES> = {
  rest: require('../../assets/phoenix/pictures/rest-small.webp'),
  hello: require('../../assets/phoenix/pictures/hello-small.webp'),
};
const HEAD = require('../../assets/phoenix/pictures/head.webp');
const SMALL_HEAD = require('../../assets/phoenix/pictures/head-small.webp');
const FLAME = require('../../assets/phoenix/pictures/day.webp');
/* eslint-enable @typescript-eslint/no-require-imports */

export function Picture({ source, style }: { source: number; style: StyleProp<ImageStyle> }) {
  return <Image source={source} style={style} fadeDuration={0} />;
}

export type PhoenixPose = keyof typeof POSES;

// Ignis, the phoenix whose body is the S of Saecula: for the early Church, the bird of
// the Resurrection.
export function Phoenix({ pose = 'rest', size }: { pose?: PhoenixPose; size: number }) {
  const source = (size <= 128 && SMALL[pose]) || POSES[pose];
  return <Picture source={source} style={{ width: size, height: size }} />;
}

// Where the whole bird would be, for his head to look out of a 44 point portrait:
// the drawing of the head is this part of the others, inside a border of 2.
const HEAD_UNIT = 40 / 304;
export const BIRD_IN_PORTRAIT = { x: 2 - 216 * HEAD_UNIT, y: 2 + 10 * HEAD_UNIT, size: 580 * HEAD_UNIT };

export function PhoenixAvatar({ size = 44 }: { size?: number }) {
  const c = useAppTheme();
  return (
    <View
      width={size}
      height={size}
      rounded={size / 2}
      overflow="hidden"
      bg="#fdeed0"
      borderWidth={Math.max(2, Math.round(size / 32))}
      borderColor={c.fill}
    >
      <Picture source={size <= 44 ? SMALL_HEAD : HEAD} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

export function Flame({ size }: { size: number }) {
  return <Picture source={FLAME} style={{ width: size, height: size }} />;
}

// A completed day is a flame; the other days are plain discs.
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
  return (
    <View width={size} height={size} items="center" justify="flex-end" pb={size * 0.15}>
      <View position="absolute">
        <Flame size={size} />
      </View>
      <Text color="#17181c" fontSize={14} lineHeight={18} fontWeight="800">
        {day}
      </Text>
    </View>
  );
}
