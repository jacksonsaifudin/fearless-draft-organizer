# Champion dataset

`champions.json` — full League of Legends roster for the Fearless Draft
Organizer: `{ id, name, roles[] }` per champion, roles ordered primary-first.
Lane roles: Top, Jungle, Mid, ADC, Support. Flex champions list every lane
they are realistically drafted in (pool counts count a flex champion once per
role it supports; counts across roles can overlap and must not be summed).

## Sources (accessed 7 Dec 2026)

- **Champion names**: Riot Data Dragon — latest published version **16.23.1**
  (`https://ddragon.leagueoflegends.com/api/versions.json`, read 7 Dec 2026),
  cross-checked name-by-name against the Next Data Dragon champion list
  (https://ndd.vercel.app/champions, "Last Update: 5.12.2026", mirroring
  Data Dragon / Community Dragon). The dataset build asserted the generated
  name set is exactly equal to the source name set (no missing, no extra).
- **Total: 173 champions.**
- **Lane roles**: editorial assignment from pro-play drafting knowledge
  (2025 season), primary role first. Data Dragon itself only ships class
  tags (Fighter/Mage/...), not lanes, so lanes are maintained by hand here.

## Flagged entries — verify before submission

- `locke` (Locke, "the Ashen Exorcist", Assassin/Mage) and `zaahen`
  (Zaahen, "The Unsundered", Fighter) are 2026 releases present in the
  source list. Their names/titles/classes are from the source, but their
  lane assignment (Locke -> Mid, Zaahen -> Top, by class pattern) is marked
  `"roleConfidence": "unverified"` in the JSON. **Do not treat those two
  lane assignments as verified** — check them against the current patch
  notes / pro play before any submission.

## Regenerating

Names must be re-checked against Data Dragon whenever Riot ships a new
champion; never add a champion from memory alone.
