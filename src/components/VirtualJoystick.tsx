import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { joystick } from '../utils/joystick';

const RADIUS = 42;

export function VirtualJoystick() {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);

  const update = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    const knob = knobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    joystick.x = dx / RADIUS;
    joystick.y = dy / RADIUS;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointer.current = e.pointerId;
    joystick.active = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    update(e.clientX, e.clientY);
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointer.current === e.pointerId) update(e.clientX, e.clientY);
  };

  const release = () => {
    activePointer.current = null;
    joystick.active = false;
    joystick.x = 0;
    joystick.y = 0;
    if (knobRef.current) knobRef.current.style.transform = 'translate(0, 0)';
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={release}
      onPointerCancel={release}
      className="touch-only pointer-events-auto absolute bottom-24 left-4 z-20 h-28 w-28 touch-none select-none items-center justify-center rounded-full border border-orbit-cyan/40 bg-black/40 backdrop-blur-sm"
      role="slider"
      aria-label="Camera joystick"
      aria-valuemin={-1}
      aria-valuemax={1}
    >
      <div
        ref={knobRef}
        className="h-12 w-12 rounded-full border border-orbit-cyan/70 bg-orbit-cyan/40 shadow-glowCyan"
        aria-hidden
      />
    </div>
  );
}
