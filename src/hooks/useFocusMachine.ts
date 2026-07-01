import { useReducer, useMemo } from 'react';
import { focusReducer, INITIAL_CONTEXT, type FocusEvent, type FocusSnapshot } from '../machines/focusMachine';

const INITIAL_SNAPSHOT: FocusSnapshot = {
  state: 'idleNoTask',
  context: INITIAL_CONTEXT,
};

export function useFocusMachine() {
  const [snapshot, dispatch] = useReducer(focusReducer, INITIAL_SNAPSHOT);

  const send = useMemo(() => (event: FocusEvent) => dispatch(event), []);

  return { state: snapshot.state, context: snapshot.context, send };
}
