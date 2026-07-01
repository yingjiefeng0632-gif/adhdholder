import React, { useCallback } from 'react';
import { startResize } from '../hooks/useActivity';

type ResizeDirection = 'South' | 'SouthEast';

interface ResizeHandleProps {
  direction: ResizeDirection;
}

export default function ResizeHandle({ direction }: ResizeHandleProps) {
  const handleMouseDown = useCallback(async (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    await startResize(direction);
  }, [direction]);

  return (
    <div
      className={`resize-handle resize-${direction.toLowerCase()}`}
      onMouseDown={handleMouseDown}
    >
      {direction === 'SouthEast' && (
        <svg className="corner-grip" width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M10 2v8H2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M10 6v4H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M10 10H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
