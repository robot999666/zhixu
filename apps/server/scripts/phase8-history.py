"""Pack only gameplay rows. Restore into a stopped server with a verified snapshot."""
from contextlib import closing
import gzip
import json
import sqlite3
import sys
from pathlib import Path

if not __debug__:
    raise RuntimeError("Run without -O to preserve validation")

TABLES = "rooms members actions turns clues room_comments turn_monitor quest_actions".split()
PLAYERS = ["test0" + str(i) for i in range(1, 5)]
SCRIPTS = ['midnight-archive', 'line-two', 'reunion']


def read_room(path):
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)) as con:
        con.row_factory = sqlite3.Row
        result = {name: [dict(row) for row in con.execute('SELECT * FROM ' + name + ' ORDER BY rowid')]
                  for name in TABLES}
    return result


def validate(game):
    room, = game["rooms"]
    assert room['phase'] == 'ENDED' and room['capacity'] == 4
    assert sorted(m['user_id'] for m in game['members']) == PLAYERS
    assert len(set(m['role_id'] for m in game['members'])) == 4
    assert len(game['actions']) == 4 * room['turn'] == 4 * len(game['turns'])
    assert all(a['text'] and a['result_json'] for a in game['actions'])
    assert all(row['room_id'] == room['id'] for t in TABLES[1:] for row in game[t])
    events = json.loads(room['story_state'])['dynamic']['events']
    assert any(e['status'] == 'completed' and len(e.get('participants', [])) >= 2 for e in events)
    return room


def pack(root, chosen):
    games = [read_room((root/'traces'/script/(n+'.sqlite')).resolve()) for script, n in zip(SCRIPTS, chosen)]
    assert [validate(g)['scenario_id'] for g in games] == SCRIPTS
    quota = []
    for path in sorted((root/'traces').glob('*/*.sqlite')):
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)) as db:
            quota.extend(db.execute('SELECT day,room_id,turn,user_id FROM model_turns').fetchall())
    data = json.dumps([games, quota], ensure_ascii=False, separators=(',', ':')).encode()
    (root/'history.gz').write_bytes(gzip.compress(data, mtime=0))
    print('reserved rounds', len(quota)//5, 'rooms', [g['rooms'][0]['id'] for g in games])


def restore(path, bundle, backup):
    games, quota = json.loads(gzip.decompress(bundle.read_bytes()))
    assert [validate(g)['scenario_id'] for g in games] == SCRIPTS
    with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=rw', uri=True)) as db:
        db.execute('PRAGMA foreign_keys=ON')
        backup.touch(exist_ok=False, mode=0o600)
        with closing(sqlite3.connect(backup)) as copy:
            db.backup(copy)
            assert copy.execute('PRAGMA integrity_check').fetchone() == ('ok',)
        before = db.execute('SELECT count(*) FROM rooms').fetchone()[0]
        with db:
            db.execute('BEGIN IMMEDIATE')
            for day, rid, turn, user in quota:
                assert user in PLAYERS + ['*']
                db.execute('INSERT OR IGNORE INTO model_turns VALUES (?,?,?,?)', (day,rid,turn,user))
            assert not db.execute("""SELECT user_id FROM model_turns GROUP BY day,user_id
              HAVING count(*) > CASE WHEN user_id='*' THEN 600 ELSE 100 END""").fetchall()
            for game in games:
                room = validate(game)
                existing = db.execute('SELECT story_state FROM rooms WHERE id=?',(room['id'],)).fetchone()
                if existing:
                    assert existing[0] == room['story_state']
                    continue
                for table in TABLES:
                    columns = [c[1] for c in db.execute('PRAGMA table_info('+table+')')
                               if table != 'room_comments' or c[1] != 'id']
                    sql = 'INSERT INTO '+table+' ('+','.join(columns)+') VALUES ('+','.join('?' for _ in columns)+')'
                    db.executemany(sql, [[row[c] for c in columns] for row in game[table]])
            assert not db.execute('PRAGMA foreign_key_check').fetchall()
            assert db.execute('PRAGMA integrity_check').fetchone() == ('ok',)
            print('rooms',before,'->',db.execute('SELECT count(*) FROM rooms').fetchone()[0])



if __name__ == '__main__':
    if sys.argv[1] == 'pack':
        pack(Path(sys.argv[2]).resolve(),sys.argv[3:])
    elif sys.argv[1] == 'restore':
        restore(*map(Path,sys.argv[2:]))
