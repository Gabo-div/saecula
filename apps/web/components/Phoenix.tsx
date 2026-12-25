import head from '@art/phoenix/pictures/head-small@4x.webp'
import hello from '@art/phoenix/pictures/hello@4x.webp'
import party from '@art/phoenix/pictures/party@4x.webp'
import pray from '@art/phoenix/pictures/pray@4x.webp'
import read from '@art/phoenix/pictures/read@4x.webp'
import rest from '@art/phoenix/pictures/rest@4x.webp'
import rise from '@art/phoenix/pictures/rise@4x.webp'
import talk from '@art/phoenix/pictures/talk@4x.webp'

const POSES = { head, hello, party, pray, read, rest, rise, talk }

export type Pose = keyof typeof POSES

// Ignis, the mascot. It goes with a text that says the same, so it has no name for
// screen readers.
export function Phoenix({ pose, size }: { pose: Pose; size: number }) {
  return <img src={POSES[pose].src} alt="" width={size} height={size} />
}

export function PhoenixAvatar({ size }: { size: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      <Phoenix pose="head" size={size * 0.96} />
    </span>
  )
}
