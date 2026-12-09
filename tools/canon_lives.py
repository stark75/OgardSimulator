"""Builds the canonical lives of Alparos and Xyarrine for the simulator, from two CK3 saves of the mod:
- Alparos: save "Alparos" (4011-4085);
- Xyarrine: save "Emperor_Alparos_of_Three_Dragon" (all she did there is canon), but she takes the throne of Myndor
  when Alparos executes Rivundor (save "Alparos");
- their love stays secret (no marriage): that is how Myndor gains the desert routes;
- the CK3 pace is too quick: dates are stretched (K years for each CK3 year) from 11 AGT.
Prints the JS array to paste into engine.js (CANON_LIVES)."""
import json

K = 7.0
def agt(d):
    y, m, dd = (int(x) for x in d.split('.'))
    return (y - 4000) + (m - 1) / 12 + (dd - 1) / 365
def S(d):                     # stretched date from 11 AGT
    return round(11 + (agt(d) - 11) * K, 2)
ACC_EMP = agt('4037.10.13')   # Xyarrine's accession in the Emperor save
ACC = S('4070.10.21')         # ...and in the mixed canon: Rivundor's execution
def R(d):                     # her deeds as queen, relative to her accession
    return round(ACC + (agt(d) - ACC_EMP) * K, 2)

E = []
def ev(y, k, **a):
    a['y'] = y; a['k'] = k; E.append(a)

# ---------------- Alparos (save "Alparos")
ev(S('4011.1.1'), 'spawn', who='alparos', text='Alparos, a young high elf of Scáthur, sets out on an adventure without lands — the beginning of House White-Dragon.')
ev(S('4013.9.21'), 'take', who='alparos', title='c_calonar', text='Alparos conquers Calonar, at the gates of the desert, and is no longer a landless adventurer.')
ev(S('4014.6.19'), 'marry', a='alparos', b='oroastelle')
ev(S('4015.8.18'), 'take', who='alparos', title='d_oroaia', text='Alparos defeats Oroador and takes the duchy of Oroaia from him.')
for d, nm, fem, mo in [('4016.6.9', 'Montohild', 1, 'oroastelle'), ('4016.6.9', 'Alpunddor', 0, 'oroastelle'), ('4018.9.27', 'Passastir', 0, 'oroastelle'),
                       ('4019.10.22', 'Craonos', 0, 'oroastelle'), ('4025.12.16', 'Montomar', 0, 'scathana'), ('4027.7.20', 'Passoneth', 1, 'passenra'),
                       ('4027.7.20', 'Alpoe', 1, 'passenra'), ('4029.6.10', 'Orulan', 0, 'passenra'), ('4030.6.24', 'Craera', 1, 'scathana'),
                       ('4077.9.18', 'Passilar', 0, 'aislothea'), ('4078.3.7', 'Montendys', 1, 'passenra')]:
    ev(S(d), 'birth', name=nm, fem=fem, mother=mo, father='alparos')
ev(S('4023.10.17'), 'take', who='scathela', title='k_scathur', text='Scathela takes the throne of Scáthur at the head of a faction.')
ev(S('4037.9.25'), 'lovers', a='alparos', b='xyarrine', text='Alparos and Xyarrine, granddaughter of King Rivundor, become lovers — in secret. Through him, Myndor gains access to the desert routes.')
ev(S('4038.7.2'), 'birth', name='Umbraera', fem=1, mother='xyarrine', father='alparos', secret=1)
ev(S('4038.12.3'), 'note', who=['alparos', 'rivundor'], text='Alparos and King Rivundor of Myndor become rivals.')
ev(S('4049.10.25'), 'war', att='alparos', defTitle='k_scathur', result='att', dur=8, name='Alparos’s War for Scáthur', then=dict(k='take', who='sliabeia', title='k_scathur', text='Alparos overthrows Scathela and puts Sliabeia on the throne of Scáthur.'))
ev(S('4050.9.26'), 'note', who=['alparos', 'rivundor'], text='Alparos joins a war against King Rivundor of Myndor.')
ev(S('4063.6.14'), 'note', who=['alparos', 'rivundor'], text='Alparos once more joins the enemies of Rivundor.')
ev(S('4069.7.5'), 'note', who=['alparos', 'rivundor'], text='Alparos captures King Rivundor of Myndor, the oldest elf in Ogard, and tortures him.')
ev(S('4070.10.21'), 'execute', who='rivundor', by='alparos', heir='xyarrine', text='Alparos executes Rivundor the Old. His granddaughter Xyarrine rises to the throne of Myndor — ahead of her father, Draeven.')
ev(S('4071.7.12'), 'note', who=['alparos', 'xyarrine'], text='Alparos and Xyarrine become soulmates, always in secret.')
ev(S('4080.6.18'), 'create', who='alparos', title='d_alophid', alias='Free Alophid', text='Alparos founds the Duchy of Free Alophid.')
ev(S('4081.12.25'), 'murder', who='oroastelle', by='alparos', text='Oroastelle, wife of Alparos, disappears without a trace.')
ev(S('4082.6.9'), 'marry', a='alparos', b='aislothea')
ev(S('4082.7.7'), 'birth', name='Mynduimar', fem=0, mother='xyarrine', father='alparos', secret=1)
ev(S('4085.7.31'), 'free', who='alparos', text=None)

# ---------------- Xyarrine (save "Emperor"): personal life on the stretched calendar, deeds as queen after her accession
ev(S('4028.6.2'), 'marry', a='xyarrine', b='xyuirrus')
for d, nm, fem in [('4038.6.7', 'Draeven', 0), ('4047.2.22', 'Umbriyn', 1), ('4048.9.15', 'Nyaurrek', 0), ('4049.11.9', 'Ithyxar', 0),
                   ('4051.8.1', 'Xyarrine', 1), ('4052.12.24', 'Nyauwen', 1), ('4054.3.19', 'Umbraera', 1), ('4055.9.10', 'Ulayn', 1),
                   ('4057.2.2', 'Xyela', 1), ('4061.5.13', 'Umbraendyn', 0)]:
    ev(S(d), 'birth', name=nm, fem=fem, mother='xyarrine', father='@spouse', key=('heir' if nm == 'Nyauwen' else None))
ev(S('4058.3.28'), 'death', who='xyuirrus', cause='mysterious')
ev(S('4058.5.9'), 'marry', a='xyarrine', b='vaeth')
ev(S('4061.6.2'), 'death', who='vaeth', cause='mysterious')
ev(S('4061.6.18'), 'marry', a='xyarrine', b='mynduimar_old')
ev(S('4069.9.4'), 'death', who='mynduimar_old', cause='mysterious')
ev(S('4069.9.13'), 'marry', a='xyarrine', b='ingerin')
ev(S('4071.9.22'), 'death', who='ingerin', cause='mysterious')
ev(R('4040.4.15'), 'note', who=['nysserith', 'xyarrine'], text='Nysserith, Xyarrine’s aunt, rebels and claims the throne of Myndor.')
ev(R('4040.11.29'), 'note', who=['xyarrine', 'nysserith'], text='Xyarrine crushes Nysserith’s revolt and imprisons her, with Vaelor and Draeth.')
ev(R('4041.1.1'), 'war', att='@scathur', defWho='xyarrine', result='def', dur=5, name='Scáthur’s War against Myndor')
ev(R('4042.10.15'), 'note', who=['xyarrine'], text='Xyarrine orders Senirra executed.')
ev(R('4043.10.15'), 'execute', who='nysserith', by='xyarrine', text='Xyarrine executes her aunt Nysserith.')
ev(R('4054.12.25'), 'note', who=['draeven', 'xyarrine'], text='Draeven, Xyarrine’s father, rebels against the daughter who took his throne.')
ev(R('4055.10.15'), 'note', who=['xyarrine', 'draeven'], text='Xyarrine defeats her father and imprisons him.')
ev(R('4063.8.22'), 'note', who=['lya', 'xyarrine'], text='Lya, Xyarrine’s aunt, declares war on her.')
ev(R('4065.1.15'), 'note', who=['xyarrine', 'lya'], text='Xyarrine defeats Lya and imprisons her; she tortures her for months.')
ev(R('4066.10.15'), 'execute', who='lya', by='xyarrine', text='Xyarrine executes her aunt Lya.')
ev(R('4073.12.8'), 'war', att='xyarrine', defTitle='k_larethil', result='att', dur=15, name='Xyarrine’s War against Larethil')
ev(R('4074.9.24'), 'death', who='draeven', cause='accident', text='Draeven, Xyarrine’s father, dies falling from a mountain.')
ev(R('4081.6.17'), 'war', att='xyarrine', defTitle='d_ergbeacon', result='att', dur=7, name='Xyarrine’s War against Ergbeacon')
ev(R('4090.2.28'), 'note', who=['myrrhael', 'xyarrine'], text='Myrrhael, Xyarrine’s aunt, rises against her.')
ev(R('4091.11.10'), 'note', who=['xyarrine', 'myrrhael'], text='Xyarrine defeats Myrrhael and imprisons her.')
ev(R('4093.10.10'), 'death', who='xyarrine', cause='heart', heir='Nyauwen', text='Xyarrine, queen of Myndor, dies of a heart attack. She is succeeded by her daughter Nyauwen.')

E.sort(key=lambda e: e['y'])
# how long each canonical character must live (until the last scripted event that needs them)
until = {}
for e in E:
    for k in ('who', 'a', 'b', 'by', 'mother', 'att', 'defWho'):
        v = e.get(k)
        for x in (v if isinstance(v, list) else [v]):
            if isinstance(x, str) and not x.startswith('@'):
                until[x] = max(until.get(x, 0), e['y'])
print('const CANON_LIVES = ' + json.dumps(E, ensure_ascii=False) + ';')
print('const CANON_UNTIL = ' + json.dumps(until, ensure_ascii=False) + ';')
