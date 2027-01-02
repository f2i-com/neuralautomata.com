"""Independent synthetic conversations. All facts and references are authored here.
The renderer expands three alternatives at a marked sentence. It never runs a reader.
"""
from pathlib import Path
import json
from hashlib import sha256

HERE = Path(__file__).resolve().parent
panel = []
designs = []
U = None


def question(kind, words, a, b=..., c=...):
    """Answer tuple = literal value(s) followed by one-based sentence IDs. U = unknown."""
    assert words.endswith('?')
    return kind, words, (a, a if b is ... else b, a if c is ... else c)


def design(focus, condition, sentences, turns):
    number = len(designs) + 1
    family = f'design-{number:02d}'
    assert sum(type(s) is tuple for s in sentences) == 1
    index = next(i for i, s in enumerate(sentences, 1) if type(s) is tuple)
    assert len(sentences[index-1]) == 3
    assert len(turns) == 5
    designs.append(dict(family=family, focus=focus, editedSentence=index, conditions=condition))
    for v in range(3):
        parts = [s[v] if type(s) is tuple else s for s in sentences]
        assert all(s.count('.') == 1 and s.endswith('.') for s in parts)
        questions = []
        for kind, words, gold in turns:
            entry = gold[v]
            values, proof = [], []
            if entry is not U:
                val, *proof = entry
                values = list(val) if type(val) is tuple else [val]
            questions.append(dict(question=words, action='ANSWER' if values else 'UNKNOWN',
                                  values=values, sentences=proof, category=kind))
        panel.append(dict(id=f'conversation-{len(panel)+1:03d}', family=family,
                          text=' '.join(parts), turns=questions))


q = question

design('Trust and pronoun resolution', ['active', 'passive', 'different target'], [
    'Ivo trusts Emrys.',
    'Nia lives in Brno.',
    ('Emrys trusts Nia.', 'Nia is trusted by Emrys.', 'Emrys trusts Gwen.'),
    'Gwen lives in Ghent.',
    'Nia follows Ivo.',
], [
    q('direct', 'Who does Emrys trust?', ('Nia', 3), c=('Gwen', 3)),
    q('followup', 'And where does she live?', ('Brno', 2, 3), c=('Ghent', 3, 4)),
    q('inverse', 'Who trusts Emrys?', ('Ivo', 1)),
    q('nested', 'Who follows the person who trusts Emrys?', ('Nia', 1, 5)),
    q('direct', 'Where does Emrys live?', U),
])

design('Shared targets', ['second follower', 'second helper', 'reverse direction'], [
    ('Aino follows Kira.', 'Aino helps Kira.', 'Kira follows Aino.'),
    'Matti follows Kira.',
    'Matti is followed by Bo.',
    'Bo helps Kira.',
], [
    q('multiple', 'Who follows Kira?', (('Aino', 'Matti'), 1, 2), ('Matti', 2), ('Matti', 2)),
    q('direct', 'Who does Kira follow?', U, c=('Aino', 1)),
    q('multiple', 'Who helps Kira?', ('Bo', 4), (('Aino', 'Bo'), 1, 4)),
    q('inverse', 'Who follows Matti?', ('Bo', 3)),
    q('nested', 'Who does the person Bo follows follow?', ('Kira', 2, 3)),
])

design('A helper as the inner argument', ['active', 'passive', 'different helper'], [
    'Oona follows Serge.',
    'Lucie follows Ren.',
    'Serge trusts Zola.',
    ('Oona helps Pascal.', 'Pascal is helped by Oona.', 'Lucie helps Pascal.'),
    'Ren trusts Faye.',
    'Pascal helps Faye.',
], [
    q('inverse', 'Who helps Pascal?', ('Oona', 4), c=('Lucie', 4)),
    q('nested', "Who does Pascal's helper follow?", ('Serge', 1, 4), c=('Ren', 2, 4)),
    q('followup', 'Who do they trust?', ('Zola', 1, 3, 4), c=('Faye', 2, 4, 5)),
    q('direct', 'Who does Pascal help?', ('Faye', 6)),
    q('nested', 'Who is trusted by the person followed by the person who helps Pascal?',
      ('Zola', 1, 3, 4), c=('Faye', 2, 4, 5)),
])

design('Work and residence through the same edge', ['passive', 'active', 'denial'], [
    'Jo lives in Łódź.',
    'Jo works in Lublin.',
    ('Sacha is helped by Jo.', 'Jo helps Sacha.', 'Jo does not help Sacha.'),
    'Runa helps Jo.',
    'Sacha works in Osijek.',
], [
    q('direct', 'Where does Jo live?', ('Łódź', 1)),
    q('inverse', 'Who is Sacha helped by?', ('Jo', 3), c=U),
    q('nested', 'Where does the person who helps Sacha work?', ('Lublin', 2, 3), c=U),
    q('inverse', 'Who helps Jo?', ('Runa', 4)),
    q('direct', 'What city does Sacha work in?', ('Osijek', 5)),
])

design('Two successive incoming links', ['active', 'passive', 'missing first edge'], [
    'Ada follows Vik.',
    'Mira lives in Sligo.',
    'Ada lives in Leeds.',
    'Vik helps Isla.',
    ('Vik follows Isla.', 'Isla is followed by Vik.', 'Vik follows Mira.'),
], [
    q('nested', 'Who follows Isla’s follower?', ('Ada', 1, 5), c=U),
    q('nested', 'Where does the person who follows Vik live?', ('Leeds', 1, 3)),
    q('direct', 'Who does Vik follow?', ('Isla', 5), c=('Mira', 5)),
    q('inverse', 'Who follows Isla?', ('Vik', 5), c=U),
    q('direct', 'Who does Isla help?', U),
])

design('Negation with two subjects', ['first subject', 'second subject', 'neither'], [
    'Juno trusts Olek.',
    'Ciro lives in Faro.',
    ('Hale trusts Juno.', 'Ciro trusts Juno.', 'Neither Hale nor Ciro trusts Juno.'),
    'Hale lives in Essen.',
    'Olek helps Juno.',
], [
    q('inverse', 'Who trusts Juno?', ('Hale', 3), ('Ciro', 3), U),
    q('nested', 'Where does the person who trusts Juno live?', ('Essen', 3, 4), ('Faro', 2, 3), U),
    q('direct', 'Who does Juno trust?', ('Olek', 1)),
    q('direct', 'Who does Ciro trust?', U, ('Juno', 3)),
    q('direct', 'Who does Hale trust?', ('Juno', 3), U, U),
])

design('An uncertain link inside a chain', ['active', 'passive', 'possibility'], [
    'Dara follows Kojo.',
    ('Kojo helps Leila.', 'Leila is helped by Kojo.', 'Kojo might help Leila.'),
    'Leila lives in Porto.',
    'Timo trusts Dara.',
    'Leila wants to visit Skien.',
], [
    q('nested', 'Where does the person helped by the person Dara follows live?', ('Porto', 1, 2, 3), c=U),
    q('inverse', 'Who trusts Dara?', ('Timo', 4)),
    q('nested', 'Who does the person Dara follows help?', ('Leila', 1, 2), c=U),
    q('intention', 'Which city does Leila want to visit?', ('Skien', 5)),
    q('direct', 'Where does Leila live?', ('Porto', 3)),
])

design('Possession without travelling', ['named pet', 'possessive', 'different owner'], [
    'Lina lives in Bern.',
    'Ezra lives in Lugo.',
    'Lina helps Ezra.',
    ('Lina owns a ginger cat named Caper.', "Caper is Lina's ginger cat.", 'Ezra owns a ginger cat named Caper.'),
    'Mila follows Lina.',
], [
    q('ownership', 'Who owns Caper?', ('Lina', 4), c=('Ezra', 4)),
    q('followup', 'Where do they live?', ('Bern', 1, 4), c=('Lugo', 2, 4)),
    q('direct', 'What colour is Caper?', ('ginger', 4)),
    q('movement', 'Where is Caper now?', U),
    q('nested', "Where does Caper's owner live?", ('Bern', 1, 4), c=('Lugo', 2, 4)),
])

design('Relative clause with the object in front', ['active', 'fronted object', 'different target'], [
    'Arlo follows Etta.',
    'Miko follows Téa.',
    'Ara follows Seán.',
    ('Seán trusts Miko.', 'Miko is the one Seán trusts.', 'Seán trusts Arlo.'),
    'Miko lives in Chiba.',
], [
    q('direct', 'Who is trusted by Seán?', ('Miko', 4), c=('Arlo', 4)),
    q('nested', 'Who does the person Seán trusts follow?', ('Téa', 2, 4), c=('Etta', 1, 4)),
    q('inverse', 'Who trusts Miko?', ('Seán', 4), c=U),
    q('inverse', 'Who follows Seán?', ('Ara', 3)),
    q('direct', 'How old is Seán?', U),
])

design('Delayed mention and competing cities', ['direct home', 'rephrased home', 'new home city'], [
    'Solvi works in Pärnu.',
    'Ewa follows Ilan.',
    'Zuri wants to visit Kotor.',
    ('Ilan lives in Tartu.', 'Ilan calls Tartu home.', 'Ilan lives in Kaunas.'),
    'Ilan works in Kotor.',
    'Oda visited Tartu.',
    'Solvi helps Zuri.',
    'Nusra trusts Ewa.',
    'Zuri lives in Valletta.',
    'Nusra works in Turin.',
    'Oda lives in Uppsala.',
    'Ewa visited Kaunas.',
], [
    q('nested', 'Where does the person followed by the person Nusra trusts live?',
      ('Tartu', 2, 4, 8), c=('Kaunas', 2, 4, 8)),
    q('direct', 'Where does Ilan work?', ('Kotor', 5)),
    q('followup', 'What about Nusra?', ('Turin', 10)),
    q('direct', 'Where did Ewa visit?', ('Kaunas', 12)),
    q('nested', 'Where does the person Ewa follows live?', ('Tartu', 2, 4), c=('Kaunas', 2, 4)),
])

design('An owner and a travelling pet', ['traveller', 'person taking pet', 'stayed behind'], [
    'Binta owns a grey cat named Rook.',
    'Binta moved from Arles to Nîmes.',
    ('Rook went with her.', 'Binta took Rook along.', 'Rook stayed behind in Arles.'),
    'Binta works in Avignon.',
], [
    q('movement', 'Where does Binta live now?', ('Nîmes', 2)),
    q('followup', 'And what about her cat?', ('Nîmes', 1, 2, 3), c=('Arles', 1, 3)),
    q('direct', 'Where does Binta work?', ('Avignon', 4)),
    q('movement', 'Where is Rook now?', ('Nîmes', 2, 3), c=('Arles', 3)),
    q('direct', 'How old is Rook?', U),
])

design('Two moves and a denied journey', ['first person', 'second person', 'neither'], [
    'Tobin owns a white cat named Fig.',
    'Tobin moved from Lincoln to Bath.',
    'Kesia moved from Derby to York.',
    ('Tobin took Fig along.', 'Kesia took Fig along.', 'Neither Tobin nor Kesia took Fig along.'),
], [
    q('movement', 'Where is Fig now?', ('Bath', 2, 4), ('York', 3, 4), U),
    q('ownership', 'Who owns Fig?', ('Tobin', 1)),
    q('movement', 'Where did Tobin move from?', ('Lincoln', 2)),
    q('movement', 'Which city did Kesia move to?', ('York', 3)),
    q('direct', 'What colour is Fig?', ('white', 1)),
])

design('Direction and time of a move', ['move', 'reversed route', 'new destination'], [
    'Safi works in Thiès.',
    ('Last Thursday, Safi moved from Bamako to Dakar.',
     'Last Thursday, Safi moved from Dakar to Bamako.',
     'Last Thursday, Safi moved from Bamako to Banjul.'),
    'Safi hopes to visit Rabat.',
    'Malik visited Dakar.',
], [
    q('movement', 'Where did Safi live before the move?', ('Bamako', 2), ('Dakar', 2)),
    q('movement', 'Where does Safi live now?', ('Dakar', 2), ('Bamako', 2), ('Banjul', 2)),
    q('time', 'When did Safi move?', ('Last Thursday', 2)),
    q('intention', 'Which city does Safi want to visit?', ('Rabat', 3)),
    q('reason', 'Why did Safi move?', U),
])

design('A companion with a possessive', ['named kinship', 'pronoun modifier', 'no destination for pet'], [
    'Maren owns a brown cat named Klee.',
    'Maren works in Mainz.',
    'Maren moved from Bonn to Kassel.',
    ("Klee moved with Maren's sister to Ulm.", 'Klee moved with her sister to Ulm.',
     "Klee moved with Maren's sister."),
], [
    q('movement', 'Where does Klee live now?', ('Ulm', 4), c=U),
    q('movement', 'Where did Maren move to?', ('Kassel', 3)),
    q('movement', 'Where did Maren live before?', ('Bonn', 3)),
    q('ownership', 'Who owns Klee?', ('Maren', 1)),
    q('nested', 'Where does the person who owns Klee work?', ('Mainz', 1, 2)),
])

design('Evidence for a motive', ['first reason', 'different reason', 'unstated reason'], [
    'Tarik trusts Clio.',
    ('Last Monday, Clio moved from Graz to Linz because she started a new job.',
     'Last Monday, Clio moved from Graz to Linz because she needed more space.',
     'Last Monday, Clio moved from Graz to Linz.'),
    'Clio visited Brno.',
    'Tarik moved from Essen to Bremen.',
], [
    q('reason', 'Why did Clio move?', ('she started a new job', 2), ('she needed more space', 2), U),
    q('time', 'When did Clio move?', ('Last Monday', 2)),
    q('nested', 'Where does the person Tarik trusts live?', ('Linz', 1, 2)),
    q('reason', 'Why did Tarik move?', U),
    q('movement', 'Where did Tarik live before?', ('Essen', 4)),
])

design('Home under a possible move', ['confirmed', 'possible', 'denied'], [
    'Sora lives in Kobe.',
    'Sora works in Kyoto.',
    ('Sora moved from Kobe to Sendai.', 'Sora might move to Sendai.', 'Sora did not move to Sendai.'),
    'Renji visited Sendai.',
], [
    q('movement', 'Where does Sora live now?', ('Sendai', 3), ('Kobe', 1), ('Kobe', 1)),
    q('direct', 'Where does Sora work?', ('Kyoto', 2)),
    q('movement', 'Where did Sora move to?', ('Sendai', 3), U, U),
    q('intention', 'Where does Sora want to visit?', U),
    q('direct', 'Where did Renji visit?', ('Sendai', 4)),
])

design('One place in three modalities', ['intended visit', 'past visit', 'tentative move'], [
    'Amira lives in Tunis.',
    ('Amira hopes to visit Cadiz.', 'Amira visited Cadiz.', 'Amira might move to Cadiz.'),
    'Amira works in Bizerte.',
    'Leo lives in Cadiz.',
], [
    q('intention', 'Where does Amira want to visit?', ('Cadiz', 2), U, U),
    q('direct', 'Which city did Amira visit?', U, ('Cadiz', 2)),
    q('intention', 'Where might Amira move?', U, c=('Cadiz', 2)),
    q('direct', 'Where does Amira live?', ('Tunis', 1)),
    q('direct', 'Where does Leo live?', ('Cadiz', 4)),
])

design('Correction and competing locations', ['corrected residence', 'corrected other person', 'past trip'], [
    'Pavel lives in Split.',
    'Alya lives in Mostar.',
    'Pavel works in Dubrovnik.',
    ('Correction, Pavel lives in Zadar.', 'Correction, Alya lives in Zadar.', 'Pavel visited Zadar.'),
    'Alya trusts Pavel.',
], [
    q('temporal', 'Where does Pavel live?', ('Zadar', 4), ('Split', 1), ('Split', 1)),
    q('followup', 'And what about Alya?', ('Mostar', 2), ('Zadar', 4)),
    q('nested', 'Where does the person Alya trusts work?', ('Dubrovnik', 3, 5)),
    q('direct', 'Which city did Pavel visit?', U, c=('Zadar', 4)),
    q('inverse', 'Who trusts Pavel?', ('Alya', 5)),
])

design('Intent at the end of a relationship', ['intended visit', 'rephrased intention', 'past visit'], [
    'Moa follows Idris.',
    'Idris lives in Mérida.',
    'Idris helps Bari.',
    'Bari wants to visit Arequipa.',
    ('Idris wants to visit Cusco.', 'Idris hopes to visit Cusco.', 'Idris visited Cusco.'),
    'Moa works in Callao.',
], [
    q('nested', 'What city does the person Moa follows want to visit?', ('Cusco', 1, 5), c=U),
    q('nested', 'Where does the person Moa follows live?', ('Mérida', 1, 2)),
    q('direct', 'Who does Idris help?', ('Bari', 3)),
    q('followup', 'And where do they want to visit?', ('Arequipa', 3, 4)),
    q('intention', 'Where does Moa want to visit?', U),
])

design('Travel evidence at a distance', ['together', 'left behind', 'explicit denial'], [
    'Zelda owns a black cat named Lumen.',
    'Zelda works in Bruges.',
    'Kato trusts Zelda.',
    'Zelda moved from Leuven to Namur because she needed a garden.',
    'Kato works in Antwerp.',
    'Omar lives in Liège.',
    'Kato follows Omar.',
    'Omar visited Namur.',
    ('Lumen accompanied Zelda.', 'Lumen stayed in Leuven.', 'Lumen did not travel with Zelda.'),
    'Kato hopes to visit Leuven.',
    'Omar helps Kato.',
], [
    q('direct', 'Who does Kato trust?', ('Zelda', 3)),
    q('followup', 'Why did she move?', ('she needed a garden', 3, 4)),
    q('movement', 'Where is Lumen now?', ('Namur', 4, 9), ('Leuven', 9), U),
    q('nested', 'Where does the person Kato follows live?', ('Liège', 6, 7)),
    q('intention', 'Where does Kato want to visit?', ('Leuven', 10)),
])


def encode(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf8')


if __name__ == '__main__':
    for name, data in [('panel', panel), ('designs', designs)]:
        blob = encode(data)
        (HERE / f'{name}.json').write_bytes(blob)
        print(f'{name}.json', len(data), sha256(blob).hexdigest())
