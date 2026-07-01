import React from 'react';

interface PersonaProps {
  fsmState: string;
}

export default function Persona({ fsmState }: PersonaProps) {
  const stateClass = fsmState === 'idleNoTask' ? 'idle-no-task'
    : fsmState === 'focusedActive' ? 'focused-active'
    : fsmState === 'focusedQuiet' ? 'focused-quiet'
    : fsmState === 'stallSuspected' ? 'stall-suspected'
    : fsmState === 'review' ? 'review'
    : 'idle-no-task';

  return (
    <div className={`persona ${stateClass}`}>
      <div className="persona-body" />
    </div>
  );
}
