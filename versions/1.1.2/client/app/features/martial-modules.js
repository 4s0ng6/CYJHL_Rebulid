// Only native martial rules can be paired with this client.
export function installMartialModules({S}) {
  S.applyMartialModules = modules => {
    if (modules?.graspModification !== false || modules.innerFusion !== false || modules.revision !== 0)
      throw Error('请使用配套单机服务端');
    S.localModules = modules;
    S.replayRules = globalThis.MapleCombatBase;
    return true;
  };
}
