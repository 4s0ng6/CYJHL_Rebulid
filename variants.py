"""Select gameplay rules in the source kit's disposable build tree."""
import hashlib
import json
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
CUSTOM_RULES = {
    'cycle-data', 'final-grasp-combat', 'final-grasp-data', 'final-grasp-poison',
    'five-school-advanced', 'five-school-combat', 'five-school-data',
    'four-school-combat', 'four-school-data', 'grasp-additions-data',
    'native-school-combat', 'native-school-data', 'rule-composition',
    'seven-school-extra', 'shengyuan-artifacts',
}
CUSTOM_FEATURES = ('finalGrasp', 'graspAdditions', 'fourSchoolGrasp', 'nativeSchoolGrasp',
                   'fiveSchoolGrasp', 'shengyuanArtifacts')
ONLINE_BASE_RULES = {
    'cycle-data', 'endless-cycle', 'endless-paths', 'player-resource-limits', 'rogue-silver', 'shengyuan-artifacts',
    'inner-fusion-combat', 'inner-fusion-copy', 'inner-fusion-effects',
    'inner-fusion-enhancements', 'inner-fusion-matches',
}


class SourceEdits:
    """Require every selected source fragment before writing the first change."""
    def __init__(self, root):
        self.root = root
        self.files = {}

    def file(self, name):
        path = self.root / name
        if path.resolve() != path:
            raise ValueError(f'构建副本含重定向路径：{name}')
        return path

    def read(self, name):
        if name not in self.files:
            self.files[name] = self.file(name).read_text('utf-8')
        return self.files[name]

    def change(self, name, old, new='', count=1):
        source = self.read(name)
        if source.count(old) != count:
            raise ValueError(f'基础规则需要重新适配 {name} 中的 {old[:60]!r}')
        self.files[name] = source.replace(old, new)

    def section(self, name, first, after, new=''):
        """Replace from a unique start through the text before the next anchor."""
        source = self.read(name)
        if source.count(first) != 1 or after not in source.split(first, 1)[1]:
            raise ValueError(f'基础规则需要重新适配 {name} 中的 {first!r}')
        start = source.index(first)
        self.files[name] = source[:start] + new + source[source.index(after, start + len(first)):]

    def line(self, name, prefix):
        lines = [line for line in self.read(name).splitlines(keepends=True) if line.lstrip().startswith(prefix)]
        if len(lines) != 1:
            raise ValueError(f'基础规则需要重新适配 {name} 中的 {prefix!r}')
        self.change(name, lines[0])

    def write(self):
        for name, content in self.files.items():
            path = self.file(name)
            if content is None:
                path.unlink()
            else:
                # The staging caller may deduplicate source files with hard links.
                # Replace the directory entry without altering shared input bytes.
                temporary = path.with_name(path.name + '.source-kit-new')
                with temporary.open('xb') as stream:
                    stream.write(content.encode('utf-8'))
                temporary.replace(path)


def select_combat(edit, online):
    entry = 'client/app/entry.js'
    replay_import = "import '../rules/base-replay.js';\n"
    for name in sorted(CUSTOM_RULES | ({'shadow-blades', 'overlord-blade', 'fire-blade'} if online else set())):
        statement = f"import '../rules/{name}.js';\n"
        if online and name == 'cycle-data':
            # Tower and world NPCs need the level helpers. The base client
            # and role store do not install the custom hunger rule.
            edit.change(entry, statement, '')
            continue
        if online and name == 'shengyuan-artifacts':
            # Fusion uses transferMana from this module. The base edition skips its overlay installer.
            edit.change(entry, statement, statement + replay_import)
            continue
        edit.change(entry, statement, replay_import if name == 'shengyuan-artifacts' else '')
        edit.files[f'client/rules/{name}.js'] = None
    edit.files['client/rules/base-replay.js'] = (HERE / 'base-replay.js').read_text('utf-8')
    systems = 'client/app/systems.js'
    if online:
        # The same UI still receives authoritative fusion capabilities/updates.
        martial = 'client/app/features/martial-modules.js'
        edit.line(martial, 'import {installFiveSchoolGrasp}')
        edit.section(martial, '      if(modules.graspModification){', '      engineMode=',
                     "      if(modules.graspModification)throw Error('请连接配套基础规则服务端');\n"
                     "      fusion=S.installInnerFusionCombat(req);\n")
        edit.change('client/rules/base-replay.js', "'base-combat-v1'", "'base-fusion-v1'")
        settings = 'server/module-settings.cjs'
        edit.change(settings, 'graspModification: true, innerFusion: true', 'graspModification: false, innerFusion: true')
        edit.change(settings, 'function validate(data) {', """function validate(data) {
  if (data?.graspModification === true) throw Error('此构建未包含领悟修改模块');""")
        fusion = 'server/inner-fusion.cjs'
        edit.section(fusion, 'const localKnackMatches =', 'const manualCoefficients =')
        edit.line(fusion, 'const local = grasp.enabled() && localKnackMatches.get(id);')
        edit.change(fusion, '[...native, ...(local || [])]', 'native')
    else:
        edit.line(systems, 'import {installFiveSchoolGrasp}')
        edit.section(systems, ' installFiveSchoolGrasp(context);', ' installRole(context);')
    edit.files['client/app/features/five-school-grasp.js'] = None
    effective = 'server/effective-config.cjs'
    edit.section(effective, "const definitions =", "module.exports = {")
    exports = "  tables: original.tables, battleConfig: original, skillsExtra: extra,"
    if online:
        exports += "\n  nativeBattleConfig: original, nativeTexts: extra.text,"
    edit.section(effective, "  definitions, tables,", "\n};", exports)

    battle = 'server/battle-runtime.cjs'
    edit.section(battle, "  require('../client/rules/shengyuan-artifacts.js')",
                 "  require('../client/rules/inner-fusion-combat.js')" if online else
                 "  require('../client/systems/treasure-runtime.js')")
    for file, count in [('server/solo-replay.cjs', 1), ('server/pvp-records.cjs', 1), ('server/pvp.cjs', 2)]:
        edit.change(file, "rules/shengyuan-artifacts.js", "rules/base-replay.js", count)
    edit.change('client/app/features/replay-lifecycle.js', 'MapleShengyuanArtifacts', 'MapleBaseReplay', 2)

    # Restore the native PVP constant and native spell. Retain the shared
    # zero-growth divisor fix, role snapshot adaptation and skill affordability.
    combat = 'client/systems/combat-rules.js'
    edit.line(combat, "for(const method of ['getConst','getConstByID'])")
    edit.section(combat, " const spells=req('SpellFactory')", " const battle=req('BattleSystem')")
    edit.line(combat, 'const cycleRules=')
    edit.change(combat, 'entity.hunger.baseValue=cycleRules.hungerBase(cycle);')
    edit.change(combat, 'data.talentMap||data.rogueHp!==undefined?data.hungerBase:cycleRules.hungerBase(data.cycleObj||data.marryObj?.cycleObj)',
                'data.hungerBase')
    edit.change(battle, "24:role.isRogueRole?role.baseValueAy[24]:require('../client/rules/cycle-data.js').hungerBase(role.marryObj?.cycleObj),")
    edit.line('client/app/features/progression.js', "req('RoleBaseInfo').RoleBaseInfo.hungerBase=")
    edit.change('server/progression.cjs', "require('../client/rules/cycle-data.js').migrate(role);")
    edit.line('server/rebirth.cjs', "require('../client/rules/cycle-data.js').migrate(r);")


def select_acquisition(edit, online):
    knack = 'server/skill-knack-rules.cjs'
    edit.change(knack, 'const {tables: B, definitions}', 'const {tables: B}')
    edit.line(knack, 'const four =')
    edit.line(knack, 'const final =')
    edit.line(knack, 'const school =')
    if not online:
        edit.change(knack, '(final.schools.find(s=>s.id===id)?.firstStage||1)', '1')
    edit.change(knack, '(!school(id) && !partial', '(!partial')
    edit.section(knack, '// Free initial grades', 'module.exports =')
    edit.change(knack, '{baseSkill, school, validateSlots, grantInitial}', '{baseSkill, validateSlots}')
    grasp = 'server/skill-grasp.cjs'
    edit.change(grasp, '{baseSkill, school, validateSlots, grantInitial}', '{baseSkill, validateSlots}')
    edit.section(grasp, 'function receipts(role)', 'function rpc(method, p)')
    edit.line(grasp, 'const custom = school(id)')
    edit.section(grasp, '    if (custom) {\n      if (!Number', '    const next = rare')
    edit.section(grasp, '      if (custom) {', '      const slot =')
    edit.change(grasp, "{rare:next,slot};\n      }\n", "{rare:next,slot};\n")
    edit.change(grasp, "return response(id,school(id)&&method==='skillGrasp'?{localGraspID:p.localGraspID}:{});",
                'return response(id);')
    books = 'server/rogue/skills.cjs'
    edit.change(books, ",rules=require('../skill-knack-rules.cjs')", '')
    edit.change(books, "    if(rules.school(id))grasp=rules.grantInitial(role,id,0,3);\n    else{\n", '')
    edit.change(books, "      grasp={rare:3,slot};\n    }", "      grasp={rare:3,slot};")
    edit.files['server/seven-school-migration.cjs'] = None

    # New accounts use store.initialRole(), without the level-600 test grants.
    store = 'server/store.cjs'
    edit.change(store, "const role=saved?structuredClone(saved):require('./test-profile.cjs').create(account,Math.max(0,...Object.keys(roles).map(Number))+1,initialRole());\n  if(!saved)role.serverID=serverID;",
                """const role = saved ? structuredClone(saved) : initialRole();
  if (!saved) {
    role.roleID = Math.max(0, ...Object.keys(roles).map(Number)) + 1;
    role.serverID = serverID;
    role.baseValueAy[0] = account;
    role.baseValueAy[1] = account.slice(0, 16);
    role.skillGrasp = {skillGrasp:{}, knackBag:[]};
  }""")
    edit.change(store, "if(role.profile&&role.profile!==require('./test-profile.cjs').VERSION){require('./test-profile.cjs').configure(role);changed=adminChanged=true;}",
                "if(role.profile || role.sevenSchoolRulesVersion) throw Error('此角色使用本服魔改规则，请使用配套版本打开原存档');")
    edit.line(store, "['./seven-school-migration.cjs'")
    edit.line(store, "['../client/rules/cycle-data.js'")
    edit.change('server/backup.cjs', '    const profile = require("./test-profile.cjs"),',
                """    if(role.profile || role.sevenSchoolRulesVersion) throw Error('此备份使用本服魔改规则，原数据已保留');
    const profile = require("./test-profile.cjs"),""")
    # The administrative true-essence item is a protocol display alias. Remove
    # the separately added inventory catalogue and overworld combat effects.
    edit.line('server/inventory.cjs', 'for(const [id,t]of Object.entries(B.rogue_item))')
    treasure = 'client/systems/treasure-runtime.js'
    edit.line(treasure, 'for(const [id,t]of Object.entries(treasures))')
    edit.section(treasure, "  const entity=req('BattleEntity')", '  return items;')


def select_activity(edit, online):
    rules = 'server/inn-rules.cjs'
    edit.line(rules, "{id:'permanent'")
    edit.change(rules, "  return {id:'38:permanent',permanent:true};",
                """  const event = B.active[38];
  const index = event.begintime.findIndex((start, i) => now >= start && now <= event.endtime[i]);
  return index < 0 ? null : {id:'38:' + event.begintime[index] + ':' + event.endtime[index]};""")
    edit.section(rules, 'function compatibleCampaign(id)', 'function level(hot)')
    edit.change(rules, ',compatibleCampaign,', ',')
    inn = 'server/inn.cjs'
    edit.change(inn, 'current=rules.campaign(at);', "current=rules.campaign(at);\n    if(!current)return failure('当前不在客栈活动期间');")
    edit.change(inn, '!rules.compatibleCampaign(role.inn.campaign)', 'role.inn.campaign!==current.id')
    edit.change(inn, 'rules.compatibleCampaign(r.inn.campaign)', 'r.inn.campaign===current.id')
    edit.change(inn, 'localPermanent:true', 'localPermanent:false')
    if online:
        edit.change('server/activities.cjs', 'const activityList = [...sign.activityList,38];',
                    "const activityList = [...sign.activityList];\n  if (require('./inn-rules.cjs').campaign(now)) activityList.push(38);")
    else:
        edit.change('server/activities.cjs', '[...new Set([...sign.activityList,38])]',
                    "require('./inn-rules.cjs').campaign(Date.now()) ? [...sign.activityList,38] : sign.activityList")
    edit.line('client/app/systems.js', 'import {installAchievements}')
    edit.change('client/app/systems.js', 'installAchievements(context);')
    edit.files['client/app/features/achievements.js'] = None
    edit.section('server/achievements.cjs', "  if(method==='receiveAchieveReward'&&p.all!==undefined){",
                 "  if (method === 'receiveAchieveRateReward')",
                 "  if(p.all !== undefined) return fail('请选择原版成就或分组');\n")

    # Native PackageModel.getMaxPackageNum reads constant 60 on both lines.
    edit.section('client/app/core/runtime.js', '    req("PackageModel").PackageModel.getMaxPackageNum =',
                 '    const reloadLink')
    capacity = 'server/equipment-capacity.cjs'
    edit.change(capacity, 'const capacity = 999;', 'const capacity = Number(require("./config/constants.json")[60]);')
    edit.change(capacity, '"装备背包已满（999 格），请先整理装备"', '"装备背包已满（" + capacity + " 格），请先整理装备"')
    edit.change('server/main.cjs', 'equipmentCapacity: 999,', "equipmentCapacity: require('./equipment-capacity.cjs').capacity,")


def select_contract(edit, independent, online):
    contract = 'client/systems/content-contract.js'
    edit.change(contract, "'seven-school-grasp-v2', ", "'base-combat-v1', ")
    edit.change(contract, ", 'cycle-hunger-base-v1'", '')
    content = 'server/content.cjs'
    base_rules = sorted({'base-replay', 'gem-reflection'} | independent)
    edit.section(content, '  for(const name of [', '    if(!value.localRules',
                 f"  for(const name of {json.dumps(base_rules)})\n")
    support = 'android/package_support.py'
    paths = [f'rules/{name}.js' for name in base_rules]
    edit.section(support, "    required_rules = ", "    if not required_rules",
                 f"    required_rules = set({paths!r})\n")
    registry = 'server/content-features.cjs'
    for feature in CUSTOM_FEATURES + (('shadowBlades', 'overlordBlade', 'fireBlade') if online else ()):
        start = f'  {feature}:{{'
        source = edit.read(registry)
        if source.count(start) != 1:
            raise ValueError(f'缺少预期玩法登记：{feature}')
        match = re.search(r'^  [a-zA-Z]+\s*:\{', source[source.index(start) + len(start):], re.MULTILINE)
        if not match:
            raise ValueError(f'玩法登记结构变化：{feature}')
        edit.section(registry, start, match.group())
    # Progression no longer migrates hunger. Online towerGuards still uses
    # this module for NPC levels and expanded primary attributes.
    edit.change(registry, "modules:['client/rules/cycle-data.js','server/progression.cjs'",
                "modules:['server/progression.cjs'")
    edit.change(registry, "'test/inn-permanent.cjs',", '')
    edit.change(registry, "'test/achievement-claim-all.cjs',", '')
    edit.change(registry, ",'client/app/features/achievements.js'", '')
    if online:
        for name in ('five-school-data', 'four-school-data', 'final-grasp-data'):
            edit.change(registry, f"'client/rules/{name}.js',", '')


def apply(work, version, modified):
    """Materialize the selection in work/versions/<version>, a fresh source copy."""
    from editions import registered, mode_for
    mode = mode_for(registered(work), version)
    if not isinstance(modified, bool):
        raise ValueError('请选择已支持的源码版本和规则选项')
    root = Path(work).resolve() / 'versions' / version
    source = HERE.parent.parent / version if HERE.parent.name == 'tools' else HERE / 'versions' / version
    if root.resolve() != root or root == source:
        raise ValueError('规则选项需要独立的构建源码副本')
    edit = SourceEdits(root)
    profile_name = 'client/content-profile.json'
    profile = json.loads(edit.read(profile_name))
    rules = profile['localRules']
    independent = ONLINE_BASE_RULES if mode == 'online' else set()
    custom = CUSTOM_RULES | ({'shadow-blades', 'overlord-blade', 'fire-blade'} if mode == 'online' else set())
    expected = {f'rules/{name}.js' for name in custom | independent | {'gem-reflection'}}
    installed = {'rules/' + file.name for file in (root / 'client/rules').glob('*.js')}
    if set(rules) != expected or installed != expected:
        raise ValueError('两版构建均须从完整的已登记本服规则源码开始')
    for name, digest in rules.items():
        if hashlib.sha256(edit.file('client/' + name).read_bytes()).hexdigest() != digest:
            raise ValueError(f'输入规则与源码清单不符：{name}')
    if modified:
        return
    select_combat(edit, mode == 'online')
    select_acquisition(edit, mode == 'online')
    select_activity(edit, mode == 'online')
    select_contract(edit, independent, mode == 'online')
    if mode == 'online':
        # The normal update baseline intentionally excludes mutable JS rules.
        # Pin the edition so a signed update cannot change the save rules.
        profile['ruleFlavor'] = 'base'
        edit.change('android/online_inputs.py', "('schemaVersion', 'engine', 'files', 'configs')",
                    "('schemaVersion', 'engine', 'files', 'configs', 'ruleFlavor')")
    profile['localRules'] = {
        'rules/base-replay.js': hashlib.sha256(edit.files['client/rules/base-replay.js'].encode()).hexdigest(),
        **{f'rules/{name}.js': rules[f'rules/{name}.js'] for name in sorted(independent | {'gem-reflection'})},
    }
    edit.files[profile_name] = json.dumps(profile, ensure_ascii=False, indent=2) + '\n'
    edit.write()
