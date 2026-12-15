const row = (text, id, action, enabled = true) => ({text, id, action, enabled});
const leaveNode = (p, label) => row(label, 'LocalEndlessSkip', () => p.act('skip'));

const sheets = {
  event(p, run) {
    const base=run.playerData.info.baseValueAy;
    return {title:run.selected.name, description:run.event.description.trim(),
      balance:'银两 '+run.silver+'　　生命 '+base[27]+'　　内力 '+base[29],
      rows:run.event.choices.filter(choice=>!choice.leave).map(choice => ({
        ...row(choice.label,'EndlessEvent_' + choice.index, () => p.act('event',{index:choice.index,engage:true}), choice.available),
        detail:choice.detail,reason:choice.reason,tier:choice.tier
      })),
      footer:leaveNode(p,'离开奇遇')};
  },
};

export function interactionSheet(p, run) {
  return sheets[p.sheet]?.(p,run);
}
