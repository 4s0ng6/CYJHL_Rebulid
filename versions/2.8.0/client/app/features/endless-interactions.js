const row = (text, id, action, enabled = true) => ({text, id, action, enabled});
const leaveNode = (p, label) => row(label, 'LocalEndlessSkip', () => p.act('skip'));

const sheets = {
  event(p, run) {
    return {title:run.selected.name, description:run.event.description+'\n持有银两　'+run.silver,
      rows:run.event.choices.map(choice => row([choice.label,choice.detail,choice.reason].filter(Boolean).join('　'),
        'EndlessEvent_' + choice.index, () => p.act('event',{index:choice.index}), choice.available)),
      footer:leaveNode(p,'离开奇遇')};
  },
};

export function interactionSheet(p, run) {
  return sheets[p.sheet]?.(p,run);
}
