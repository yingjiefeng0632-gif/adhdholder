// Type-only state machine — zero dependencies, useReducer drives it

export interface ActivitySignal {
  idle_seconds: number;
  burst_rate: number;
  last_input_at: number;
}

export type FsmState =
  | 'idleNoTask'
  | 'focusedActive'
  | 'focusedQuiet'
  | 'stallSuspected'
  | 'stallLong'
  | 'intervening'
  | 'backoff'
  | 'review';

export interface FocusContext {
  taskId: string | null;
  submoduleId: string | null;
  taskTitle: string | null;
  submoduleTitle: string | null;
  idleSeconds: number;
  burstRate: number;
  backoffUntil: number;
  lastDriftCheck: number;
  interventionLevel: number;
  thresholdActive: number;     // 进入安静模式的 idle 秒数（默认 45）
  thresholdQuiet: number;      // 进入停滞提醒的 idle 秒数（默认 180）
  thresholdStallLong: number;  // 进入深度停滞的 idle 秒数（默认 600）
}

export type FocusEvent =
  | { type: 'INPUT_UPDATE'; idleSeconds: number; burstRate: number }
  | { type: 'ANCHOR'; taskId: string; submoduleId: string; taskTitle: string; submoduleTitle: string }
  | { type: 'UNANCHOR' }
  | { type: 'REPLY'; intent: string }
  | { type: 'SUBMODULE_DONE' }
  | { type: 'TICK' }
  | { type: 'UPDATE_THRESHOLDS'; thresholdActive: number; thresholdQuiet: number; thresholdStallLong: number }
  | { type: 'FORCE_L1' }
  | { type: 'FORCE_L3' };

export interface FocusSnapshot {
  state: FsmState;
  context: FocusContext;
}

export const INITIAL_CONTEXT: FocusContext = {
  taskId: null,
  submoduleId: null,
  taskTitle: null,
  submoduleTitle: null,
  idleSeconds: Infinity,
  burstRate: 0,
  backoffUntil: 0,
  lastDriftCheck: 0,
  interventionLevel: 0,
  thresholdActive: 45,
  thresholdQuiet: 180,
  thresholdStallLong: 600,
};

// Guards (pure functions — values come from context)
function isIdleUnder45(c: FocusContext) { return c.idleSeconds < c.thresholdActive; }
function isIdleUnder180(c: FocusContext) { return c.idleSeconds < c.thresholdQuiet; }
function isStalled(c: FocusContext) { return c.idleSeconds >= c.thresholdQuiet; }
function isStallLong(c: FocusContext) { return c.idleSeconds >= c.thresholdStallLong; }
function isBackoffActive(c: FocusContext) { return Date.now() < c.backoffUntil; }

// Transition table
function transition(state: FsmState, event: FocusEvent, ctx: FocusContext): { state: FsmState; context: FocusContext } {
  // Threshold update: 可从任意状态触发
  if (event.type === 'UPDATE_THRESHOLDS') {
    return {
      state,
      context: {
        ...ctx,
        thresholdActive: event.thresholdActive,
        thresholdQuiet: event.thresholdQuiet,
        thresholdStallLong: event.thresholdStallLong,
      },
    };
  }

  // 脱水测试：强制跳转到指定干预状态
  if (event.type === 'FORCE_L1') {
    return { state: 'stallSuspected', context: { ...ctx, interventionLevel: 1 } };
  }
  if (event.type === 'FORCE_L3') {
    return { state: 'stallLong', context: { ...ctx, interventionLevel: 3 } };
  }

  switch (state) {
    case 'idleNoTask':
      if (event.type === 'ANCHOR') {
        return {
          state: 'focusedActive',
          context: { ...ctx, taskId: event.taskId, submoduleId: event.submoduleId, taskTitle: event.taskTitle, submoduleTitle: event.submoduleTitle, idleSeconds: 0, lastDriftCheck: Date.now() },
        };
      }
      return { state, context: ctx };

    case 'focusedActive':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      if (event.type === 'SUBMODULE_DONE') return { state: 'review', context: resetCtx(ctx) };
      if (event.type === 'INPUT_UPDATE') {
        const nc = { ...ctx, idleSeconds: event.idleSeconds, burstRate: event.burstRate };
        // idle < thresholdActive: 还在活跃操作中
        if (isIdleUnder45(nc)) return { state: 'focusedActive', context: nc };
        // idle >= thresholdStallLong: 直接判定深度停滞（用于 thresholdStallLong < thresholdQuiet 的场景）
        if (isStallLong(nc)) return { state: 'stallLong', context: { ...nc, interventionLevel: 3 } };
        // idle >= thresholdQuiet: 直接判定停滞
        if (isStalled(nc)) return { state: 'stallSuspected', context: { ...nc, interventionLevel: 1 } };
        // thresholdActive ≤ idle < thresholdQuiet: 安静观察期
        return { state: 'focusedQuiet', context: nc };
      }
      return { state, context: ctx };

    case 'focusedQuiet':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      if (event.type === 'INPUT_UPDATE') {
        const nc = { ...ctx, idleSeconds: event.idleSeconds, burstRate: event.burstRate };
        if (isIdleUnder45(nc)) return { state: 'focusedActive', context: nc };
        if (isStallLong(nc)) return { state: 'stallLong', context: { ...nc, interventionLevel: 3 } };
        if (isStalled(nc)) return { state: 'stallSuspected', context: { ...nc, interventionLevel: 1 } };
        return { state, context: nc };
      }
      return { state, context: ctx };

    case 'stallSuspected':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      if (event.type === 'REPLY') return { state: 'intervening', context: { ...ctx, backoffUntil: Date.now() + 15 * 60_000 } };
      if (event.type === 'INPUT_UPDATE') {
        const nc = { ...ctx, idleSeconds: event.idleSeconds, burstRate: event.burstRate };
        if (isStallLong(nc)) return { state: 'stallLong', context: { ...nc, interventionLevel: 3 } };
        if (isIdleUnder180(nc)) return { state: 'focusedQuiet', context: { ...nc, interventionLevel: 0 } };
        return { state, context: nc };
      }
      return { state, context: ctx };

    case 'stallLong':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      if (event.type === 'REPLY') return { state: 'intervening', context: { ...ctx, backoffUntil: Date.now() + 15 * 60_000 } };
      if (event.type === 'INPUT_UPDATE') {
        const nc = { ...ctx, idleSeconds: event.idleSeconds, burstRate: event.burstRate };
        if (isIdleUnder180(nc)) return { state: 'focusedQuiet', context: { ...nc, interventionLevel: 0 } };
        return { state, context: nc };
      }
      return { state, context: ctx };

    case 'intervening':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      if (event.type === 'REPLY') {
        if (isBackoffActive(ctx)) return { state: 'backoff', context: ctx };
        return { state, context: ctx };
      }
      return { state, context: ctx };

    case 'backoff':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      if (event.type === 'INPUT_UPDATE') {
        const nc = { ...ctx, idleSeconds: event.idleSeconds, burstRate: event.burstRate };
        if (isStallLong(nc)) return { state: 'stallLong', context: { ...nc, backoffUntil: Date.now() + 15 * 60_000 } };
        if (isStalled(nc)) return { state: 'stallSuspected', context: { ...nc, backoffUntil: Date.now() + 15 * 60_000 } };
        if (isIdleUnder180(nc)) return { state: 'focusedQuiet', context: { ...nc, interventionLevel: 0 } };
        return { state, context: nc };
      }
      if (event.type === 'TICK' && !isBackoffActive(ctx)) {
        return { state: 'focusedQuiet', context: { ...ctx, interventionLevel: 0 } };
      }
      return { state, context: ctx };

    case 'review':
      if (event.type === 'UNANCHOR') return { state: 'idleNoTask', context: resetCtx(ctx) };
      return { state, context: ctx };

    default:
      return { state, context: ctx };
  }
}

function resetCtx(ctx: FocusContext): FocusContext {
  return { ...INITIAL_CONTEXT, thresholdActive: ctx.thresholdActive, thresholdQuiet: ctx.thresholdQuiet, thresholdStallLong: ctx.thresholdStallLong };
}

export function focusReducer(snapshot: FocusSnapshot, event: FocusEvent): FocusSnapshot {
  return transition(snapshot.state, event, snapshot.context);
}
