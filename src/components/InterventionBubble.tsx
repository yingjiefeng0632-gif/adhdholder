import React from 'react';

interface InterventionBubbleProps {
  fsmState: string;
  context: any;
  onReply: (intent: string) => void;
}

export default function InterventionBubble({ fsmState, context, onReply }: InterventionBubbleProps) {
  const submoduleTitle = context.submoduleTitle || '当前任务';

  // L3: 10min 无操作，大号气泡
  if (fsmState === 'stallLong') {
    return (
      <div className="intervention-bubble stall-long">
        <div className="intervention-title">还在吗？</div>
        <div className="intervention-desc">{submoduleTitle} 似乎有一阵子没动静了</div>
        <div className="reply-tags">
          <ReplyTag label="在推进" onClick={() => onReply('progressing')} />
          <ReplyTag label="卡住了" onClick={() => onReply('stuck_start')} />
          <ReplyTag label="想休息" onClick={() => onReply('need_break')} />
          <ReplyTag label="换任务" onClick={() => onReply('switch_task')} />
        </div>
      </div>
    );
  }

  // L1: micro-text check-in
  if (fsmState === 'stallSuspected' && context.interventionLevel === 1) {
    const l1Text = `还在写 ${submoduleTitle}？`;
    return (
      <div className="intervention-bubble">
        <div className="intervention-text">{l1Text}</div>
        <div className="reply-tags">
          <ReplyTag label="在推进" onClick={() => onReply('progressing')} />
          <ReplyTag label="卡住了" onClick={() => onReply('stuck_start')} />
          <ReplyTag label="想���息" onClick={() => onReply('need_break')} />
        </div>
      </div>
    );
  }

  // L2: conversation question with diagnostic tags
  if (fsmState === 'intervening' || context.interventionLevel >= 2) {
    return (
      <div className="intervention-bubble">
        <div className="intervention-text">
          卡在 {submoduleTitle} 了？
        </div>
        <div className="reply-tags">
          <ReplyTag label="开始难" onClick={() => onReply('stuck_start')} />
          <ReplyTag label="被打断" onClick={() => onReply('interrupted')} />
          <ReplyTag label="在推进" onClick={() => onReply('progressing')} />
          <ReplyTag label="想休息" onClick={() => onReply('need_break')} />
          <ReplyTag label="换任务" onClick={() => onReply('switch_task')} />
        </div>
      </div>
    );
  }

  return null;
}

interface ReplyTagProps {
  label: string;
  onClick: () => void;
}

function ReplyTag({ label, onClick }: ReplyTagProps) {
  return (
    <button className="reply-tag" onClick={onClick}>
      {label}
    </button>
  );
}
