"""Select gameplay rules in the source kit's disposable build tree."""
import hashlib
import json
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent


class SourceEdits:
    """Collect edits in memory, then replace files without following shared links."""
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

    def write(self):
        for name in self.files:
            if not self.file(name).is_file() and self.files[name] is None:
                raise ValueError(f'构建副本缺少文件：{name}')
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


# Both sides keep stable imports in the base build. No source text rewriting.
ONLINE_BASE = {
    'client/app/edition.js': '// Base edition. No optional installers.\n',
    'server/edition.cjs': 'exports.migrate = () => false;\n',
    'client/app/features/five-school-grasp.js': None,
    'client/app/features/achievements.js': None,
    'client/app/features/training-dummies.js': None,
    'server/training-dummies.cjs': None,
    'server/grasp-feature.cjs': None,
    'server/seven-school-migration.cjs': None,
}


def online_rules(edit):
    groups = json.loads(edit.file('server/rule-set.json').read_bytes())
    if (not isinstance(groups, dict) or not groups.get('graspModification') or not groups.get('localExtras')
            or not all(isinstance(group, list) and group for group in groups.values())):
        raise ValueError('联机规则分组无效')
    names = [name for group in groups.values() for name in group]
    if (not all(isinstance(name, str) and re.fullmatch('[a-z][a-z0-9-]*', name) for name in names)
            or len(names) != len(set(names))):
        raise ValueError('联机规则名称无效或重复')
    for name in ONLINE_BASE:
        if not edit.file(name).is_file():
            raise ValueError(f'构建副本缺少文件：{name}')
    return set(names), groups['graspModification'] + groups['localExtras']


def select_online_base(edit, rules, optional):
    edit.files.update(ONLINE_BASE)
    for name in optional:
        key = f'rules/{name}.js'
        edit.files['client/' + key] = None
        del rules[key]
    return rules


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
    if mode == 'online':
        names, optional = online_rules(edit)
    else:
        import offline_variants
        names = offline_variants.FULL_RULES
    expected = {f'rules/{name}.js' for name in names}
    installed = {'rules/' + file.name for file in (root / 'client/rules').glob('*.js')}
    if 'ruleFlavor' in profile or set(rules) != expected or installed != expected:
        raise ValueError('两版构建均须从完整的已登记本服规则源码开始')
    for name, digest in rules.items():
        if hashlib.sha256(edit.file('client/' + name).read_bytes()).hexdigest() != digest:
            raise ValueError(f'输入规则与源码清单不符：{name}')
    if modified:
        return
    profile['ruleFlavor'] = 'base'
    if mode == 'online':
        profile['localRules'] = select_online_base(edit, rules, optional)
    else:
        profile['localRules'] = offline_variants.select_base(edit, rules)
    edit.files[profile_name] = json.dumps(profile, ensure_ascii=False, indent=2) + '\n'
    edit.write()
