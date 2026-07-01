import React, { useCallback, useRef } from 'react';
import { startWindowDrag } from '../hooks/useActivity';

export default function DragHandle() {
  const dragging = useRef(false);

  const handleMouseDown = useCallback(async (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragging.current = true;
    await startWindowDrag();
    dragging.current = false;
  }, []);

  return (
    <div className="drag-handle" onMouseDown={handleMouseDown} title="拖拽窗口">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <circle cx="6" cy="3" r="1.2" fill="currentColor" />
        <circle cx="6" cy="9" r="1.2" fill="currentColor" />
        <circle cx="2" cy="3" r="1.2" fill="currentColor" />
        <circle cx="2" cy="9" r="1.2" fill="currentColor" />
        <circle cx="10" cy="3" r="1.2" fill="currentColor" />
        <circle cx="10" cy="9" r="1.2" fill="currentColor" />
      </svg>
    </div>
  );
}
