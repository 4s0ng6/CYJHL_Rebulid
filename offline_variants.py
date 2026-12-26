"""Validate the single offline ruleset without rewriting the source tree."""
import json

GROUPS = {
    'common': ['cycle-data', 'gem-reflection', 'compatibility',
               'combat-base', 'rogue-books', 'rogue-npc', 'rogue-silver', 'shore'],
}


def validate(edit, profile):
    groups = json.loads(edit.read('server/rule-set.json'))
    if profile.get('ruleFlavor') != 'offline' or groups != GROUPS:
        raise ValueError('单机规则与固定清单不符')
    return {name for group in groups.values() for name in group}
