import { Image } from 'expo-image';
import { View } from 'tamagui';

import { Text } from '@/components/ui';
import { useAppTheme } from '@/store/themeStore';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.svg module typings in this project */
const POSES = {
  rest: require('../../assets/phoenix/rest.svg'),
  hello: require('../../assets/phoenix/hello.svg'),
  read: require('../../assets/phoenix/read.svg'),
  pray: require('../../assets/phoenix/pray.svg'),
  talk: require('../../assets/phoenix/talk.svg'),
  rise: require('../../assets/phoenix/rise.svg'),
  party: require('../../assets/phoenix/party.svg'),
};
const HEAD = require('../../assets/phoenix/head.svg');
const FLAME = require('../../assets/phoenix/day.svg');
/* eslint-enable @typescript-eslint/no-require-imports */

export type PhoenixPose = keyof typeof POSES;

// Ignis, the phoenix whose body is the S of Saecula: for the early Church, the bird of
// the Resurrection.
export function Phoenix({ pose = 'rest', size }: { pose?: PhoenixPose; size: number }) {
  return <Image source={POSES[pose]} style={{ width: size, height: size }} contentFit="contain" />;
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
      bg={'#fdeed0' as never}
      borderWidth={Math.max(2, Math.round(size / 32))}
      borderColor={c.fill}
    >
      <Image source={HEAD} style={{ width: '100%', height: '100%' }} contentFit="cover" />
    </View>
  );
}

export function Flame({ size }: { size: number }) {
  return <Image source={FLAME} style={{ width: size, height: size }} contentFit="contain" />;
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
      <Text color={'#17181c' as never} fontSize={14} lineHeight={18} fontWeight="800">
        {day}
      </Text>
    </View>
  );
}
