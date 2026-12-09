#!/usr/bin/env python3
"""
Ogard Simulator - naming of peoples (simulator-only, applied by the importer; idempotent).

Atlanteans: their isles came from Earth with them (Atlantean Tempest). Their names are Ancient
Greek (romanised with k, -os, -on): personal names, the Atlantean kings of Plato's Kritias
(Atlas, Gadeiros, Ampheres, Euaimon, Mneseus, Autochthon, Elasippos, Mestor, Azaes, Diaprepes,
and Kleito, their mother) and clan names in -idai, like the old Greek houses.

Fireseed is the volcano, not a realm (Lore Bible): the CK3 duchy around it is named after its
next seat, Drarkeigard, so no realm is ever called Fireseed.

Atlantis: the place names of the Atlantean Isles are Ancient Greek too. The nine lands of the kingdom take the names
of the kings of Kritias who shared the island (Atlas's own land is the capital's), the towns Greek names of the sea,
its gods and creatures; the waters around them are Bythos (deep), Hermata (reefs), Chasma (trench), Abyssos and
Brachea (shoals) of the nearest town.

Places renamed by the author: Muiruaria (the CK3 name of the island) is Bone Island, and the seas
around it take its name; Galaspire and Taphid (now Bluttadya's) have Myndorian names, Zenyss and Sethaur.
"""
import json, os, sys

ATLANTEAN_MALE = [
    'Agathon', 'Aischylos', 'Alexandros', 'Alkaios', 'Alkibiades', 'Alkmaion', 'Ampheres', 'Anaxagoras', 'Anaximandros',
    'Andronikos', 'Antiphon', 'Anytos', 'Archelaos', 'Archidamos', 'Archytas', 'Aristarchos', 'Aristeides', 'Aristippos',
    'Aristokles', 'Arkesilaos', 'Atlas', 'Autochthon', 'Azaes', 'Charmides', 'Damon', 'Demetrios', 'Demokritos',
    'Demosthenes', 'Diaprepes', 'Diodoros', 'Diogenes', 'Dion', 'Dionysios', 'Drakon', 'Elasippos', 'Empedokles',
    'Euagoras', 'Euaimon', 'Eudoxos', 'Eukleides', 'Eumelos', 'Eumenes', 'Euthydemos', 'Gadeiros', 'Glaukon', 'Gorgias',
    'Hekataios', 'Hermias', 'Hermippos', 'Hermogenes', 'Hermokrates', 'Hieron', 'Hipparchos', 'Hippias', 'Hippokrates',
    'Iason', 'Isokrates', 'Kallias', 'Kallikrates', 'Kephalos', 'Kimon', 'Kleisthenes', 'Kleoboulos', 'Kleon', 'Krates',
    'Kritias', 'Kritoboulos', 'Ktesiphon', 'Leonidas', 'Lykourgos', 'Lysandros', 'Lysias', 'Lysimachos', 'Melanthios',
    'Menon', 'Mestor', 'Meton', 'Miltiades', 'Mneseus', 'Nearchos', 'Nikias', 'Nikomachos', 'Pausanias', 'Perikles',
    'Phaidon', 'Phaidros', 'Pheidias', 'Philolaos', 'Philon', 'Phokion', 'Pindaros', 'Polemarchos', 'Polykrates',
    'Praxiteles', 'Protagoras', 'Ptolemaios', 'Pytheas', 'Simonides', 'Solon', 'Speusippos', 'Stesichoros', 'Thales',
    'Theaitetos', 'Themistokles', 'Theodoros', 'Theophrastos', 'Thoukydides', 'Timaios', 'Timoleon', 'Xanthippos',
    'Xenophon', 'Zenon',
]
ATLANTEAN_FEMALE = [
    'Agariste', 'Agathe', 'Aglaia', 'Alkestis', 'Anthousa', 'Archippe', 'Arete', 'Arsinoe', 'Aspasia', 'Axiothea',
    'Berenike', 'Chloe', 'Chryseis', 'Damo', 'Demetria', 'Eirene', 'Elpinike', 'Erinna', 'Euanthe', 'Eurydike', 'Glykera',
    'Gorgo', 'Hagnodike', 'Harmonia', 'Hedyle', 'Hermione', 'Hipparchia', 'Hipparete', 'Iphis', 'Kallirhoe', 'Kallisto',
    'Kleito', 'Kleoboulina', 'Kleopatra', 'Korinna', 'Kratesipolis', 'Kyniska', 'Lais', 'Lampito', 'Laodike', 'Leaina',
    'Leontion', 'Leukippe', 'Lysistrate', 'Melantho', 'Melissa', 'Melite', 'Myrrhine', 'Myrtis', 'Nausikaa', 'Nikaia',
    'Nikarete', 'Nikesipolis', 'Olympias', 'Pamphile', 'Periktione', 'Phainarete', 'Phila', 'Philinna', 'Phryne',
    'Praxilla', 'Pythias', 'Rhodope', 'Sappho', 'Stratonike', 'Telesilla', 'Thais', 'Thargelia', 'Theano', 'Theodora',
    'Theodote', 'Thessalonike', 'Timaia', 'Timandra', 'Timo', 'Xanthippe',
]
# houses: clan names in -idai (from founders and from the sea, the isles and the craft of the Atlanteans)
ATLANTEAN_DYN = [
    'Alkmaionidai', 'Ampheridai', 'Atlantidai', 'Autochthonidai', 'Azaidai', 'Bakchiadai', 'Battiadai', 'Bythidai',
    'Deinomenidai', 'Diaprepidai', 'Elasippidai', 'Emmenidai', 'Euaimonidai', 'Eumelidai', 'Eumolpidai', 'Euneidai',
    'Gadeiridai', 'Glaukidai', 'Halikidai', 'Kleitidai', 'Kodridai', 'Kymatidai', 'Kypselidai', 'Limenidai',
    'Lykomidai', 'Medontidai', 'Mestoridai', 'Mnesidai', 'Nautidai', 'Neleidai', 'Nesiotidai', 'Pelagidai',
    'Penthilidai', 'Philaidai', 'Phytalidai', 'Pontidai', 'Praxiergidai', 'Technidai', 'Thalassidai', 'Thaulonidai',
]


# territories (by key) outside the Ashen Peaks with Myndorian names; the Myndor duchies Ingyss and Myndath keep theirs. Names follow the pattern of the people of the land (owner, 2026-12-09)
COUNTY_RENAME = {'c_zeyss_yngyss': 'Luxys', 'c_myndanad': 'Sulandor', 'c_myndath': 'Caelshore', 'c_ingyss': 'Rothid', 'c_scaucrypt': 'Ilaespire'}
RENAME = {'Muiruaria': 'Bone Island', 'Galaspire': 'Zenyss', 'Taphid': 'Sethaur'}   # Galaspire and Taphid: Myndorian names (they are Bluttadya's land now)


ATL_DUCHY = {'d_limnodome': 'Atlanteia', 'd_pontos': 'Gadeira', 'd_posos': 'Ampheria', 'd_thalidome': 'Euaimonia',
             'd_kerpolis': 'Mnesea', 'd_kereos': 'Autochthonia', 'd_posea': 'Elasippeia', 'd_pontea': 'Mestoria',
             'd_nesadome': 'Azaeia', 'd_sea_atlantean_isles': 'Bythos Atlantidos'}
ATL_COUNTY = {'c_limnodome': 'Poseidonia', 'c_techos': 'Kyanea', 'c_thalidome': 'Thalassia', 'c_posapolis': 'Glaukeia',
              'c_posreef': 'Korallion', 'c_posos': 'Hippokampeia', 'c_limnipolis': 'Limnaia', 'c_hyodipolis': 'Hydreia',
              'c_posea': 'Pelagia', 'c_nesygate': 'Nesiotis', 'c_thalpolis': 'Halia', 'c_atlanosepolis': 'Okeanis',
              'c_posodopolis': 'Triteia', 'c_pontos': 'Pontike', 'c_hyirereef': 'Kleitonesos', 'c_hyynidome': 'Naopolis',
              'c_pontgate': 'Limenia', 'c_techodome': 'Technaia', 'c_kereos': 'Akte', 'c_posdome': 'Nereis',
              'c_thalylos': 'Thetideia', 'c_techepolis': 'Pharos', 'c_kerpolis': 'Chrysopolis', 'c_kerigate': 'Argyrolimen',
              'c_nesreef': 'Ostrakia', 'c_posinapolis': 'Delphinion', 'c_atlanoreef': 'Leukonesos', 'c_hyois': 'Proteia',
              'c_pontea': 'Tethyopolis', 'c_hyadea': 'Hyadeia', 'c_posoea': 'Amphitriteia', 'c_kerea': 'Galateia',
              'c_nesadome': 'Diaprepeia', 'c_keris': 'Kymothoe', 'c_limnpolis': 'Halkyone'}
ATL_WATER = {'Deep': 'Bythos', 'Reefs': 'Hermata', 'Trench': 'Chasma', 'Abyss': 'Abyssos', 'Shoals': 'Brachea'}


def greek_genitive(n):
    for a, b in (('polis', 'poleos'), ('limen', 'limenos'), ('is', 'idos'), ('os', 'ou'), ('on', 'ou'), ('a', 'as'), ('e', 'es')):
        if n.endswith(a):
            return n[:-len(a)] + b
    return n


def atlantis_places(data):
    tit = {t['k']: t for t in data['titles']}
    for k, n in list(ATL_DUCHY.items()) + list(ATL_COUNTY.items()):
        if k in tit: tit[k]['n'] = n
    land = []
    for c in data['counties']:
        if c['k'] in ATL_COUNTY:
            c['name'] = ATL_COUNTY[c['k']]; land.append(c)
    if not land:
        return 0
    used, n = set(), 0
    greek = set(ATL_WATER.values())
    for c in sorted((c for c in data['counties'] if c.get('under') and c.get('region') == 'og_region_atlantean_isles'), key=lambda c: c['k']):
        words = c['name'].split()
        kind = ATL_WATER.get(words[-1]) or (words[0] if words[0] in greek else None)
        if not kind:
            continue
        for o in sorted(land, key=lambda o: ((o['x'] - c['x']) ** 2 + (o['y'] - c['y']) ** 2, o['k'])):
            nm = kind + ' ' + greek_genitive(o['name'])
            if nm not in used:
                break
        used.add(nm); c['name'] = nm; n += 1
        if c['k'] in tit: tit[c['k']]['n'] = nm
    return n


def apply_names(out_dir):
    jp = os.path.join(out_dir, 'ogard_data.json')
    with open(jp, encoding='utf-8') as f:
        data = json.load(f)
    def rn(n):
        for a, b in RENAME.items():
            if n == a or (n or '').startswith(a + ' '):
                return b + n[len(a):]
        return n
    for c in data['counties']:
        c['name'] = rn(c['name'])
    for t in data['titles']:
        t['n'] = rn(t.get('n'))
    for c in data['counties']:
        if c['k'] in COUNTY_RENAME: c['name'] = COUNTY_RENAME[c['k']]
    for t in data['titles']:
        if t['k'] in COUNTY_RENAME: t['n'] = COUNTY_RENAME[t['k']]
    for t in data['titles']:
        if t['k'] == 'd_fireseed' and t.get('n') == 'Fireseed':
            t['n'], t['cap'] = 'Drarkeigard', 'c_drarkeigard'
    n_atl = atlantis_places(data)
    cu = data['cultures'].get('og_atlantean')
    if not cu:
        return
    old = set(cu.get('male', [])) | set(cu.get('female', []))
    cu['male'], cu['female'], cu['dyn'] = list(ATLANTEAN_MALE), list(ATLANTEAN_FEMALE), list(ATLANTEAN_DYN)
    # Atlanteans already in the data take Greek names too (deterministic)
    n = 0
    for ch in data.get('characters', []):
        if ch.get('culture') == 'og_atlantean' and ch.get('name') in old:
            lst = ATLANTEAN_FEMALE if ch.get('female') else ATLANTEAN_MALE
            ch['name'] = lst[sum(map(ord, str(ch.get('id')))) % len(lst)]
            n += 1
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f'names: Atlantean names are Ancient Greek ({len(ATLANTEAN_MALE)} m, {len(ATLANTEAN_FEMALE)} f, {len(ATLANTEAN_DYN)} houses; {n} characters renamed; {n_atl} Atlantean waters named in Greek)')


if __name__ == '__main__':
    apply_names(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'))
