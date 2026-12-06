#!/usr/bin/env python3
"""
Ogard Simulator - naming of peoples (simulator-only, applied by the importer; idempotent).

Atlanteans: their isles came from Earth with them (Atlantean Tempest). Their names are Ancient
Greek (romanised with k, -os, -on): personal names, the Atlantean kings of Plato's Kritias
(Atlas, Gadeiros, Ampheres, Euaimon, Mneseus, Autochthon, Elasippos, Mestor, Azaes, Diaprepes,
and Kleito, their mother) and clan names in -idai, like the old Greek houses.

Fireseed is the volcano, not a realm (Lore Bible): the CK3 duchy around it is named after its
next seat, Drarkeigard, so no realm is ever called Fireseed.

Places renamed by the author: Muiruaria (the CK3 name of the island) is Bone Island, and the seas
around it take its name.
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


RENAME = {'Muiruaria': 'Bone Island'}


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
    for t in data['titles']:
        if t['k'] == 'd_fireseed' and t.get('n') == 'Fireseed':
            t['n'], t['cap'] = 'Drarkeigard', 'c_drarkeigard'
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
    print(f'names: Atlantean names are Ancient Greek ({len(ATLANTEAN_MALE)} m, {len(ATLANTEAN_FEMALE)} f, {len(ATLANTEAN_DYN)} houses; {n} characters renamed)')


if __name__ == '__main__':
    apply_names(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'))
