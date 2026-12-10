import { useRef, useState } from "react";
import { Unlink } from "lucide-react";

const START = 10;
const LIMIT = 0.35;

export default function SwipeRow({
  children,
  label,
  actionLabel,
  onSwipe,
  disabled,
}) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const box = useRef(null);
  const drag = useRef(null);
  const swiped = useRef(false);

  if (disabled) return children;

  function remove(dir = -1) {
    const w = box.current?.offsetWidth || 320;
    setLeaving(true);
    setDx(dir * w);
    setTimeout(onSwipe, 180);
  }

  function onPointerDown(e) {
    if (e.button !== 0 || leaving) return;
    drag.current = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
    swiped.current = false;
  }

  function onPointerMove(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(my) > START && Math.abs(my) > Math.abs(mx))
        return (drag.current = null);
      if (Math.abs(mx) < START) return;
      d.on = true;
      swiped.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setDx(mx);
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const w = box.current?.offsetWidth || 320;
    if (Math.abs(dx) > w * LIMIT) remove(Math.sign(dx));
    else setDx(0);
  }

  return (
    <div
      ref={box}
      className={`swipe-row${dx ? " moving" : ""}${leaving ? " leaving" : ""}`}
    >
      <div
        className={`swipe-under ${dx > 0 ? "left" : "right"}`}
        aria-hidden="true"
      >
        <Unlink size={18} /> {actionLabel}
      </div>
      <div
        className="swipe-top"
        style={{
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: drag.current?.on ? "none" : undefined,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.preventDefault();
            e.stopPropagation();
            swiped.current = false;
          }
        }}
      >
        {children}
      </div>
      <button
        type="button"
        className="sr-only swipe-key"
        onClick={() => remove()}
      >
        {actionLabel}: {label}
      </button>
    </div>
  );
}
