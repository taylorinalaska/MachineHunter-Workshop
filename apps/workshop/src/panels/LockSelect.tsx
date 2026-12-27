/** Picks how a door opens: on touch, with a key, or only by events. */
import { KEY_COUNT, LOCK_EVENTS, isLockedDoor } from '@mh/core';

export function LockSelect({ value, onChange }: { value: number; onChange: (lock: number) => void }) {
  return (
    <select value={isLockedDoor(value) ? LOCK_EVENTS : value} onChange={(e) => onChange(Number(e.target.value))}>
      <option value={0}>When touched</option>
      {Array.from({ length: KEY_COUNT }, (_, i) => (
        <option key={i + 1} value={i + 1}>
          With key {i + 1}
        </option>
      ))}
      <option value={LOCK_EVENTS}>By an event</option>
    </select>
  );
}
