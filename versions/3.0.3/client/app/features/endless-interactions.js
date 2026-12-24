const row = (text, id, action, enabled = true) => ({text, id, action, enabled});
const leaveNode = (p, label) => row(label, 'LocalEndlessSkip', () => p.act('skip'));

const sheets = {
  event(p, run) {
    return {title:run.selected.name, description:run.event.description.trim(),
      rows:run.event.choices.filter(choice=>!choice.leave).map(choice => ({
        ...row(choice.label,'EndlessEvent_' + choice.index, () => p.act('event',{index:choice.index,engage:true}), choice.available),
        detail:choice.detail,reason:choice.reason
      })),
      footer:leaveNode(p,'离开奇遇')};
  },
};

export function interactionSheet(p, run) {
  return sheets[p.sheet]?.(p,run);
}
