/* Ogard Simulator — simulation engine v2 (no DOM).
   Mixed populations (race and culture are independent), varied governments, unowned land,
   guaranteed canon events on seeded dates, patient AI with real consequences for betrayal. */
(function (root) {
'use strict';

// ================================================================== constants
const MONTHS = 7;
const MONTH_NAMES = ['Firanza', '2.º mês', '3.º mês', '4.º mês', '5.º mês', '6.º mês', '7.º mês'];
const DOZEN = ['Artdey', 'Meradey', 'Bawdey', 'Todedey', 'Draodey', 'Sibbidey', 'Lanedey', 'Uddedey', 'Lufedey', 'Aedey', 'Dundey', 'Spaysedey'];
const TIER = { c: 1, d: 2, k: 3, e: 4 };
const TIER_PT = { c: 'Território', d: 'Ducado', k: 'Reino', e: 'Império' };
const RULER_PT = { c: ['Senhor', 'Senhora'], d: ['Duque', 'Duquesa'], k: ['Rei', 'Rainha'], e: ['Imperador', 'Imperatriz'] };
const ELVES = new Set(['high_elf', 'wood_elf', 'dark_elf', 'sea_elf', 'fhuartyrian_elf', 'shadow_elf']);
const HUMANLIKE = new Set(['human', 'grey_heraclid', 'half_elf', 'atlantean', 'wingedfolk', 'merfolk']);
const STATS = ['diplomacy', 'martial', 'stewardship', 'intrigue', 'learning', 'prowess'];
const STAT_PT = ['Diplomacia', 'Marcialidade', 'Administração', 'Intriga', 'Erudição', 'Proeza'];
const PERSONALITY = [['ambitious', 'content'], ['brave', 'craven'], ['wrathful', 'calm'], ['just', 'arbitrary'],
  ['greedy', 'generous'], ['diligent', 'lazy'], ['zealous', 'cynical'], ['honest', 'deceitful'],
  ['gregarious', 'shy'], ['paranoid', 'trusting'], ['arrogant', 'humble'], ['patient', 'impatient']];
const TRAIT_PT = {
  ambitious: 'Ambicioso', content: 'Satisfeito', brave: 'Corajoso', craven: 'Cobarde', wrathful: 'Irado', calm: 'Calmo',
  just: 'Justo', arbitrary: 'Arbitrário', greedy: 'Ganancioso', generous: 'Generoso', diligent: 'Diligente', lazy: 'Preguiçoso',
  zealous: 'Zeloso', cynical: 'Cínico', honest: 'Honesto', deceitful: 'Falso', gregarious: 'Sociável', shy: 'Tímido',
  paranoid: 'Paranoico', trusting: 'Confiante', arrogant: 'Arrogante', humble: 'Humilde', patient: 'Paciente', impatient: 'Impaciente',
  vengeful: 'Vingativo', forgiving: 'Clemente', stubborn: 'Teimoso', fickle: 'Volúvel', compassionate: 'Compassivo', callous: 'Insensível',
  sadistic: 'Sádico', lustful: 'Luxurioso', chaste: 'Casto', gluttonous: 'Glutão', temperate: 'Moderado', eccentric: 'Excêntrico',
  vampiric: 'Vampírico', perjurer: 'Perjuro', kinslayer: 'Fratricida', rebel: 'Rebelde',
};
const AGGR = { ambitious: 0.5, wrathful: 0.3, brave: 0.2, arrogant: 0.2, impatient: 0.15, craven: -0.3, content: -0.5, calm: -0.2, patient: -0.15, humble: -0.1, generous: -0.05 };
const HONOR = { honest: 20, just: 15, content: 8, patient: 10, calm: 5, humble: 5, generous: 4, trusting: 4,
  deceitful: -25, arbitrary: -15, ambitious: -10, wrathful: -8, impatient: -8, greedy: -6, paranoid: -4, perjurer: -30 };
const TERRAIN_CAP = { farmlands: 1.45, plains: 1.2, oasis: 1.3, floodplains: 1.4, hills: 0.95, forest: 0.85, jungle: 0.8, wetlands: 0.7,
  taiga: 0.6, steppe: 0.65, drylands: 0.6, mountains: 0.55, desert_mountains: 0.35, desert: 0.35,
  reef: 0.9, kelp: 0.85, deep: 0.5 };
const TERRAIN_PT = { farmlands: 'Terras de cultivo', plains: 'Planícies', oasis: 'Oásis', floodplains: 'Várzea', hills: 'Colinas',
  forest: 'Floresta', jungle: 'Selva', wetlands: 'Pântano', taiga: 'Taiga', steppe: 'Estepe', drylands: 'Terras secas',
  mountains: 'Montanhas', desert_mountains: 'Montanhas desérticas', desert: 'Deserto',
  reef: 'Recifes (subaquático)', kelp: 'Florestas de algas (subaquático)', deep: 'Fossas (subaquático)' };
// altitude: how much each people likes (+) or dislikes (-) the heights, applied above ~45% of the range
const ALT_PREF = { dwarf: 0.3, giant: 0.25, half_giant: 0.1, wingedfolk: 0.4, dark_elf: 0.15, shadow_elf: 0.1, vampire: 0.1, orc: 0.1, goblin: 0.1, hobgoblin: 0.1,
  bugbear: 0.1, gnome: 0.05, fhuarve: 0, minotaur: 0, halfling: -0.4, centaur: -0.4, merfolk: -0.5, sea_elf: -0.4, atlantean: -0.5, lizardfolk: -0.4, mudglider: -0.5 };
const altPref = r => (ALT_PREF[r] != null ? ALT_PREF[r] : -0.25);
const ALT_NAME = a => a == null ? '—' : a >= 0.99 ? 'nas nuvens' : a >= 0.75 ? 'muito alta' : a >= 0.5 ? 'alta' : a >= 0.25 ? 'média' : 'baixa';
// underwater lands: only amphibious peoples can live there
const UNDER_HAB = { reef: 1.3, kelp: 1.2, deep: 0.85 };
const CB_PT = { dejure: 'Reivindicação de terras', claim: 'Reivindicação dinástica', holy: 'Guerra santa', conquest: 'Conquista',
  independence: 'Guerra de independência', invasion: 'Invasão', coalition: 'Guerra da coligação', historic: 'Guerra histórica' };
const AGES = [
  { from: -1e9, name: 'Age of Cataclysm' },
  { from: 1, name: 'Age of Reckoning' },
  { from: 5001, name: 'Age of Renewal' },
  { from: 5304, name: 'Age of Now' },
];
const END_YEAR = 5001;
// canonical lives from the CK3 saves (tools/canon_lives.py): Alparos (save "Alparos") and Xyarrine (save "Emperor"), stretched in time
const CANON_LIVES = [{"who": "alparos", "text": "Alparos, um jovem alto-elfo de Scáthur, parte à aventura sem terras — o início da Casa White-Dragon.", "y": 11.0, "k": "spawn"}, {"who": "alparos", "title": "c_calonar", "text": "Alparos conquista Calonar, às portas do deserto, e deixa de ser um aventureiro sem terra.", "y": 30.05, "k": "take"}, {"a": "alparos", "b": "oroastelle", "y": 35.26, "k": "marry"}, {"who": "alparos", "title": "d_oroaia", "text": "Alparos vence Oroador e toma-lhe o ducado de Oroaia.", "y": 43.41, "k": "take"}, {"name": "Montohild", "fem": 1, "mother": "oroastelle", "father": "alparos", "y": 49.07, "k": "birth"}, {"name": "Alpunddor", "fem": 0, "mother": "oroastelle", "father": "alparos", "y": 49.07, "k": "birth"}, {"name": "Passastir", "fem": 0, "mother": "oroastelle", "father": "alparos", "y": 65.17, "k": "birth"}, {"name": "Craonos", "fem": 0, "mother": "oroastelle", "father": "alparos", "y": 72.65, "k": "birth"}, {"who": "scathela", "title": "k_scathur", "text": "Scathela toma o trono de Scáthur à frente de uma fação.", "y": 100.56, "k": "take"}, {"name": "Montomar", "fem": 0, "mother": "scathana", "father": "alparos", "y": 115.7, "k": "birth"}, {"name": "Passoneth", "fem": 1, "mother": "passenra", "father": "alparos", "y": 126.86, "k": "birth"}, {"name": "Alpoe", "fem": 1, "mother": "passenra", "father": "alparos", "y": 126.86, "k": "birth"}, {"a": "xyarrine", "b": "xyuirrus", "y": 132.94, "k": "marry"}, {"name": "Orulan", "fem": 0, "mother": "passenra", "father": "alparos", "y": 140.09, "k": "birth"}, {"name": "Craera", "fem": 1, "mother": "scathana", "father": "alparos", "y": 147.36, "k": "birth"}, {"a": "alparos", "b": "xyarrine", "text": "Alparos e Xyarrine, neta do rei Rivundor, tornam-se amantes — em segredo. Através dele, Myndor ganha acesso às rotas do deserto.", "y": 198.13, "k": "lovers"}, {"name": "Draeven", "fem": 0, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 203.03, "k": "birth"}, {"name": "Umbraera", "fem": 1, "mother": "xyarrine", "father": "alparos", "secret": 1, "y": 203.52, "k": "birth"}, {"who": ["alparos", "rivundor"], "text": "Alparos e o rei Rivundor de Myndor tornam-se rivais.", "y": 206.46, "k": "note"}, {"name": "Umbriyn", "fem": 1, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 263.99, "k": "birth"}, {"name": "Nyaurrek", "fem": 0, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 274.94, "k": "birth"}, {"att": "alparos", "defTitle": "k_scathur", "result": "att", "dur": 8, "name": "Guerra de Alparos por Scáthur", "then": {"k": "take", "who": "sliabeia", "title": "k_scathur", "text": "Alparos derruba Scathela e põe Sliabeia no trono de Scáthur."}, "y": 282.71, "k": "war"}, {"name": "Ithyxar", "fem": 0, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 282.99, "k": "birth"}, {"who": ["alparos", "rivundor"], "text": "Alparos junta-se a uma guerra contra o rei Rivundor de Myndor.", "y": 289.15, "k": "note"}, {"name": "Xyarrine", "fem": 1, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 295.08, "k": "birth"}, {"name": "Nyauwen", "fem": 1, "mother": "xyarrine", "father": "@spouse", "key": "heir", "y": 304.86, "k": "birth"}, {"name": "Umbraera", "fem": 1, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 313.51, "k": "birth"}, {"name": "Ulayn", "fem": 1, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 323.84, "k": "birth"}, {"name": "Xyela", "fem": 1, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 333.6, "k": "birth"}, {"who": "xyuirrus", "cause": "mysterious", "y": 341.68, "k": "death"}, {"a": "xyarrine", "b": "vaeth", "y": 342.49, "k": "marry"}, {"name": "Umbraendyn", "fem": 0, "mother": "xyarrine", "father": "@spouse", "key": null, "y": 363.56, "k": "birth"}, {"who": "vaeth", "cause": "mysterious", "y": 363.94, "k": "death"}, {"a": "xyarrine", "b": "mynduimar_old", "y": 364.24, "k": "marry"}, {"who": ["alparos", "rivundor"], "text": "Alparos volta a juntar-se aos inimigos de Rivundor.", "y": 378.17, "k": "note"}, {"who": ["alparos", "rivundor"], "text": "Alparos captura o rei Rivundor de Myndor, o elfo mais velho de Ogard, e tortura-o.", "y": 420.58, "k": "note"}, {"who": "mynduimar_old", "cause": "mysterious", "y": 421.72, "k": "death"}, {"a": "xyarrine", "b": "ingerin", "y": 421.9, "k": "marry"}, {"who": "rivundor", "by": "alparos", "heir": "xyarrine", "text": "Alparos executa Rivundor, o Velho. A sua neta Xyarrine sobe ao trono de Myndor — passando à frente do pai, Draeven.", "y": 429.63, "k": "execute"}, {"who": ["alparos", "xyarrine"], "text": "Alparos e Xyarrine tornam-se almas gémeas, sempre em segredo.", "y": 434.71, "k": "note"}, {"who": "ingerin", "cause": "mysterious", "y": 436.07, "k": "death"}, {"who": ["nysserith", "xyarrine"], "text": "Nysserith, tia de Xyarrine, revolta-se e reclama o trono de Myndor.", "y": 447.17, "k": "note"}, {"who": ["xyarrine", "nysserith"], "text": "Xyarrine esmaga a revolta de Nysserith e aprisiona-a, com Vaelor e Draeth.", "y": 451.52, "k": "note"}, {"att": "@scathur", "defWho": "xyarrine", "result": "def", "dur": 5, "name": "Guerra de Scáthur contra Myndor", "y": 452.15, "k": "war"}, {"who": ["xyarrine"], "text": "Xyarrine manda executar Senirra.", "y": 464.67, "k": "note"}, {"who": "nysserith", "by": "xyarrine", "text": "Xyarrine executa a tia Nysserith.", "y": 471.67, "k": "execute"}, {"name": "Passilar", "fem": 0, "mother": "aislothea", "father": "alparos", "y": 477.99, "k": "birth"}, {"name": "Montendys", "fem": 1, "mother": "passenra", "father": "alparos", "y": 481.28, "k": "birth"}, {"who": "alparos", "title": "d_alophid", "alias": "Free Alophid", "text": "Alparos funda o Ducado de Free Alophid.", "y": 497.24, "k": "create"}, {"who": "oroastelle", "by": "alparos", "text": "Oroastelle, mulher de Alparos, desaparece sem deixar rasto.", "y": 507.88, "k": "murder"}, {"a": "alparos", "b": "aislothea", "y": 511.07, "k": "marry"}, {"name": "Mynduimar", "fem": 0, "mother": "xyarrine", "father": "alparos", "secret": 1, "y": 511.62, "k": "birth"}, {"who": "alparos", "text": null, "y": 533.08, "k": "free"}, {"who": ["draeven", "xyarrine"], "text": "Draeven, pai de Xyarrine, revolta-se contra a filha que lhe tirou o trono.", "y": 550.03, "k": "note"}, {"who": ["xyarrine", "draeven"], "text": "Xyarrine derrota o pai e aprisiona-o.", "y": 555.67, "k": "note"}, {"who": ["lya", "xyarrine"], "text": "Lya, tia de Xyarrine, declara-lhe guerra.", "y": 610.64, "k": "note"}, {"who": ["xyarrine", "lya"], "text": "Xyarrine vence Lya e aprisiona-a; tortura-a durante meses.", "y": 620.42, "k": "note"}, {"who": "lya", "by": "xyarrine", "text": "Xyarrine executa a tia Lya.", "y": 632.67, "k": "execute"}, {"att": "xyarrine", "defTitle": "k_larethil", "result": "att", "dur": 15, "name": "Guerra de Xyarrine contra Larethil", "y": 682.7, "k": "war"}, {"who": "draeven", "cause": "accident", "text": "Draeven, pai de Xyarrine, morre ao cair de uma montanha.", "y": 688.26, "k": "death"}, {"att": "xyarrine", "defTitle": "d_ergbeacon", "result": "att", "dur": 7, "name": "Guerra de Xyarrine contra Ergbeacon", "y": 735.37, "k": "war"}, {"who": ["myrrhael", "xyarrine"], "text": "Myrrhael, tia de Xyarrine, levanta-se contra ela.", "y": 796.25, "k": "note"}, {"who": ["xyarrine", "myrrhael"], "text": "Xyarrine vence Myrrhael e aprisiona-a.", "y": 808.16, "k": "note"}, {"who": "xyarrine", "cause": "heart", "heir": "Nyauwen", "text": "Xyarrine, rainha de Myndor, morre de um ataque cardíaco. Sucede-lhe a filha Nyauwen.", "y": 821.57, "k": "death"}];
const CANON_UNTIL = {"alparos": 533.08, "oroastelle": 507.88, "scathela": 100.56, "scathana": 147.36, "passenra": 481.28, "xyarrine": 821.57, "xyuirrus": 341.68, "rivundor": 429.63, "vaeth": 363.94, "mynduimar_old": 421.72, "ingerin": 436.07, "nysserith": 471.67, "aislothea": 511.07, "draeven": 688.26, "lya": 632.67, "myrrhael": 808.16};   // the simulation stops when the Age of Renewal begins

// ------------------------------------------------------------------ races
// src: 'c' = Lore Bible (cânone), 'l' = lógico (não definido no cânone, escolhido por coerência)
// hab: terrain multipliers for how well a people lives there; coast/inland multiply coastal or inland counties.
const RACE_PROFILE = {
  human: { life: 68, sd: 13, adult: 16, fertEnd: 45, rate: 0.22, growth: 1.35, hab: { farmlands: 1.15, plains: 1.1, desert: 0.75, mountains: 0.8, desert_mountains: 0.7 }, mil: 1, src: 'l',
    notes: ['Trazidos da Terra pela Grande Tempestade, espalhados por várias regiões (cânone)', 'Variados, adaptáveis e rápidos a espalhar-se (cânone): crescem e migram mais depressa', 'Sem penalizações fortes em nenhum terreno'] },
  atlantean: { life: 90, sd: 14, adult: 16, fertEnd: 45, rate: 0.2, growth: 0.95, coast: 1.6, inland: 0.6, aquatic: true, naval: 1.6, econ: 1.25, mil: 1.05, src: 'l',
    notes: ['Respiram debaixo de água pela pele (cânone): vivem bem na costa e no mar', 'Nadadores, mergulhadores, navegadores e combatentes subaquáticos (cânone): forte em guerra naval', 'Engenharia avançada e comércio (cânone): +economia'] },
  grey_heraclid: { life: 300, sd: 30, adult: 18, fertEnd: 200, rate: 0.045, growth: 0.5, mil: 1.35, src: 'c',
    notes: ['Humanos de origem grega marcados pela Bênção da Tempestade (cânone)', 'Vivem cerca de 300 anos (cânone)', 'Altos, musculados e resistentes (cânone): +força militar'] },
  merfolk: { life: 120, sd: 18, adult: 18, fertEnd: 80, rate: 0.12, growth: 0.8, coast: 1.8, inland: 0.15, aquatic: true, naval: 1.7, mil: 1.05, src: 'l',
    notes: ['Linhagens humanas transformadas na Tempestade (cânone)', 'Ligados aos mares, reinos subaquáticos e poder naval (cânone)', 'Quase não vivem longe da água (lógico)'] },
  morphiccan: { life: 110, sd: 15, adult: 18, fertEnd: 70, rate: 0.12, growth: 0.8, mil: 0.95, spy: true, honor: 25, src: 'l',
    notes: ['Nascidos do caos da Grande Tempestade, mudam de forma (cânone)', 'Segredo, clãs e diplomacia; a traição é das ofensas mais graves (cânone): quase nunca traem', 'Perseguidos e escondidos até terem um refúgio (cânone)'] },
  orc: { life: 75, sd: 12, adult: 15, fertEnd: 50, rate: 0.24, growth: 1.2, hab: { mountains: 1.25, hills: 1.15 }, mil: 1.3, src: 'l',
    notes: ['Elfos distorcidos pela Grande Tempestade (cânone)', 'Clãs independentes, fortalezas de montanha, treino marcial (cânone)', 'Vida mais curta do que a élfica (lógico)'] },
  wingedfolk: { life: 70, sd: 12, adult: 16, fertEnd: 45, rate: 0.2, growth: 1.0, hab: { mountains: 1.25, hills: 1.15 }, flying: true, mil: 1.15, src: 'l',
    notes: ['Alterados na Tempestade, ligados a Aetherea (cânone)', 'Voo, visão aguçada, navegação aérea (cânone): o mar não os trava e podem colonizar os arquipélagos flutuantes', 'Quatro subespécies — Swifters, Darters, Soarers e Weavers (cânone; ainda não diferenciadas na simulação)', 'Vida de base humana (lógico)'] },
  vampire: { life: 0, sd: 0, adult: 18, fertEnd: 0, rate: 0, immortal: true, breeds: false, growth: 0, density: 0.05, mil: 1.5, src: 'l',
    notes: ['Criados por Myndor com artes proibidas e magia de sangue (cânone)', 'Novos vampiros nascem por mordida ou ritos de sangue, não por parto (cânone): não têm filhos, transformam herdeiros', 'Não envelhecem (lógico)'] },
  high_elf: { life: 1750, sd: 160, adult: 30, fertEnd: 1300, rate: 0.005, growth: 0.35, hab: { forest: 1.15 }, mil: 1.12, src: 'c',
    notes: ['Vivem cerca de 1 750 anos (cânone)', 'Exércitos disciplinados e arqueiros hábeis (cânone)', 'Saber arcano, cidades refinadas (cânone)'] },
  wood_elf: { life: 1750, sd: 160, adult: 30, fertEnd: 1300, rate: 0.005, growth: 0.35, hab: { forest: 1.55, jungle: 1.2, plains: 0.9, desert: 0.4 }, mil: 1.05, src: 'c',
    notes: ['Vivem cerca de 1 750 anos (cânone)', 'Cidades nas árvores, magia da natureza (cânone): florescem nas florestas'] },
  dark_elf: { life: 1750, sd: 160, adult: 30, fertEnd: 1300, rate: 0.005, growth: 0.35, hab: { mountains: 1.25, hills: 1.1 }, mil: 1.15, src: 'c',
    notes: ['Vivem cerca de 1 750 anos (cânone)', 'Altos elfos de Myndor transformados; conquista e domínio (cânone)'] },
  sea_elf: { life: 1750, sd: 160, adult: 30, fertEnd: 1300, rate: 0.005, growth: 0.35, coast: 1.5, inland: 0.6, aquatic: true, naval: 1.5, mil: 1.05, src: 'c',
    notes: ['Vivem cerca de 1 750 anos (cânone)', 'Respiram debaixo de água, dedos palmados (cânone)', 'Navegação, combate subaquático e comércio (cânone)'] },
  fhuartyrian_elf: { life: 1750, sd: 160, adult: 30, fertEnd: 1300, rate: 0.005, growth: 0.35, hab: { taiga: 1.6, forest: 1.3, desert: 0.3, drylands: 0.5 }, mil: 1.05, src: 'c',
    notes: ['Vivem cerca de 1 750 anos (cânone)', 'Florestas geladas, neve e vento; adaptados ao frio (cânone)'] },
  shadow_elf: { life: 1750, sd: 160, adult: 30, fertEnd: 1300, rate: 0.005, growth: 0.35, hab: { mountains: 1.2 }, mil: 1.15, spy: true, src: 'c',
    notes: ['Criados pelos Elfos Negros com artes de sombra (cânone)', 'Soldados, espiões e assassinos que se revoltaram (cânone)', 'Vida élfica (cânone)'] },
  half_elf: { life: 505, sd: 65, adult: 20, fertEnd: 380, rate: 0.03, growth: 0.7, mil: 1, src: 'l',
    notes: ['Ascendência mista com linhagem élfica (cânone)', 'Venerados em Grianua (cânone)', 'Vivem cerca de 500 anos (400–650), como no mod (lógico)'] },
  dwarf: { life: 350, sd: 40, adult: 40, fertEnd: 250, rate: 0.03, growth: 0.55, hab: { mountains: 1.9, hills: 1.45, desert_mountains: 1.2, plains: 0.75, farmlands: 0.75, wetlands: 0.4, jungle: 0.4 }, mil: 1.15, econ: 1.2, src: 'l',
    notes: ['Pedra, metal, minas, engenharia e cidades fortificadas (cânone): prosperam nas montanhas', 'Vida longa (lógico)'] },
  fhuarve: { life: 300, sd: 35, adult: 35, fertEnd: 220, rate: 0.035, growth: 0.6, coast: 1.35, hab: { forest: 1.35, taiga: 1.4, hills: 1.0, mountains: 0.8, desert: 0.5, desert_mountains: 0.5 }, naval: 1.3, mil: 1.1, src: 'c',
    notes: ['Fhuarf (plural Fhuarves): subespécie anã das florestas, vales e costas frias de Fhuartyr — não é um povo de montanha (cânone)', 'Vela, pesca, resistência (cânone): bons no mar, na floresta e no frio', 'Os anões é que preferem montanhas e colinas', 'Vida longa (lógico)'] },
  goblin: { life: 50, sd: 10, adult: 12, fertEnd: 40, rate: 0.32, growth: 1.6, hab: { mountains: 1.1, hills: 1.1 }, mil: 0.85, src: 'l',
    notes: ['Goblinoides de antigos ramos feéricos (cânone)', 'Pequenos, numerosos e rápidos a multiplicar-se (lógico)'] },
  hobgoblin: { life: 70, sd: 12, adult: 15, fertEnd: 45, rate: 0.24, growth: 1.2, mil: 1.2, src: 'l',
    notes: ['Goblinoides de antigos ramos feéricos (cânone)', 'Disciplinados em guerra (lógico)'] },
  bugbear: { life: 70, sd: 12, adult: 16, fertEnd: 45, rate: 0.2, growth: 1.05, hab: { mountains: 1.2, forest: 1.1 }, mil: 1.3, src: 'l',
    notes: ['Goblinoides fortes e resistentes; Korag é o seu reino (cânone)'] },
  faerie: { life: 700, sd: 90, adult: 25, fertEnd: 600, rate: 0.01, growth: 0.4, hab: { forest: 1.4, farmlands: 1.2 }, mil: 0.85, econ: 1.1, src: 'l',
    notes: ['Magia, música, jardins e hospitalidade (cânone)', 'Seres feéricos de vida longa (lógico)'] },
  gnome: { life: 400, sd: 50, adult: 40, fertEnd: 300, rate: 0.025, growth: 0.6, mil: 0.85, econ: 1.4, src: 'l',
    notes: ['Inventores, engenheiros e encantadores (cânone): +economia', 'Vida longa (lógico)'] },
  dryad: { life: 1500, sd: 150, adult: 50, fertEnd: 1200, rate: 0.004, growth: 0.3, hab: { forest: 2.0, jungle: 1.5 }, habDefault: 0.2, mil: 0.85, src: 'l',
    notes: ['Espíritos das árvores, ligados à floresta (cânone): quase só vivem em floresta', 'Vida muito longa (lógico)'] },
  nymph: { life: 800, sd: 100, adult: 30, fertEnd: 600, rate: 0.008, growth: 0.35, hab: { wetlands: 1.6, forest: 1.2, floodplains: 1.4 }, coast: 1.2, habDefault: 0.6, mil: 0.8, src: 'l',
    notes: ['Espíritos ligados à água viva (cânone)', 'Vida muito longa (lógico)'] },
  centaur: { life: 110, sd: 15, adult: 18, fertEnd: 60, rate: 0.16, growth: 0.95, hab: { plains: 1.5, steppe: 1.5, farmlands: 1.2, hills: 1.1, mountains: 0.4, wetlands: 0.5 }, mil: 1.3, src: 'l',
    notes: ['Força, velocidade, tiro com arco (cânone): +força militar', 'Guardiões da terra; preferem planícies (lógico)'] },
  wolfkin: { life: 90, sd: 14, adult: 16, fertEnd: 55, rate: 0.18, growth: 1.0, hab: { plains: 1.2, taiga: 1.2, forest: 1.2 }, mil: 1.25, foresight: true, src: 'l',
    notes: ['Assumem forma de lobo maior (cânone): +força militar', 'Presciência (cânone): raramente apanhados de surpresa', 'Tribos e clãs (cânone)'] },
  minotaur: { life: 110, sd: 15, adult: 18, fertEnd: 60, rate: 0.15, growth: 0.9, hab: { plains: 1.2, forest: 1.1 }, mil: 1.4, honor: 20, src: 'l',
    notes: ['Força, resistência e disciplina (cânone): +força militar', 'Honra, coragem e lealdade (cânone): raramente traem'] },
  lynxkin: { life: 80, sd: 12, adult: 16, fertEnd: 50, rate: 0.18, growth: 1.0, hab: { desert: 1.5, oasis: 1.4, drylands: 1.35, desert_mountains: 1.1, plains: 0.75, forest: 0.6 }, habDefault: 0.45, mil: 1.1, src: 'l',
    notes: ['Ágeis, rápidos, visão noturna (cânone)', 'Comunidades independentes sem pátria definida (cânone); vivem sobretudo nos desertos de Eshkabar'] },
  leonin: { life: 85, sd: 12, adult: 16, fertEnd: 50, rate: 0.17, growth: 1.0, hab: { plains: 1.3, steppe: 1.3, drylands: 1.1 }, mil: 1.25, src: 'l',
    notes: ['Humanoides leoninos, alguns das Terras Selvagens (cânone)'] },
  scorpionfolk: { life: 120, sd: 18, adult: 20, fertEnd: 80, rate: 0.12, growth: 0.85, hab: { desert: 2.6, drylands: 1.6, desert_mountains: 1.6, oasis: 1.3 }, habDefault: 0.5, mil: 1.3, honor: 20, src: 'l',
    notes: ['Ferrões e exosqueleto; resistência no deserto (cânone): prosperam no deserto', 'Honra e hierarquias estritas (cânone): raramente traem'] },
  serpentfolk: { life: 150, sd: 20, adult: 20, fertEnd: 100, rate: 0.1, growth: 0.8, hab: { jungle: 1.4, wetlands: 1.3, desert: 1.2 }, mil: 1.05, spy: true, src: 'l',
    notes: ['Povo do ramo bestial (cânone); origem e pátria por definir'] },
  lizardfolk: { life: 60, sd: 10, adult: 14, fertEnd: 40, rate: 0.24, growth: 1.1, hab: { wetlands: 2.0, jungle: 1.4, floodplains: 1.3 }, habDefault: 0.7, mil: 1.15, src: 'l',
    notes: ['Adaptados à vida no pântano (cânone)', 'Caçadores e armeiros (cânone)'] },
  mudglider: { life: 60, sd: 10, adult: 14, fertEnd: 40, rate: 0.24, growth: 1.0, hab: { wetlands: 1.8, floodplains: 1.4 }, coast: 1.2, habDefault: 0.6, nomadic: true, mil: 0.85, src: 'l',
    notes: ['Povo nómada de lodaçais e águas rasas (cânone)', 'Pescadores e barqueiros (cânone)'] },
  treefolk: { life: 1500, sd: 150, adult: 60, fertEnd: 1200, rate: 0.003, growth: 0.25, hab: { forest: 1.8, wetlands: 1.5, jungle: 1.5 }, habDefault: 0.3, mil: 1.3, src: 'l',
    notes: ['Ligados a árvores, plantas e raízes (cânone)', 'Vida muito longa e lenta (lógico)'] },
  halfling: { life: 150, sd: 20, adult: 22, fertEnd: 80, rate: 0.14, growth: 1.0, hab: { farmlands: 1.3, plains: 1.2, wetlands: 1.2 }, mil: 0.7, econ: 1.15, src: 'l',
    notes: ['Artesanato e técnica em Shalendra; nação de pântano em Mistmarsh (cânone)', 'Vida mais longa do que a humana (lógico)'] },
  giant: { life: 400, sd: 50, adult: 40, fertEnd: 250, rate: 0.012, growth: 0.3, density: 0.25, hab: { mountains: 1.7, hills: 1.2 }, mil: 2.4, nomadic: true, src: 'l',
    notes: ['Tribos de montanha, algumas nómadas (cânone)', 'Comunidades pequenas para não chamar a atenção (cânone): pouca população, muita força'] },
  half_giant: { life: 150, sd: 20, adult: 20, fertEnd: 100, rate: 0.1, growth: 0.8, hab: { mountains: 1.2, hills: 1.1 }, mil: 1.5, src: 'l',
    notes: ['Ascendência mista de gigantes (cânone)'] },
};
const RACE_DEFAULT = { life: 68, sd: 13, adult: 16, fertEnd: 45, rate: 0.2, growth: 1, density: 1, hab: {}, habDefault: 1, coast: 1, inland: 1, mil: 1, naval: 1, econ: 1, honor: 0, src: 'l', notes: [] };

// ------------------------------------------------------------------ governments
// succ: law (culture primogeniture/partition), primo, partition, strongest, elective, election, elder, sire
const GOV = {
  tribal: { maxSize: 10, name: 'Comunidades', desc: 'Grupos dispersos de sobreviventes e aldeias; sem estado formal.', prefix: 'Comunidade de', ruler: ['Chefe', 'Chefe'], succ: 'partition', vassals: false, aggr: 0.5, raid: true, revolt: 1.2, econ: 0.8, maxTier: 2, colonize: 1.3 },
  feudal: { name: 'Monarquia feudal', desc: 'Senhores e vassalos, como no CK3.', succ: 'law', vassals: true, aggr: 1, revolt: 1, econ: 1, maxTier: 4, colonize: 1 },
  imperial: { name: 'Império burocrático', desc: 'Administração central forte, menos revoltas, ambição expansionista.', succ: 'primo', vassals: true, aggr: 1.15, revolt: 0.6, econ: 1.2, maxTier: 4, demesne: 3, colonize: 1.1 },
  autocracy: { name: 'Autocracia', desc: 'Um soberano absoluto que exige obediência; agressiva e temida.', succ: 'primo', vassals: true, aggr: 1.45, revolt: 1.35, econ: 1, maxTier: 4, colonize: 0.9 },
  sanctuary: { name: 'Monarquia de santuário', desc: 'Monarquia hereditária com clãs e conselho; secreta e defensiva.', succ: 'primo', vassals: true, aggr: 0.35, revolt: 0.5, econ: 1.05, maxTier: 3, honor: 25, colonize: 0.7 },
  queendom: { name: 'Rainado', desc: 'Monarquia governada por uma rainha.', succ: 'law', gender: 'female', vassals: true, aggr: 0.9, revolt: 0.9, econ: 1, maxTier: 4, colonize: 1 },
  jarldom: { maxSize: 40, name: 'Jarlado', desc: 'Rei e jarls de clã; guerreiros e saqueadores marítimos.', prefix: 'Jarlado de', ruler: ['Jarl', 'Jarl'], succ: 'partition', vassals: true, aggr: 1.15, raid: true, revolt: 1.25, econ: 0.95, maxTier: 3, colonize: 1 },
  clan: { maxSize: 14, name: 'Clãs independentes', desc: 'Clãs com leis e rituais próprios, sem rei nem autoridade central.', prefix: 'Clã de', ruler: ['Chefe de clã', 'Chefe de clã'], succ: 'strongest', vassals: false, aggr: 1.1, raid: true, revolt: 1.4, econ: 0.85, maxTier: 2, colonize: 1 },
  khanate: { name: 'Canato', desc: 'Senhores de cavalos; o mais forte herda e o reino pode partir-se.', prefix: 'Canato de', ruler: ['Khan', 'Khatun'], succ: 'strongest', split: 0.35, vassals: true, aggr: 1.4, raid: true, revolt: 1.3, econ: 0.9, maxTier: 4, colonize: 1.2 },
  nomadic: { maxSize: 5, name: 'Tribos nómadas', desc: 'Grupos itinerantes; não fundam reinos.', prefix: 'Tribos de', ruler: ['Chefe', 'Chefe'], succ: 'strongest', vassals: false, aggr: 0.4, raid: true, revolt: 0.8, econ: 0.7, maxTier: 1, colonize: 0.2 },
  confederacy: { maxSize: 12, name: 'Confederação', desc: 'Membros independentes que nunca lutam entre si e se defendem em conjunto.', prefix: 'Confederado de', ruler: ['Chefe', 'Chefe'], succ: 'elder', vassals: false, aggr: 0.4, revolt: 0.6, econ: 1, maxTier: 2, league: true, colonize: 1 },
  republic: { name: 'República', desc: 'Cônsul eleito por mandatos; pacífica e próspera.', prefix: 'República de', ruler: ['Cônsul', 'Cônsul'], succ: 'election', term: 12, vassals: false, aggr: 0.35, revolt: 0.3, econ: 1.4, maxTier: 3, colonize: 1.1 },
  league: { name: 'Liga de cidades', desc: 'Autoridade repartida entre cidades, casas mercantis e conselhos.', prefix: 'Liga de', ruler: ['Magistrado', 'Magistrada'], succ: 'election', term: 8, vassals: false, aggr: 0.35, revolt: 0.4, econ: 1.6, maxTier: 3, colonize: 1 },
  council: { maxSize: 30, name: 'Conselho de anciãos', desc: 'Os mais velhos e sábios escolhem quem guia o povo.', prefix: 'Conselho de', ruler: ['Ancião', 'Anciã'], succ: 'elder', vassals: false, aggr: 0.25, revolt: 0.4, econ: 1.05, maxTier: 3, colonize: 0.8 },
  guardians: { maxSize: 1, name: 'Guarda conjunta', desc: 'Um lugar sagrado gerido em conjunto por uma união; ninguém o pode dominar.', prefix: 'Guarda de', ruler: ['Guardião', 'Guardiã'], succ: 'elder', vassals: false, aggr: 0, revolt: 0.1, econ: 1.3, maxTier: 1, protected: true, colonize: 0 },
  theocracy: { maxSize: 12, name: 'Ordem sagrada', desc: 'Governada por uma ordem religiosa; neutral e respeitada.', prefix: 'Santuário de', ruler: ['Grão-Mestre', 'Grã-Mestra'], succ: 'elder', vassals: false, aggr: 0, revolt: 0.2, econ: 1.1, maxTier: 3, protected: true, colonize: 0 },
  sultanate: { name: 'Sultanato', desc: 'Sultão rodeado de famílias nobres, casas mercantis e mestres de caravanas.', prefix: 'Sultanato de', ruler: ['Sultão', 'Sultana'], succ: 'elective', vassals: true, aggr: 0.85, revolt: 0.9, econ: 1.35, maxTier: 4, colonize: 1 },
  emirate: { name: 'Emirado', desc: 'Emir apoiado por oficiais, engenheiros e elites mercantis.', prefix: 'Emirado de', ruler: ['Emir', 'Emira'], succ: 'elective', vassals: true, aggr: 0.9, revolt: 0.9, econ: 1.3, maxTier: 4, colonize: 1 },
  vampiric: { name: 'Linhagens de sangue', desc: 'Linhagens vampíricas imortais presas por juramentos de sangue.', prefix: 'Domínio de', ruler: ['Senhor do Sangue', 'Senhora do Sangue'], succ: 'sire', vassals: true, aggr: 1.1, revolt: 0.45, econ: 1, maxTier: 3, colonize: 0.6 },
  warlords: { maxSize: 18, name: 'Senhores da guerra', desc: 'Domínio fraturado de senhores, mercenários e fortalezas.', prefix: 'Senhorio de', ruler: ['Senhor da guerra', 'Senhora da guerra'], succ: 'strongest', vassals: true, aggr: 1.5, raid: true, revolt: 1.8, econ: 0.9, maxTier: 2, colonize: 0.8 },
};
// traditional government of each culture (from the Lore Bible where defined; otherwise a logical choice)
const CULTURE_GOV = {
  og_myndorian: 'autocracy', og_larethian: 'feudal', og_thessaric: 'feudal', og_selandorian: 'feudal', og_ardallan: 'feudal', og_scathuri: 'feudal',
  og_talvenni: 'feudal', og_rhydervenni: 'council', og_lwyvenaeran: 'feudal', og_korallean: 'council', og_umbral: 'warlords', og_bluttadyan: 'vampiric',
  og_halfelven: 'feudal', og_fhuarven: 'confederacy', og_drogathari: 'feudal', og_esperlanzi: 'council', og_hagelburger: 'feudal', og_albryn: 'feudal',
  og_gweiheimer: 'jarldom', og_fhuartyrian_orc: 'clan', og_mirefang: 'clan', og_giant: 'nomadic', og_rendalian: 'imperial', og_ritanhros: 'khanate',
  og_arinthian: 'republic', og_glasmorian: 'feudal', og_werdmagi: 'jarldom', og_morphiccan: 'sanctuary', og_bone_islander: 'council',
  og_grianuan: 'feudal', og_tahlbaic: 'queendom', og_nyrinian: 'council', og_wildlander: 'confederacy', og_salthoran: 'feudal', og_liomnartan: 'feudal',
  og_shalendran: 'queendom', og_tiluani: 'council', og_rixlani: 'feudal', og_tearfolk: 'theocracy', og_alaridi: 'sultanate', og_melinysian: 'sultanate',
  og_meriridian: 'emirate', og_althalosi: 'feudal', og_odeppan: 'feudal', og_trevhapuri: 'league', og_scorpionfolk: 'clan', og_silmoric: 'imperial',
  og_nacrean: 'queendom', og_blackwater: 'council', og_tanglefolk: 'council', og_mistmarsher: 'council', og_fensorni: 'feudal', og_bogwraith: 'council',
  og_nimblefoot: 'council', og_mudglider: 'nomadic', og_faerindish: 'queendom', og_pyllindrian: 'council', og_gnomish: 'council', og_sylvan: 'council',
  og_aetherean: 'league', og_heraclid: 'council', og_atlantean: 'feudal', og_korag: 'clan', og_lyncari: 'tribal', og_leodari: 'tribal', og_nymph: 'council',
  og_halfling: 'council',
};
// human peoples arrived during the Great Tempest: at 1 AGT they are small lords and chiefdoms, not kingdoms
// (mod v0.9.5: Gweiheimer, Wildlander, Tanglefolk, Blackwater and Ritanhros are tribal chiefdoms; the others small feudal lords)
const TRIBAL_START = new Set(['og_gweiheimer', 'og_wildlander', 'og_tanglefolk', 'og_blackwater', 'og_ritanhros']);
const PRESTATE = new Set(['og_rendalian', 'og_ritanhros', 'og_arinthian', 'og_glasmorian', 'og_gweiheimer', 'og_bone_islander', 'og_nyrinian',
  'og_wildlander', 'og_salthoran', 'og_liomnartan', 'og_shalendran', 'og_rixlani', 'og_alaridi', 'og_melinysian', 'og_meriridian',
  'og_althalosi', 'og_odeppan', 'og_trevhapuri', 'og_blackwater', 'og_tanglefolk']);
// faiths of one people (Lore Bible, Cosmology): they only spread among the peoples listed — and the cultures born of them.
// The Artists' Devotion is open to all. Imported human religions survive in the communities that brought them; the
// Eshkabar Desert Pantheon belongs to the peoples of Eshkabar.
const ESHKABAR_CULTS = ['og_alaridi', 'og_althalosi', 'og_melinysian', 'og_meriridian', 'og_odeppan', 'og_scorpionfolk', 'og_trevhapuri'];
const FAITH_PEOPLE = {
  og_celtic_ogard: ['og_glasmorian'], og_kemetic_ogard: ['og_odeppan'], og_mazdayasna_ogard: ['og_althalosi'], og_mesopotamian_ogard: ['og_meriridian'],
  og_norse_ogard: ['og_gweiheimer'], og_slavic_ogard: ['og_blackwater'], og_three_sisters: ['og_tearfolk'], og_desert_pantheon: ESHKABAR_CULTS,
  og_clan_ancestors: ['og_fhuartyrian_orc', 'og_mirefang'], og_forgefather: ['og_albryn', 'og_drogathari', 'og_esperlanzi', 'og_fhuarven', 'og_hagelburger'],
  og_heraclid_hellenism: ['og_heraclid'], og_lunar_way: ['og_tiluani'], og_myndorian_creed: ['og_bluttadyan', 'og_myndorian', 'og_umbral'],
};
for (const k in FAITH_PEOPLE) FAITH_PEOPLE[k] = new Set(FAITH_PEOPLE[k]);
// the nations of today (Lore Bible "Nations"): [name, culture, government, tier]
const PRESENT_NATIONS = [
  ['Drogathar', 'og_drogathari', 'feudal', 'k'], ['Esperlanze', 'og_esperlanzi', 'feudal', 'k'], ['Hagelburg', 'og_hagelburger', 'feudal', 'k'],
  ["Lwyven'aer", 'og_lwyvenaeran', 'feudal', 'k'], ['Aliança de Nordhaven', 'og_fhuarven', 'league', 'k'], ['Gweiheim', 'og_gweiheimer', 'jarldom', 'k'],
  ['Arinthia', 'og_arinthian', 'republic', 'k'], ['Morphicca', 'og_morphiccan', 'feudal', 'k'], ['Ritanhros', 'og_ritanhros', 'khanate', 'k'],
  ['Werdmag', 'og_werdmagi', 'jarldom', 'k'], ['Glasmor', 'og_glasmorian', 'feudal', 'd'], ['Alarid', 'og_alaridi', 'sultanate', 'k'],
  ['Althalos', 'og_althalosi', 'feudal', 'k'], ['Melinys', 'og_melinysian', 'sultanate', 'k'], ['Meriridio', 'og_meriridian', 'emirate', 'k'],
  ['Odeppo', 'og_odeppan', 'feudal', 'k'], ['Trevhapur', 'og_trevhapuri', 'league', 'k'], ['Tahlbai', 'og_tahlbaic', 'queendom', 'k'],
  ['Nyrin', 'og_nyrinian', 'feudal', 'k'], ['Confederação das Terras Selvagens', 'og_wildlander', 'confederacy', 'k'], ['Grianua', 'og_grianuan', 'imperial', 'e'],
  ['Shalendra', 'og_shalendran', 'feudal', 'k'], ['Salthor', 'og_salthoran', 'feudal', 'k'], ['Liomnart', 'og_liomnartan', 'feudal', 'd'],
  ['Ardalla', 'og_ardallan', 'feudal', 'k'], ['Rhydervenn', 'og_rhydervenni', 'council', 'k'], ['Rixlan', 'og_rixlani', 'feudal', 'k'],
  ['Tiluan', 'og_tiluani', 'theocracy', 'k'], ['Faerindale', 'og_faerindish', 'feudal', 'k'], ['Sylv', 'og_sylvan', 'council', 'k'],
  ['Pyllin', 'og_pyllindrian', 'feudal', 'k'], ['Silmor', 'og_silmoric', 'imperial', 'e'], ['Nacreia', 'og_nacrean', 'queendom', 'k'],
  ['Korallea', 'og_korallean', 'council', 'k'], ['Mirefang', 'og_mirefang', 'clan', 'k'], ['Blackwater', 'og_blackwater', 'feudal', 'k'],
  ['Tanglewood', 'og_tanglefolk', 'council', 'k'], ['Mistmarsh', 'og_mistmarsher', 'council', 'k'], ['Fensorn', 'og_fensorni', 'feudal', 'k'],
  ['Bogwraith Woods', 'og_bogwraith', 'council', 'k'], ['Albrynburg', 'og_albryn', 'feudal', 'k'], ['Nimblefoot', 'og_nimblefoot', 'council', 'k'],
  ['Atlantis', 'og_atlantean', 'feudal', 'k'], ['Aetherea', 'og_aetherean', 'league', 'k'], ['Myndor', 'og_myndorian', 'autocracy', 'k'],
];
// the map at the end of the Age of Reckoning (Lore Bible, geopolitical map of the start of the Age of Now, without
// Ogardya, whose lands are Rendal's): [name, cultures, government, tier, title key?, rank?]; special: clans, warlords, none
const LORE_START = 4500;
const LORE_DEF = {
  lwyvenaer: { n: "Lwyven'aer", cul: ['og_lwyvenaeran'], gov: 'feudal', tier: 'k' },
  esperlanze: { n: 'Esperlanze', cul: ['og_esperlanzi'], gov: 'feudal', tier: 'k' },
  nordhaven: { n: 'Nordhaven', cul: ['og_fhuarven'], gov: 'league', tier: 'k', rank: 'Aliança' },
  hagelburg: { n: 'Hagelburg', cul: ['og_hagelburger'], gov: 'feudal', tier: 'k' },
  gweiheim: { n: 'Gweiheim', cul: ['og_gweiheimer'], gov: 'jarldom', tier: 'k' },
  drogathar: { n: 'Drogathar', cul: ['og_drogathari'], gov: 'feudal', tier: 'k' },
  orkish: { n: 'Orkish Territory', special: 'clans', race: 'orc', cul: ['og_fhuartyrian_orc'] },
  arinthia: { n: 'Arinthia', cul: ['og_arinthian'], gov: 'republic', tier: 'k', rank: 'República' },
  ritanhros: { n: 'Ritanhros', cul: ['og_ritanhros'], gov: 'khanate', tier: 'k', rank: 'Canato' },
  rendal: { n: 'Rendal', cul: ['og_rendalian'], gov: 'imperial', tier: 'e', t: 'e_rendal' },
  morphicca: { n: 'Morphicca', cul: ['og_morphiccan'], gov: 'feudal', tier: 'k', t: 'k_morphicca' },
  bone_island: { n: 'Bone Island', special: 'none' },
  glasmor: { n: 'Glasmor', cul: ['og_glasmorian'], gov: 'feudal', tier: 'd' },
  werdmag: { n: 'Werdmag', cul: ['og_werdmagi'], gov: 'jarldom', tier: 'k' },
  tiluan: { n: 'Tiluan', cul: ['og_tiluani'], gov: 'theocracy', tier: 'k', rank: 'Vidência' },
  rhydervenn: { n: 'Rhydervenn', cul: ['og_rhydervenni'], gov: 'council', tier: 'k' },
  ardalla: { n: 'Ardalla', cul: ['og_ardallan'], gov: 'feudal', tier: 'k' },
  rixlan: { n: 'Rixlan', cul: ['og_rixlani'], gov: 'feudal', tier: 'k' },
  orlandis: { n: 'Orlandis', cul: [], gov: 'feudal', tier: 'd', rank: 'Principado' },
  trevhapur: { n: 'Trevhapur', cul: ['og_trevhapuri'], gov: 'league', tier: 'k', rank: 'Liga' },
  alarid: { n: 'Alarid', cul: ['og_alaridi'], gov: 'sultanate', tier: 'k' },
  meriridio: { n: 'Meriridio', cul: ['og_meriridian'], gov: 'emirate', tier: 'k' },
  althalos: { n: 'Althalos', cul: ['og_althalosi'], gov: 'feudal', tier: 'k' },
  melinys: { n: 'Melinys', cul: ['og_melinysian'], gov: 'sultanate', tier: 'k' },
  odeppo: { n: 'Odeppo', cul: ['og_odeppan'], gov: 'feudal', tier: 'k' },
  grianua: { n: 'Grianua', cul: ['og_grianuan', 'og_larethian'], gov: 'imperial', tier: 'e', t: 'e_grianua' },
  tahlbai: { n: 'Tahlbai', cul: ['og_tahlbaic'], gov: 'queendom', tier: 'k' },
  nyrin: { n: 'Nyrin', cul: ['og_nyrinian'], gov: 'feudal', tier: 'k' },
  wildlands: { n: 'Terras Selvagens', cul: ['og_wildlander'], gov: 'confederacy', tier: 'k', rank: 'Confederação' },
  salthor: { n: 'Salthor', cul: ['og_salthoran'], gov: 'feudal', tier: 'k' },
  liomnart: { n: 'Liomnart', cul: ['og_liomnartan'], gov: 'feudal', tier: 'd', rank: 'Principado' },
  shalendra: { n: 'Shalendra', cul: ['og_shalendran'], gov: 'feudal', tier: 'k' },
  dragons_tear: { n: "Dragon's Tear", special: 'none' },
  bluttadya: { n: 'Bluttadya', cul: ['og_bluttadyan'], gov: 'vampiric', tier: 'k', race: 'vampire' },
  broken_kingdom: { n: 'Broken Kingdom', cul: [], gov: 'warlords', tier: 'k', rank: 'Reino' },   // fractured: warlords, mercenary houses, the Broken Legion
  myndor: { n: 'Myndor', cul: ['og_myndorian'], gov: 'autocracy', tier: 'k', t: 'k_myndor', race: 'dark_elf' },
  korag: { n: 'Korag', cul: ['og_korag'], gov: 'clan', tier: 'k', t: 'k_korag', race: 'bugbear' },
  shadowlands: { n: 'Shadowlands', cul: ['og_umbral'], gov: 'council', tier: 'k', rank: 'Domínio', race: 'shadow_elf' },
  atlantis: { n: 'Atlântida', cul: ['og_atlantean'], gov: 'feudal', tier: 'k', t: 'k_atlantis' },
  silmor: { n: 'Silmor', cul: ['og_silmoric'], gov: 'imperial', tier: 'e', t: 'e_silmor' },
  nacreia: { n: 'Nacreia', cul: ['og_nacrean'], gov: 'queendom', tier: 'k', t: 'k_nacreia' },
  fensorn: { n: 'Fensorn', cul: ['og_fensorni'], gov: 'feudal', tier: 'k' },
  albrynburg: { n: 'Albrynburg', cul: ['og_albryn'], gov: 'feudal', tier: 'k' },
  korallea: { n: 'Korallea', cul: ['og_korallean'], gov: 'council', tier: 'k', t: 'k_korallea' },
  tanglewood: { n: 'Tanglewood', cul: ['og_tanglefolk'], gov: 'council', tier: 'k' },
  blackwater: { n: 'Blackwater', cul: ['og_blackwater'], gov: 'feudal', tier: 'k' },
  mistmarsh: { n: 'Mistmarsh', cul: ['og_mistmarsher'], gov: 'council', tier: 'k' },
  mirefang: { n: 'Mirefang', cul: ['og_mirefang'], gov: 'clan', tier: 'k', rank: 'Território' },
  bogwraith: { n: 'Bogwraith Woods', cul: ['og_bogwraith'], gov: 'council', tier: 'k', rank: 'Domínio' },
  faerindale: { n: 'Faerindale', cul: ['og_faerindish'], gov: 'feudal', tier: 'k' },
  pyllin: { n: 'Pyllin', cul: ['og_pyllindrian'], gov: 'feudal', tier: 'k' },
  tinkers_haven: { n: "Tinker's Haven", cul: ['og_gnomish'], gov: 'council', tier: 'd', rank: 'Aldeia' },
  sylv: { n: 'Sylv', cul: ['og_sylvan'], gov: 'council', tier: 'k', rank: 'Domínio' },
  // the lands south of Grianua: not Grianua's in the Age of Renewal. The history decides who holds them — one nation
  // or two, with the name, people and government they have when the age ends.
  open_west: { n: null, open: 'south_grianua', cul: [], gov: null, tier: 'k' },
  open_east: { n: null, open: 'south_grianua', cul: [], gov: null, tier: 'k' },
};
// colours of the nations as the Lore Bible's geopolitical map paints them (Ogard Geopolitics.png, a little brighter; neighbours kept apart)
const LORE_COL = { alarid: [198, 204, 116], albrynburg: [186, 157, 71], althalos: [185, 122, 70], ardalla: [160, 103, 97], arinthia: [113, 191, 124], atlantis: [128, 113, 92], blackwater: [67, 102, 92], bluttadya: [182, 127, 72], bogwraith: [107, 97, 77], bone_island: [196, 117, 74], broken_kingdom: [185, 178, 133], dragons_tear: [175, 104, 67], drogathar: [225, 203, 85], esperlanze: [186, 123, 71], faerindale: [156, 168, 64], fensorn: [235, 124, 93], glasmor: [195, 200, 144], grianua: [224, 201, 86], gweiheim: [102, 99, 73], hagelburg: [196, 127, 74], korag: [168, 168, 100], korallea: [130, 165, 180], liomnart: [135, 171, 187], lwyvenaer: [128, 113, 92], melinys: [136, 171, 192], meriridio: [171, 149, 123], mirefang: [216, 148, 82], mistmarsh: [164, 106, 113], morphicca: [128, 80, 70], myndor: [136, 112, 98], nacreia: [115, 182, 162], nordhaven: [160, 88, 109], nyrin: [175, 122, 122], odeppo: [235, 162, 114], orkish: [224, 194, 162], orlandis: [235, 197, 169], pyllin: [189, 150, 102], rendal: [93, 130, 107], rhydervenn: [105, 128, 79], ritanhros: [224, 196, 85], rixlan: [216, 190, 89], salthor: [187, 127, 71], shadowlands: [102, 66, 62], shalendra: [221, 176, 105], silmor: [96, 174, 100], sylv: [94, 102, 51], tahlbai: [198, 119, 75], tanglewood: [109, 81, 71], tiluan: [131, 166, 182], tinkers_haven: [134, 142, 102], trevhapur: [172, 140, 124], werdmag: [235, 148, 89], wildlands: [110, 128, 79] };
// peoples that do not live side by side
const DWARVES = new Set(['dwarf', 'fhuarve']);
const ELVES0 = new Set(['high_elf', 'wood_elf', 'dark_elf', 'sea_elf', 'fhuartyrian_elf', 'shadow_elf']);
const clash = (a, b) => (ELVES0.has(a) && DWARVES.has(b)) || (DWARVES.has(a) && ELVES0.has(b));
// initial population mix of a culture's lands (race shares). Culture ≠ race.
const CULTURE_MIX = {
  og_grianuan: [['human', 0.74], ['half_elf', 0.14], ['high_elf', 0.12]],
  og_rixlani: [['human', 0.77], ['wolfkin', 0.15], ['halfling', 0.08]],
  og_wildlander: [['human', 0.4], ['centaur', 0.2], ['wood_elf', 0.2], ['wolfkin', 0.2]],
  og_drogathari: [['dwarf', 0.68], ['fhuarve', 0.32]],
  og_shalendran: [['human', 0.6], ['halfling', 0.2], ['gnome', 0.2]],
  og_tahlbaic: [['centaur', 0.85], ['human', 0.15]],
  og_arinthian: [['human', 0.86], ['nymph', 0.14]],
  og_tiluani: [['wolfkin', 0.9], ['human', 0.1]],
  og_gnomish: [['gnome', 0.75], ['faerie', 0.15], ['halfling', 0.1]],
  og_faerindish: [['faerie', 0.8], ['gnome', 0.1], ['dryad', 0.1]],
  og_pyllindrian: [['faerie', 0.9], ['dryad', 0.1]],
  og_sylvan: [['dryad', 0.8], ['faerie', 0.2]],
  og_nimblefoot: [['gnome', 0.8], ['halfling', 0.2]],
  og_mistmarsher: [['halfling', 0.88], ['mudglider', 0.12]],
  og_tanglefolk: [['human', 0.8], ['halfling', 0.1], ['lizardfolk', 0.1]],
  og_blackwater: [['human', 0.85], ['lizardfolk', 0.08], ['mudglider', 0.07]],
  og_hagelburger: [['dwarf', 0.92], ['fhuarve', 0.08]],
  og_esperlanzi: [['dwarf', 0.95], ['giant', 0.05]],
  og_gweiheimer: [['human', 0.88], ['fhuarve', 0.12]],
  og_fhuarven: [['fhuarve', 0.85], ['dwarf', 0.1], ['human', 0.05]],
  og_lwyvenaeran: [['fhuartyrian_elf', 1]],
  og_mirefang: [['orc', 0.8], ['goblin', 0.2]],
  og_fhuartyrian_orc: [['orc', 0.75], ['goblin', 0.15], ['hobgoblin', 0.1]],
  og_korallean: [['sea_elf', 0.85], ['merfolk', 0.15]],
  og_silmoric: [['merfolk', 0.9], ['sea_elf', 0.1]],
  og_thessaric: [['high_elf', 0.84], ['human', 0.11], ['half_elf', 0.05]],
  og_larethian: [['high_elf', 0.9], ['half_elf', 0.05], ['human', 0.05]],
  og_werdmagi: [['minotaur', 0.92], ['human', 0.08]],
  og_scorpionfolk: [['scorpionfolk', 0.9], ['human', 0.1]],
  og_alaridi: [['human', 0.84], ['scorpionfolk', 0.06], ['lynxkin', 0.05], ['serpentfolk', 0.05]],
  og_melinysian: [['human', 0.84], ['scorpionfolk', 0.06], ['lynxkin', 0.05], ['serpentfolk', 0.05]],
  og_meriridian: [['human', 0.86], ['scorpionfolk', 0.07], ['serpentfolk', 0.07]],
  og_althalosi: [['human', 0.88], ['lynxkin', 0.06], ['scorpionfolk', 0.06]],
  og_odeppan: [['human', 0.9], ['lynxkin', 0.1]],
  og_trevhapuri: [['human', 0.85], ['lynxkin', 0.05], ['scorpionfolk', 0.05], ['serpentfolk', 0.05]],
  og_giant: [['giant', 0.7], ['half_giant', 0.3]],
  og_bogwraith: [['treefolk', 0.7], ['lizardfolk', 0.2], ['mudglider', 0.1]],
  og_fensorni: [['lizardfolk', 0.9], ['mudglider', 0.1]],
  og_salthoran: [['human', 0.9], ['half_elf', 0.05], ['halfling', 0.05]],
  og_liomnartan: [['human', 0.93], ['half_elf', 0.07]],
  og_nyrinian: [['human', 0.9], ['half_elf', 0.05], ['halfling', 0.05]],
};

// which peoples belong to a culture. Default: the culture's founding people (+ half-elves for human and elven cultures).
// Peoples with no culture of their own (goblins, hobgoblins, serpentfolk, half-giants) can join any culture.
const CULTURE_RACES = {
  og_grianuan: ['human', 'half_elf', 'high_elf'], og_rixlani: ['human', 'wolfkin', 'halfling', 'half_elf'],
  og_wildlander: ['human', 'centaur', 'wood_elf', 'wolfkin', 'leonin'], og_drogathari: ['dwarf', 'fhuarve'],
  og_shalendran: ['human', 'halfling', 'gnome'], og_korag: ['bugbear', 'goblin', 'hobgoblin'], og_giant: ['giant', 'half_giant'],
  og_gnomish: ['gnome'], og_faerindish: ['faerie'], og_pyllindrian: ['faerie'], og_sylvan: ['dryad'], og_bluttadyan: ['vampire'],
  og_trevhapuri: ['human', 'lynxkin', 'scorpionfolk', 'serpentfolk'], og_aetherean: ['wingedfolk'],
};
// political organisation of a people: 2 = builds states, 1 = only local communities, 0 = does not rule land
const RACE_ORG = { mudglider: 0, giant: 1, treefolk: 1, dryad: 1, nymph: 1, serpentfolk: 1, goblin: 1, leonin: 1, lynxkin: 1, scorpionfolk: 1, half_giant: 1 };
const ORG_CAP = [{ maxSize: 3, maxTier: 1 }, { maxSize: 6, maxTier: 2 }, null];

const DEFAULT_SETTINGS = {
  seed: 1, start: 1, canonEvents: true, plagues: true, divergence: true,
  aggression: 1, revolts: 1, conversion: 1, growth: 1, raceDemo: null,
};

class RNG {
  constructor(seed) { this.s = (seed >>> 0) || 1; }
  next() {
    const a = (this.s = (this.s + 0x6D2B79F5) >>> 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

function raceProfile(key) {
  const p = Object.assign({}, RACE_DEFAULT, RACE_PROFILE[key] || {});
  p.hab = Object.assign({}, (RACE_PROFILE[key] || {}).hab || {});
  return p;
}
function defaultRaceDemo(key, r) {
  const p = raceProfile(key);
  const d = { life: p.life, sd: p.sd, adult: p.adult, fertEnd: p.fertEnd, rate: p.rate, immortal: !!p.immortal, canon: p.src === 'c', src: p.src };
  if (!RACE_PROFILE[key] && r && r.fertility) d.rate = +(d.rate * Math.max(0.05, 1 + r.fertility)).toFixed(4);
  return d;
}

// ================================================================== engine
function create(data, opts) {
  const S = Object.assign({}, DEFAULT_SETTINGS, opts || {});
  const rng = new RNG(S.seed);
  const R = () => rng.next();
  const chance = p => R() < p;
  const pick = a => a[Math.floor(R() * a.length)];
  const randInt = (a, b) => a + Math.floor(R() * (b - a + 1));
  const gauss = (m, sd) => { let u = 0, v = 0; while (u === 0) u = R(); v = R(); return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  const races = data.races;
  const PROF = {};
  for (const k in races) PROF[k] = raceProfile(k);
  const demo = {};
  for (const k in races) demo[k] = Object.assign(defaultRaceDemo(k, races[k]), (S.raceDemo || {})[k] || {});
  S.raceDemo = demo;
  const prof = r => PROF[r] || PROF.human;

  const w = {
    S, rng, year: S.start === 11 ? 11 : 1, month: 0,
    chars: new Map(), titles: new Map(), counties: [null], dyns: new Map(),
    cultures: JSON.parse(JSON.stringify(data.cultures)), faiths: data.faiths, religions: data.religions,
    wars: [], warSeq: 1, chron: [], claims: new Map(), truces: new Map(), stats: [],
    nextId: 1, scheduled: [], flags: {}, realms: new Map(), realmOf: [], dirty: true,
    living: [], version: 0, events: 0, pacts: [], pactSeq: 1, rel: new Map(), agenda: [], dynTitles: [],
  };

  // ------------------------------------------------------------ helpers
  const now = () => w.year + w.month / MONTHS;
  const ageOf = ch => (ch.dead != null ? ch.dead : now()) - ch.born;
  const isAdult = ch => ageOf(ch) >= (demo[ch.race] || demo.human).adult;
  const getC = id => (id ? w.chars.get(id) : null);
  const alive = ch => !!ch && ch.dead == null && !ch.gone;
  const T = k => w.titles.get(k);
  const originRace = c => (w.cultures[c] && w.cultures[c].race) || 'human';
  const hasTrait = (ch, t) => ch.tr.includes(t);
  const deN = n => String(n || '').replace(/^the /i, '');

  function topLiege(ch) {
    let c = ch, n = 0;
    while (c && c.liege && n < 12) { const l = w.chars.get(c.liege); if (!l || l.dead != null || l.gone) break; c = l; n++; }
    return c;
  }
  function primaryTitle(ch) {
    if (!ch) return null;
    let best = null, bt = 0;
    for (const k of ch.titles) { const t = T(k); if (!t) continue; const r = TIER[t.t]; if (r > bt || (r === bt && ((t.lore && !best.lore) || (t.dyn && !best.dyn && !best.lore)))) { bt = r; best = t; } }
    return best;
  }
  function tierOf(ch) { const p = primaryTitle(ch); return p ? TIER[p.t] : 0; }
  function govKey(ch) {
    const p = primaryTitle(ch);
    if (p && p.gov) return p.gov;
    return defaultGov(ch ? ch.cul : null);
  }
  function defaultGov(cul) { return CULTURE_GOV[cul] || 'feudal'; }
  const govOf = ch => GOV[govKey(ch)] || GOV.feudal;
  function rulerTitle(ch) {
    const p = primaryTitle(ch); if (!p) return '';
    if (!ch.liege) { const g = govOf(ch); if (g.ruler) return g.ruler[ch.fem ? 1 : 0]; }
    return RULER_PT[p.t][ch.fem ? 1 : 0];
  }
  const titleName = t => (t ? (t.alias || deN(t.n)) : '');
  const titleRank = t => (t ? (t.rank || TIER_PT[t.t]) : '');
  function shortName(ch) { const p = primaryTitle(ch); return p ? titleName(p) : fullName(ch); }
  function dynName(ch) { const d = w.dyns.get(ch.dyn); return d ? d.name : ''; }
  function fullName(ch) { if (!ch) return '?'; const d = dynName(ch); return ch.name + (d ? ' ' + d : ''); }
  function styledName(ch) {
    if (!ch) return '?';
    const p = primaryTitle(ch);
    return p ? `${rulerTitle(ch)} ${fullName(ch)} de ${titleName(p)}` : fullName(ch);
  }
  function realmName(top) {
    if (!top) return '—';
    const p = primaryTitle(top);
    if (!p) return fullName(top);
    const g = govOf(top);
    if (g.prefix && !top.liege) return `${g.prefix} ${titleName(p)}`;
    return `${titleRank(p)} de ${titleName(p)}`;
  }
  function dateStr(y = w.year, m = w.month) {
    const day = (y - 1) * 212 + 1 + m * 30;
    const dz = DOZEN[((day % 12) + 12) % 12];
    return `${dz}, 1 de ${MONTH_NAMES[m]} de ${y} AGT`;
  }
  function shortDate(y = w.year, m = w.month) { return `${MONTH_NAMES[m]} ${y} AGT`; }
  function ageName(y = w.year) { let a = AGES[0]; for (const x of AGES) if (y >= x.from) a = x; return a.name; }
  function ageYear(y = w.year) { let a = AGES[0]; for (const x of AGES) if (y >= x.from) a = x; return y - a.from + 1; }
  function fmtAge(a) { const n = Math.floor(a); return `${n.toLocaleString('pt-PT')} ${n === 1 ? 'ano' : 'anos'}`; }
  function chron(type, text, refs, imp) {
    w.chron.push({ y: w.year, m: w.month, type, text, refs: refs || {}, imp: imp || 1 });
    w.events++;
    if (w.chron.length > 40000) w.chron.splice(0, 5000);
  }
  // how readily a people turns to plots and rebellion: the short-lived are impatient, the long-lived wait.
  // Myndor is the exception: its court lives on intrigue.
  function intrigue(v, top) {
    if (v.race === 'dark_elf' || (top && top.titles.includes('k_myndor'))) return 1;
    return 1 / Math.pow(patience(v), 0.9);
  }
  function patience(ch) {
    const d = demo[ch.race] || demo.human;
    const life = d.immortal ? 1200 : d.life;
    let p = clamp(Math.sqrt(life / 70), 1, 5);
    if (hasTrait(ch, 'patient')) p *= 1.5; if (hasTrait(ch, 'impatient')) p *= 0.6;
    if (hasTrait(ch, 'calm')) p *= 1.2; if (hasTrait(ch, 'wrathful')) p *= 0.8;
    if (ch.race === 'dark_elf') p *= 0.55;            // the Dark Elves lack the patience of the other elves
    return p;
  }
  function honor(ch) {
    let h = 50;
    for (const t of ch.tr) h += HONOR[t] || 0;
    h += prof(ch.race).honor || 0;
    h += govOf(ch).honor || 0;
    const c = w.cultures[ch.cul] || {};
    if (c.ethos === 'ethos_stoic') h += 8;
    if (c.ethos === 'ethos_bellicose') h -= 5;
    return h;
  }

  // ------------------------------------------------------------ county populations (race × culture)
  // the amphibious peoples live in the warm southern and south-western seas; the northern waters are not for them
  const MAP_H = (data.raster && data.raster.h) || 1600;
  // rivers (tools/rivers.json): 0 none, 1 stream, 2 river, 3 great river
  const RIVER_CAP = [1, 1.08, 1.18, 1.3];                // food
  const RIVER_TRADE = [1, 1.04, 1.1, 1.16];              // boats and ferries
  const RIVER_CROSS = [1, 0.8, 0.6, 0.45];               // an army that must cross a river advances slower
  // the widest river an army of realm `id` must cross to reach county ci by land (0 = a dry border; -1 = no land border)
  function riverToward(ci, id, also) {
    const c = w.counties[ci]; let best = -1;
    for (const j of c.nb) {
      if (w.realmOf[j] !== id && !(also && also.includes(j))) continue;
      const v = c.rxs && c.rxs.has(j) ? Math.max(1, w.counties[j].river, c.river >= 2 ? 2 : 1) : 0;
      if (best < 0 || v < best) best = v;
      if (best === 0) break;
    }
    return best;
  }
  // how much a county is worth to take: river valleys are wanted; lands behind a river are harder to take
  // the Garden Isle: its peoples (faeries of Faerindale and of Pyllin, the dryads of Sylv, the gnomes of Tinker's Haven)
  // do not conquer, raid or annex each other. A people may unite its own scattered lands, never another's.
  const GARDEN = 'og_region_garden_isle';
  function rootCulture(cu) { for (let g = 0; g < 8 && cu && w.cultures[cu] && w.cultures[cu].parent; g++) cu = w.cultures[cu].parent; return cu; }
  function gardenPeople(id) { const ch = getC(id); if (!ch) return null; const cap = capitalCounty(ch); return cap && cap.region === GARDEN ? rootCulture(ch.cul) : null; }
  // after the Eclipse the peoples Myndor made (vampires, shadow elves, the clans of Korag, the kingdom of the north) are
  // left to themselves: the outer world does not conquer them and they do not conquer it, and Myndor, without strength to
  // expand, does not swallow them again; the nations of the Ashen Peaks fight each other (civil wars, clan wars)
  const ARC_KEYS = new Set(['k_bluttadya', 'k_shadowlands', 'k_korag', 'k_lore_korag', 'k_lore_broken_kingdom', 'k_lore_bluttadya', 'k_lore_shadowlands']);
  function arcRole(id) {
    const c = getC(id); if (!c) return 0;
    const t = primaryTitle(c); if (!t) return 0;
    if (t.k === 'k_myndor' || t.k === 'k_lore_myndor') return 2;
    if (ARC_KEYS.has(t.k)) return 1;
    return c.cul === 'og_korag' || c.cul === 'og_bluttadyan' || c.cul === 'og_umbral' ? 1 : 0;
  }
  function arcPeace(a, b) {
    if (!w.flags.eclipse || loreActive()) return false;
    const ra = arcRole(a), rb = arcRole(b);
    if (!ra && !rb) return false;
    if (ra && rb) return ra === 2 && rb === 2 ? false : (ra === 2 || rb === 2) ? false : false;   // among themselves: free
    return true;                                                       // an arc nation and the outer world
  }
  function gardenPeace(a, b) { const pa = gardenPeople(a); if (!pa) return false; const pb = gardenPeople(b); return !!pb && pa !== pb; }
  // keep the targets that join the realm by land (directly or through each other); by sea, the coastal ones
  function chainFrom(targets, id, naval) {
    const set = new Set(targets), ok = new Set(), q = [];
    for (const ci of targets) { const c = w.counties[ci]; if (c.nb.some(j => w.realmOf[j] === id) || (naval && c.snb.some(j => w.realmOf[j] === id))) { ok.add(ci); q.push(ci); } }
    while (q.length) { const ci = q.pop(); for (const j of w.counties[ci].nb) if (set.has(j) && !ok.has(j)) { ok.add(j); q.push(j); } }
    return targets.filter(ci => ok.has(ci));
  }
  function landValue(ci, id) {
    const c = w.counties[ci]; const x = riverToward(ci, id);
    return (1 + 0.15 * c.river) * (x > 0 ? RIVER_CROSS[Math.min(3, x)] + 0.1 : 1);
  }
  function southFactor(c) { const y = c.y / MAP_H; return y >= 0.62 ? 1 : Math.max(0.12, 1 - (0.62 - y) / 0.2); }
  // life under the sea begins in the warm waters south and south-east of Albrynmire's main island;
  // the other seas are reached only over the first centuries (the Atlantean Isles keep their own story)
  function seaEra(c) {
    if (c.seaS) return 1;
    return Math.min(1, Math.max(0.08, (w.year - 250) / 900));
  }
  function habitat(race, c) {
    const p = prof(race);
    if (c.under) return p.aquatic ? (p.hab[c.terr] != null ? p.hab[c.terr] : UNDER_HAB[c.terr] || 1) * southFactor(c) * seaEra(c) : 0;
    let h;
    if (c.tmix) { h = 0; for (const t in c.tmix) { const x = p.hab[t]; h += c.tmix[t] * (x == null ? p.habDefault : x); } }
    else { h = p.hab[c.terr]; if (h == null) h = p.habDefault; }
    if (!c.under && c.alt > 0.45) h *= Math.max(0.3, 1 + altPref(race) * (c.alt - 0.45) / 0.55);   // the heights
    if (race === 'dwarf' && !c.under) h *= c.deep > 0.6 ? 1.25 : c.alt > 0.45 ? 0.95 : 0.6;        // dwarves dig into the heart of the mountains
    h *= c.coast ? p.coast : p.inland;
    return h;
  }
  function derive(c) {
    let tot = 0; const byC = {}, byR = {}, byF = {};
    for (const g of c.pops) { tot += g.n; byC[g.c] = (byC[g.c] || 0) + g.n; byR[g.r] = (byR[g.r] || 0) + g.n; if (g.f) byF[g.f] = (byF[g.f] || 0) + g.n; }
    c.pop = tot;
    let bc = c.cul, bv = -1; for (const k in byC) if (byC[k] > bv) { bv = byC[k]; bc = k; }
    let br = c.race, bw = -1; for (const k in byR) if (byR[k] > bw) { bw = byR[k]; br = k; }
    let bf = c.fai, bx = -1; for (const k in byF) if (byF[k] > bx) { bx = byF[k]; bf = k; }
    if (tot > 0) { c.cul = bc; c.race = br; c.fai = bf; }
  }
  const cultureFaith = cul => (w.cultures[cul] && w.cultures[cul].fai) || null;
  // a people's faith fits a culture born of that people (divergent cultures keep their roots)
  const faithFits = (f, cul) => {
    if (!f || !FAITH_PEOPLE[f]) return true;
    for (let g = 0; g < 8 && cul; g++) { if (FAITH_PEOPLE[f].has(cul)) return true; cul = w.cultures[cul] && w.cultures[cul].parent; }
    return false;
  };
  // a people's own faith (Forgefather, the Greek religion of the Heraclids, Lunar Worship…) holds: it is who they are
  const ownFaith = cul => { for (let g = 0; g < 8 && cul; g++) { if (FAITH0[cul]) return FAITH0[cul]; cul = w.cultures[cul] && w.cultures[cul].parent; } return null; };
  const peopleFaith = cul => { const f = ownFaith(cul); return f && FAITH_PEOPLE[f] ? f : null; };
  function addPop(c, r, cul, n, f) {
    if (n <= 0) return;
    f = f || cultureFaith(cul) || c.fai;
    let g = c.pops.find(x => x.r === r && x.c === cul && x.f === f);
    if (!g) { g = { r, c: cul, f, n: 0 }; c.pops.push(g); }
    g.n += n;
  }
  function accepts(cul, race) {
    const c = w.cultures[cul]; if (!c) return true;
    if (!homeless.has(race) && c.races && !c.races.includes(race)) return false;
    return true;
  }
  // the culture a people of `race` would have in county c: the preferred one if it is theirs, otherwise a nearby culture of their own
  function cultureFor(race, pref, c) {
    if (accepts(pref, race)) return pref;
    if (c) {
      const own = c.pops.find(g => g.r === race && accepts(g.c, race)); if (own) return own.c;
      const seen = new Set([c.i]); let fr = [c.i];
      for (let d = 0; d < 6 && fr.length; d++) {
        const nf = [];
        for (const i of fr) for (const j of w.counties[i].nb0 || w.counties[i].nb) {
          if (seen.has(j)) continue; seen.add(j); nf.push(j);
          const o = w.counties[j]; if (o.cul && accepts(o.cul, race) && originRace(o.cul) === race) return o.cul;
        }
        fr = nf;
      }
    }
    return raceHome[race] || pref;
  }
  function tidyPops(c) {
    c.pops = c.pops.filter(g => g.n >= 8);
    if (c.pops.length > 6) { c.pops.sort((a, b) => b.n - a.n); c.pops.length = 6; }
    derive(c);
  }
  function capacity(c) {
    if (!c.pop) return c.capBase * (1 + c.dev / 60);
    let s = 0; for (const g of c.pops) s += (g.n / c.pop) * habitat(g.r, c) * prof(g.r).density;
    return c.capBase * (1 + c.dev / 60) * Math.max(0.15, s);
  }
  const orgOf = r => (RACE_ORG[r] != null ? RACE_ORG[r] : 2);
  const ORG_W = [0.03, 0.35, 1];
  function weightedGroup(c, exp = 1.2) {
    const wt = g => Math.pow(g.n, exp) * ORG_W[orgOf(g.r)];
    let tot = 0; for (const g of c.pops) tot += wt(g);
    let x = R() * tot;
    for (const g of c.pops) { x -= wt(g); if (x <= 0) return g; }
    return c.pops[0] || { r: originRace(c.cul), c: c.cul, f: cultureFaith(c.cul) || c.fai, n: 0 };
  }
  function orgCap(ch) { return ch ? ORG_CAP[orgOf(ch.race)] : null; }
  function maxSizeOf(ch) { const g = govOf(ch), o = orgCap(ch); return Math.min(g.maxSize || 1e9, o ? o.maxSize : 1e9); }
  function maxTierOf(ch) { const g = govOf(ch), o = orgCap(ch); return Math.min(g.maxTier || 4, o ? o.maxTier : 4); }

  // ------------------------------------------------------------ characters
  function drawLife(race, age) {
    const d = demo[race] || demo.human;
    if (d.immortal) return -1;
    let life = Math.max(d.life * 0.55, gauss(d.life, d.sd));
    if (age != null && age >= life) {
      if (d.life >= 500) { const r = R(); life = age + (r < 0.4 ? 25 : r < 0.75 ? 120 : 300) * (d.life / 1750); }
      else life = age + randInt(1, 8);
    }
    return life;
  }
  function rollStats(race, traits) {
    const r = races[race] || {};
    const st = STATS.map(s => Math.round(clamp(gauss(6, 2.6), 0, 14) + (r[s] || 0)));
    for (const t of traits || []) {
      const m = /^education_(\w+?)_(\d)$/.exec(t);
      if (m) { const i = STATS.indexOf(m[1]); if (i >= 0) st[i] += +m[2] * 2; }
    }
    return st.map(x => Math.max(0, x));
  }
  function rollPersonality() {
    const pairs = PERSONALITY.slice(); const out = [];
    for (let i = 0; i < 3; i++) { const j = Math.floor(R() * pairs.length); out.push(pick(pairs[j])); pairs.splice(j, 1); }
    return out;
  }
  function genName(cul, fem) {
    const c = w.cultures[cul];
    const list = c && (fem ? c.female : c.male);
    if (list && list.length) return pick(list);
    return fem ? pick(['Aelin', 'Mira', 'Sera', 'Ylva']) : pick(['Aren', 'Dorin', 'Teo', 'Varn']);
  }
  function newDynasty(cul, name) {
    const c = w.cultures[cul];
    const id = 'gd' + (w.nextId++);
    w.dyns.set(id, { id, name: name || (c && c.dyn && c.dyn.length ? pick(c.dyn) : 'House ' + genName(cul, false)), culture: cul, founded: w.year });
    return id;
  }
  function makeChar(o) {
    const id = o.id || ('g' + (w.nextId++));
    const race = o.race || originRace(o.cul);
    const tr = o.tr || rollPersonality();
    const ch = {
      id, name: o.name || genName(o.cul, o.fem), fem: !!o.fem, dyn: o.dyn || null, cul: o.cul, fai: o.fai, race,
      born: o.born != null ? o.born : now(), dead: null, cause: null, father: o.father || null, mother: o.mother || null,
      spouse: null, sp: [], kids: [], liege: null, titles: [], tr, st: o.st || rollStats(race, tr), gold: 0,
      lastSucc: -1e9, wasLanded: false, infamy: 0, disc: 0,
    };
    ch.life = o.life != null ? o.life : drawLife(race, ageOf(ch));
    w.chars.set(id, ch);
    w.living.push(ch);
    return ch;
  }
  function marry(a, b) {
    if (!a || !b || a === b) return;
    a.spouse = b.id; b.spouse = a.id;
    if (!a.sp.includes(b.id)) a.sp.push(b.id);
    if (!b.sp.includes(a.id)) b.sp.push(a.id);
  }
  function makeLocalRuler(c, o = {}) {
    let race, cul;
    if (o.cul && o.race) { cul = o.cul; race = o.race; }
    else if (c.pops.length) { const g = weightedGroup(c, 1.6); race = o.race || g.r; cul = o.cul || g.c; o.fai = o.fai || g.f; }
    else { cul = o.cul || c.cul; race = o.race || originRace(cul); }
    if (!accepts(cul, race)) cul = cultureFor(race, cul, c);
    const d = demo[race] || demo.human;
    const span = d.immortal ? 200 : Math.min(40, d.life * 0.35 || 40);
    const ch = makeChar({ cul, fai: o.fai || cultureFaith(cul) || c.fai, race, fem: chance(o.femChance != null ? o.femChance : 0.3), born: now() - d.adult - R() * span, dyn: o.noDyn ? null : newDynasty(cul) });
    return ch;
  }

  // ------------------------------------------------------------ world init: titles & counties
  for (const t of data.titles) {
    w.titles.set(t.k, { k: t.k, t: t.t, n: t.n, p: t.p, c: t.c, cap: t.cap || null, holder: null, dj: [], kids: [], created: null, gov: null, alias: null, rank: null });
  }
  for (const t of w.titles.values()) if (t.p && w.titles.has(t.p)) w.titles.get(t.p).kids.push(t.k);
  const holyOf = {};
  for (const fk in data.faiths) for (const hk of data.faiths[fk].holy || []) (holyOf[hk] = holyOf[hk] || []).push(fk);
  const regionCounties = {};
  // the people of a territory at the start: a people's own faith (the Desert Pantheon, the Lunar Way, Kemetic…) is not
  // the faith of a territory of the nation of another people (Lore Bible: Werdmag is the land of the minotaurs, not of
  // the desert) — those territories start with the nation's people; a people is never erased this way
  const START_PEOPLE = new Map();
  if (data.lore && data.lore.map) {
    const byCul = {}, culFai = {};
    for (const c of data.counties) if (c.culture) {
      byCul[c.culture] = (byCul[c.culture] || 0) + 1;
      const f = (culFai[c.culture] = culFai[c.culture] || {}); f[c.faith] = (f[c.faith] || 0) + 1;
    }
    const faithOf = cu => culFai[cu] ? Object.entries(culFai[cu]).sort((a, b) => b[1] - a[1])[0][0] : null;
    const moved = {}, natReg = {}, rc = {};
    for (const c of data.counties) { const n = data.lore.map[c.k]; if (n) { const g = (rc[n] = rc[n] || {}); g[c.region] = (g[c.region] || 0) + 1; } }
    for (const n in rc) natReg[n] = Object.entries(rc[n]).sort((a, b) => b[1] - a[1])[0][0];
    data.counties.forEach((c, i) => {
      const n = data.lore.map[c.k], D = n && LORE_DEF[n];
      if (!D || !D.cul || !D.cul.length || !c.culture || D.cul.includes(c.culture)) return;
      const own = D.cul[0], fo = faithOf(own);
      if (!fo || !FAITH_PEOPLE[c.faith] || c.faith === fo || FAITH_PEOPLE[c.faith].has(own)) return;
      // only a people out of its own region (Trevhapuri of Eshkabar in Werdmag of Rheinnór); in its own region it stays
      if (c.region === natReg[n]) return;
      // the Grey Heraclids remain a community of their own in Thundoriel (Lore Bible); the Wolfkin of Tiluan wander first
      if (c.culture === 'og_heraclid' || c.culture === 'og_tiluani') return;
      if ((moved[c.culture] || 0) + 1 >= byCul[c.culture]) return;
      moved[c.culture] = (moved[c.culture] || 0) + 1;
      START_PEOPLE.set(i, { cul: own, fai: fo });
    });
  }
  data.counties.forEach((c, i) => {
    const sp = START_PEOPLE.get(i);
    const idx = i + 1;
    // a county keeps the terrain mix of its provinces (tmix), not just the most common terrain
    const tcap = c.tmix ? Object.entries(c.tmix).reduce((a, [t, f]) => a + f * (TERRAIN_CAP[t] || 1), 0) : (TERRAIN_CAP[c.terrain] || 1);
    const capBase = (900 + 1500 * c.holdings + 160 * c.nprov) * tcap * (c.alt > 0.5 && !c.sky ? 1 - 0.3 * (c.alt - 0.5) / 0.5 : 1);   // high lands feed fewer
    const cty = {
      i: idx, k: c.k, n: c.name, d: c.d, x: c.x, y: c.y, nb: c.nb, snb: c.snb, terr: c.terrain, tmix: c.tmix || null, coast: c.coast ? 1 : 0,
      cul: sp ? sp.cul : c.culture, fai: sp ? sp.fai : c.faith, race: originRace(sp ? sp.cul : c.culture), capBase, pops: [], pop: 0,
      dev: Math.round(4 + c.holdings * 5 + R() * 6), tribal: c.tribal, wild: false, hidden: false, occ: 0, region: c.region,
      holy: holyOf[c.k] || [], holder: null, realmSince: w.year, area: c.area, sky: !!c.sky, open0: !!c.unowned,
      under: !!c.under, wnb: c.wnb || [], alt: c.alt != null ? c.alt : (c.under ? 0 : 0.2),
      river: c.river || 0, rx: c.rx || [],
    };
    cty.capBase *= RIVER_CAP[cty.river];                 // river valleys: water, silt, fish
    if (c.k === 'c_fersturm') cty.capBase *= 0.35;   // storms, dark skies, unstable air
    w.counties.push(cty);
    w.titles.get(c.k).ci = idx;
    let p = w.titles.get(c.d);
    while (p) { p.dj.push(idx); p = p.p ? w.titles.get(p.p) : null; }
    if (!c.under) (regionCounties[c.region] = regionCounties[c.region] || []).push(idx);   // regional events concern the land
  });
  const NC = w.counties.length - 1;
  for (let i = 1; i <= NC; i++) w.counties[i].rxs = new Set(w.counties[i].rx);
  {
    let sx = 0, sy = 0, sa = 0;
    for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.region === 'og_region_albrynmire' && !c.under) { sx += c.x * c.area; sy += c.y * c.area; sa += c.area; } }
    const cx = sx / Math.max(1, sa), cy = sy / Math.max(1, sa);
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i]; if (!c.under) continue;
      const a = Math.atan2(c.y - cy, c.x - cx) * 180 / Math.PI;
      c.seaS = c.region === 'og_region_atlantean_isles' || (c.region === 'og_region_albrynmire' && a >= 0 && a <= 140);
    }
  }
  // The CK3 de jure kingdoms (names generated for the game) and empires (the regions of the continent) are not
  // titles of this world: nobody claims, creates or holds them. Only the kingdoms that are nations of the lore stay.
  const LORE_KINGDOMS = new Set(['k_nacreia', 'k_korallea', 'k_myndor', 'k_atlantis', 'k_aetherea', 'k_bone_island', 'k_morphicca', 'k_thessaryn',
    'k_dragons_tear', 'k_grianua', 'k_larethil', 'k_selandor', 'k_talvenn', 'k_scathur', 'k_blutuwatch']);
  for (const t of w.titles.values()) if (!t.dyn && ((t.t === 'k' && !LORE_KINGDOMS.has(t.k)) || t.t === 'e')) t.nodj = true;
  // how deep inside the mountains a county lies (share of high land around a high county): the dwarves' heartland
  for (let i = 1; i <= NC; i++) {
    const c = w.counties[i]; c.deep = 0;
    if (c.under || c.alt <= 0.45) continue;
    const nb = c.nb.filter(j => !w.counties[j].under);
    c.deep = nb.length ? nb.filter(j => w.counties[j].alt > 0.45).length / nb.length : 0;
  }
  // cultures: their peoples and their faith (faith shapes culture)
  const FAITH0 = {};                       // each people's own faith at the start (the faith of a nation of today)
  const homeless = new Set(Object.keys(races).filter(r => !Object.values(data.cultures).some(c => c.race === r)));
  {
    const fc = {};
    for (const c of data.counties) if (c.culture && c.faith) { (fc[c.culture] = fc[c.culture] || {})[c.faith] = ((fc[c.culture] || {})[c.faith] || 0) + 1; }
    const byHeritage = {};
    for (const k in w.cultures) {
      const cu = w.cultures[k];
      const o = cu.race || 'human';
      const rs = new Set(CULTURE_RACES[k] || [o]);
      if (o === 'human' || ELVES.has(o)) rs.add('half_elf');
      cu.races = [...rs];
      const f = fc[k] ? Object.entries(fc[k]).sort((a, b) => b[1] - a[1])[0][0] : null;
      cu.fai = f;
      if (f) (byHeritage[cu.heritage] = byHeritage[cu.heritage] || []).push(f);
    }
    const fallback = { og_bluttadyan: 'og_myndorian_creed', og_umbral: 'og_myndorian_creed' };
    for (const k in w.cultures) if (!w.cultures[k].fai) w.cultures[k].fai = fallback[k] || (byHeritage[w.cultures[k].heritage] || [])[0] || 'og_artists_devotion';
    for (const k in w.cultures) FAITH0[k] = w.cultures[k].fai;
  }
  const raceHome = {};
  { const cnt = {}; for (const c of data.counties) if (c.culture) cnt[c.culture] = (cnt[c.culture] || 0) + 1;
    for (const k in w.cultures) { const r = w.cultures[k].race; if (!r) continue; if (!raceHome[r] || (cnt[k] || 0) > (cnt[raceHome[r]] || 0)) raceHome[r] = k; } }
  // initial mixed populations
  for (let i = 1; i <= NC; i++) {
    const c = w.counties[i];
    if (!c.cul) { c.cul = null; c.fai = null; continue; }
    const base = c.capBase * (0.55 + R() * 0.25);
    // the Ashen Peaks: every inhabitant is a Dark Elf (Myndorian); outside them there are none at the start (owner, 2026-12-09)
    if (c.region === 'og_region_ashen_peaks' && !c.under && !c.sky) { addPop(c, 'dark_elf', 'og_myndorian', base * (0.8 + R() * 0.4), cultureFaith('og_myndorian') || c.fai); tidyPops(c); continue; }
    const mix = CULTURE_MIX[c.cul] || [[originRace(c.cul), 1]];
    const put = (r, n) => { if (r === 'dark_elf') return; const cu = cultureFor(r, c.cul, c); addPop(c, r, cu, n, cu === c.cul ? c.fai : cultureFaith(cu)); };
    for (const [r, sh] of mix) put(r, base * sh * (0.8 + R() * 0.4));
    // scattered peoples without a homeland (lynxkin, leonin) and goblinoids in the mountains
    if (c.region === 'og_region_eshkabar' && chance(0.3)) put('lynxkin', base * (0.04 + R() * 0.08));
    if (c.region === 'og_region_thallorien' && ['plains', 'steppe', 'drylands'].includes(c.terr) && chance(0.12)) put('leonin', base * (0.04 + R() * 0.08));
    if ((c.region === 'og_region_ashen_peaks' || c.region === 'og_region_fhuartyr') && ['mountains', 'hills'].includes(c.terr) && chance(0.1)) put('goblin', base * (0.03 + R() * 0.07));
    // hidden Morphiccans among the peoples of Rheinnór (they keep their own people's ways in secret)
    if (c.region === 'og_region_rheinnor' && chance(0.2)) addPop(c, 'morphiccan', 'og_morphiccan', base * (0.01 + R() * 0.03));
    // a neighbouring people living across the border, with their own culture
    if (chance(0.22) && c.nb.length) { const o = data.counties[pick(c.nb) - 1]; if (o.culture) { const r = originRace(o.culture); if (r !== 'dark_elf' && r !== originRace(c.cul) && !c.pops.some(g => clash(g.r, r))) addPop(c, r, o.culture, base * (0.03 + R() * 0.09), o.faith); } }
    tidyPops(c);
  }

  for (const k in data.dynasties) w.dyns.set(k, { id: k, name: data.dynasties[k].name, culture: data.dynasties[k].culture, founded: -1 });
  for (const c of data.characters) {
    if (c.placeholder) continue;   // "untamed wilds" / "unrisen isles" placeholders are not needed: land can be unowned here
    const race = c.race || originRace(c.culture);
    const ch = makeChar({ id: c.id, name: c.name, fem: c.female, dyn: c.dyn, cul: c.culture, fai: c.faith, race, born: c.born,
      father: c.father, mother: c.mother, tr: (c.traits || []).filter(t => !t.startsWith('education_')), st: rollStats(race, c.traits) });
    ch.edu = (c.traits || []).find(t => t.startsWith('education_')) || null;
    ch._sp = c.spouses || [];
    if (c.died != null) ch.dead = c.died;
  }
  for (const ch of w.chars.values()) {
    for (const s of ch._sp || []) { const o = w.chars.get(s); if (o) { if (!ch.sp.includes(s)) ch.sp.push(s); if (alive(o) && !ch.spouse) ch.spouse = s; } }
    delete ch._sp;
    for (const pid of [ch.father, ch.mother]) { const p = w.chars.get(pid); if (p && !p.kids.includes(ch.id)) p.kids.push(ch.id); }
  }

  function setHolder(tk, chId) {
    const t = T(tk);
    if (!t) return;
    if (t.holder) { const o = w.chars.get(t.holder); if (o) o.titles = o.titles.filter(x => x !== tk); }
    t.holder = chId || null;
    if (chId) {
      const ch = w.chars.get(chId);
      if (!ch.titles.includes(tk)) ch.titles.push(tk);
      ch.wasLanded = true;
      ch.maxTier = Math.max(ch.maxTier || 0, TIER[t.t]);
      if (!t.created) t.created = w.year;
    }
    if (t.ci) w.counties[t.ci].holder = chId || null;
    w.dirty = true;
  }
  function setLiege(ch, lid) {
    if (!ch) return;
    if (lid) { let l = getC(lid), n = 0; while (l && n < 14) { if (l.id === ch.id) { lid = null; break; } l = getC(l.liege); n++; } }
    ch.liege = lid || null; w.dirty = true;
  }
  function releaseCounty(ci) {
    const c = w.counties[ci];
    if (c.holder) setHolder(c.k, null);
  }

  const sortedTitles = data.titles.slice().sort((a, b) => TIER[b.t] - TIER[a.t]);
  for (const t of sortedTitles) if (t.h && w.chars.has(t.h)) { setHolder(t.k, t.h); T(t.k).created = 0; }
  for (const t of sortedTitles) {
    if (!t.l || !t.h) continue;
    const lt = T(t.l); const ch = w.chars.get(t.h);
    if (lt && lt.holder && ch && lt.holder !== ch.id && !ch.liege) ch.liege = lt.holder;
  }

  // ------------------------------------------------------------ the world after the Great Tempest
  const ATLANTIS = T('k_atlantis') ? T('k_atlantis').dj.slice() : [];
  const AETHEREA = T('k_aetherea') ? T('k_aetherea').dj.slice() : [];
  const MORPHICCA = T('k_morphicca') ? T('k_morphicca').dj.slice() : [];
  // Bone Island: independent and neutral, it belongs to no one. Untamed at first; fishermen and sailors settle it later, without any government
  const FREE = T('k_bone_island') ? T('k_bone_island').dj.slice() : [];
  // the Orkish Territory (south-eastern peninsula of Fhuartyr): independent orc clans, never one nation
  const ORKISH = new Set(T('k_blutuwatch') ? T('k_blutuwatch').dj : []);
  const ORK_MAX = 2;
  for (const ci of FREE) { const c = w.counties[ci]; releaseCounty(ci); c.free = true; c.pops = []; derive(c); c.pop = 0; c.mod = 'Ilha neutra — não pertence a ninguém'; }
  for (const ci of ATLANTIS) { const c = w.counties[ci]; releaseCounty(ci); c.hidden = 'atlantis'; c.pops = []; derive(c); c.pop = 0; }
  const SKY = []; for (let i = 1; i <= NC; i++) if (w.counties[i].sky) SKY.push(i);
  for (const ci of SKY) { const c = w.counties[ci]; releaseCounty(ci); c.pops = []; derive(c); c.pop = 0; }   // the sky isles exist from the start; Aetherea is founded below, Fersturm stays unowned
  for (const ci of MORPHICCA) { const c = w.counties[ci]; releaseCounty(ci); c.wild = true; c.pops = []; derive(c); c.pop = 0; }
  for (const k of ['k_atlantis', 'k_aetherea', 'k_morphicca', 'k_bone_island']) { const t = T(k); if (!t) continue; for (const dk of t.kids) setHolder(dk, null); setHolder(k, null); }
  const isHidden = ci => !!w.counties[ci].hidden;
  for (let i = 1; i <= NC; i++) { const c = w.counties[i]; c.nb0 = c.nb; c.snb0 = c.snb; }
  function refreshAdjacency() {
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i];
      c.nb = c.nb0.filter(j => !isHidden(j));
      c.snb = c.snb0.filter(j => !isHidden(j));
    }
  }
  refreshAdjacency();

  // human peoples: scattered refugee communities, no great kingdoms yet
  function dissolveHumanRealms() {
    refreshRealms();
    for (const [rid, r] of [...w.realms]) {
      const top = getC(rid);
      if (!top || top.race !== 'human' || !PRESTATE.has(top.cul) || r.counties.length <= 2) continue;
      const p = primaryTitle(top);
      const capK = p && p.cap && top.titles.includes(p.cap) ? p.cap : top.titles.find(k => T(k).ci);
      const capCi = capK ? T(capK).ci : r.counties[0];
      const keep = new Set([capCi]);
      if (chance(0.5)) { const nb = w.counties[capCi].nb.find(j => r.counties.includes(j)); if (nb) keep.add(nb); }
      for (const ci of r.counties) {
        if (keep.has(ci)) continue;
        const c = w.counties[ci];
        for (const g of c.pops) if (HUMANLIKE.has(g.r)) g.n *= 0.6;
        derive(c);
        if (chance(0.65)) { releaseCounty(ci); }
        else { const lr = makeLocalRuler(c); setHolder(c.k, lr.id); setLiege(lr, null); }
      }
      // higher titles of the old realm vanish: these peoples have only just arrived
      for (const k of top.titles.slice()) if (T(k).t !== 'c') { setHolder(k, null); T(k).created = null; }
      for (const v of w.living) if (v.liege === rid) setLiege(v, null);
    }
    // all titles above county with no land go away
    for (const ch of w.living) if (ch.titles.length && !ch.titles.some(k => T(k).ci)) for (const k of ch.titles.slice()) setHolder(k, null);
  }

  // ------------------------------------------------------------ realms
  function refreshRealms() {
    if (!w.dirty) return;
    w.dirty = false; w.version++;
    const realms = new Map();
    const realmOf = new Array(w.counties.length).fill(null);
    const topCache = new Map();
    const sub = new Map(), subLevy = new Map();
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i];
      let id = null;
      if (c.holder) {
        id = topCache.get(c.holder);
        if (id === undefined) { const t = topLiege(getC(c.holder)); id = t ? t.id : null; topCache.set(c.holder, id); }
        const lv = countyLevy(c);
        let x = getC(c.holder), d = 0;
        while (x && d < 12) { sub.set(x.id, (sub.get(x.id) || 0) + 1); subLevy.set(x.id, (subLevy.get(x.id) || 0) + lv); if (!x.liege) break; x = getC(x.liege); if (!x || x.dead != null) break; d++; }
      }
      realmOf[i] = id;
      if (!id) continue;
      let r = realms.get(id);
      if (!r) { r = { top: id, counties: [], pop: 0, levy: 0, nbs: new Map(), coastal: 0 }; realms.set(id, r); }
      r.counties.push(i);
      r.pop += c.pop;
      if (c.coast) r.coastal++;
      if (!(c.occ && w.wars.some(x => x.id === c.occ))) r.levy += countyLevy(c);
    }
    for (let i = 1; i <= NC; i++) {
      const a = realmOf[i]; if (!a) continue;
      const c = w.counties[i]; const ra = realms.get(a);
      for (const j of c.nb) { const b = realmOf[j]; if (b && b !== a) ra.nbs.set(b, (ra.nbs.get(b) || 0) | 1); }
      for (const j of c.snb) { const b = realmOf[j]; if (b && b !== a && !(ra.nbs.get(b) & 1)) ra.nbs.set(b, (ra.nbs.get(b) || 0) | 2); }
    }
    for (const r of realms.values()) {
      const top = w.chars.get(r.top);
      const p = primaryTitle(top);
      r.title = p ? p.k : null;
      r.color = p ? p.c : [150, 150, 150];
      r.gov = govKey(top);
    }
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i]; const r = realms.get(realmOf[i]);
      const key = r ? r.title : null;
      if (c.realmKey !== key) { c.realmKey = key; c.realmSince = w.year; }
    }
    w.realms = realms; w.realmOf = realmOf; w.sub = sub; w.subLevy = subLevy;
    w.landed = w.living.filter(c => c.titles.length && c.dead == null);
  }
  function countyLevy(c) {
    if (c.wild || c.hidden) return 0;
    let s = 0;
    for (const g of c.pops) { const p = prof(g.r); s += g.n * 0.03 * p.mil; }
    return s * (c.tribal ? 1.3 : 1);
  }
  function realmStrength(id) {
    if (!w.realms.has(id)) refreshRealms();
    const r = w.realms.get(id); if (!r) return 0;
    const top = w.chars.get(id);
    const mar = top ? top.st[1] : 5;
    const ex = top ? (top.exh || 0) : 0;
    return (r.levy + (top ? Math.max(0, Math.min(top.gold, 3000)) * 0.3 : 0)) * (1 + 0.04 * (mar - 6)) * (1 - 0.6 * ex) * (top && top.bonus && top.bonus.y >= w.year ? top.bonus.m : 1);
  }
  function aquaShare(id) { const sh = realmRaceShare(id); let a = 0; for (const k in sh) if (prof(k).aquatic) a += sh[k]; return a; }
  const shareCache = new Map(); let shareVer = -1, shareYear = -1;
  function realmRaceShare(id) {
    if (shareVer !== w.version || shareYear !== w.year) { shareCache.clear(); shareVer = w.version; shareYear = w.year; }
    const hit = shareCache.get(id); if (hit) return hit;
    const r = w.realms.get(id); const out = {};
    shareCache.set(id, out);
    if (!r) return out;
    let tot = 0;
    for (const ci of r.counties) for (const g of w.counties[ci].pops) { out[g.r] = (out[g.r] || 0) + g.n; tot += g.n; }
    for (const k in out) out[k] /= tot || 1;
    return out;
  }
  function navalFactor(id) {
    const sh = realmRaceShare(id);
    let f = 0.7;
    for (const k in sh) { const p = prof(k); if (p.aquatic || p.flying) f += sh[k] * 0.9 * (p.naval || 1.2); else if ((p.naval || 1) > 1) f += sh[k] * 0.3; }
    return clamp(f, 0.6, 1.6);
  }

  // ------------------------------------------------------------ diplomacy: relations & pacts
  const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  function relMem(a, b) { return w.rel.get(pk(a, b)) || 0; }
  function addRel(a, b, v) { if (!a || !b || a === b) return; const k = pk(a, b); w.rel.set(k, clamp((w.rel.get(k) || 0) + v, -150, 150)); }
  function relation(A, B) {
    if (!A || !B) return 0;
    let v = relMem(A.id, B.id);
    if (A.cul === B.cul) v += 15;
    const ra = w.faiths[A.fai], rb = w.faiths[B.fai];
    if (A.fai === B.fai) v += 10; else if (ra && rb && ra.religion !== rb.religion) v -= 10;
    if (A.race === B.race) v += 5;
    if (A.cul === 'og_myndorian' && B.cul !== 'og_myndorian') v -= 30;
    if (B.cul === 'og_myndorian' && A.cul !== 'og_myndorian') v -= 30;
    if (hasTrait(A, 'perjurer') || hasTrait(B, 'perjurer')) v -= 40;
    v -= (B.infamy || 0) * 0.5;
    if (isAllied(A.id, B.id)) v += 25;
    return v;
  }
  function pactsOf(id, type) { return w.pacts.filter(p => p.members.includes(id) && (!type || p.type === type)); }
  function sharePact(a, b, types) { return w.pacts.some(p => types.includes(p.type) && p.members.includes(a) && p.members.includes(b)); }
  function isAllied(a, b) { return sharePact(a, b, ['alliance', 'league']); }
  function protectedFrom(att, def) {   // 'league' | 'alliance' | 'nap' | 'truce' | null
    for (const p of w.pacts) if (p.members.includes(att) && p.members.includes(def) && p.type !== 'coalition') return p.type;
    const A = getC(att), D = getC(def);
    if (A && D && hasTruce(A, D)) return 'truce';
    return null;
  }
  function formPact(type, name, members, until, extra) {
    const p = Object.assign({ id: w.pactSeq++, type, name, members: [...new Set(members.filter(Boolean))], since: w.year, until: until || null }, extra || {});
    if (p.members.length < (type === 'coalition' ? 1 : 2)) return null;
    w.pacts.push(p);
    return p;
  }
  function leavePact(p, id) { p.members = p.members.filter(x => x !== id); }
  function inheritDiplomacy(oldId, newId) {
    if (!oldId || !newId || oldId === newId) return;
    for (const p of w.pacts) {
      p.members = p.members.map(x => x === oldId ? newId : x);
      p.members = [...new Set(p.members)];
      if (p.target === oldId) p.target = newId;
    }
    for (const [k, v] of [...w.rel]) {
      const [a, b] = k.split('|');
      if (a === oldId || b === oldId) { const o = a === oldId ? b : a; w.rel.delete(k); if (o !== newId) addRel(newId, o, v * 0.6); }
    }
    const O = getC(oldId), N = getC(newId);
    if (O && N) { N.infamy = Math.max(N.infamy || 0, (O.infamy || 0) * 0.5); }
    for (const war of w.wars) { if (war.att === oldId) war.att = newId; if (war.def === oldId) war.def = newId; war.aAll = war.aAll.map(x => x === oldId ? newId : x); war.dAll = war.dAll.map(x => x === oldId ? newId : x); if (war.rebels) war.rebels = war.rebels.map(x => x === oldId ? newId : x); }
  }
  function truceKey(a, b) { return pk(realmKey(a), realmKey(b)); }
  function realmKey(ch) { const p = primaryTitle(ch); return p ? p.k : ch.id; }
  function hasTruce(a, b) { const e = w.truces.get(truceKey(a, b)); return e && e > w.year; }
  function atWar(id) { return w.wars.some(x => x.att === id || x.def === id); }
  function inWar(id) { return w.wars.some(x => x.att === id || x.def === id || x.aAll.includes(id) || x.dAll.includes(id)); }
  function marriageAllies(top) {
    const out = new Set();
    const fam = [top, ...top.kids.map(getC), getC(top.father), getC(top.mother)].filter(x => x && alive(x));
    const fa = getC(top.father); if (fa) for (const k of fa.kids) { const s = getC(k); if (s && alive(s)) fam.push(s); }
    for (const m of fam) {
      const sp = getC(m.spouse); if (!sp || !alive(sp)) continue;
      const sf = [sp, getC(sp.father), getC(sp.mother)].filter(x => x && alive(x));
      const spf = getC(sp.father); if (spf) for (const k of spf.kids) { const s = getC(k); if (s && alive(s)) sf.push(s); }
      for (const x of sf) if (x.titles.length && !x.liege && x !== top) out.add(x.id);
    }
    return [...out];
  }
  function allies(top) {
    const out = new Set(marriageAllies(top));
    for (const p of w.pacts) if ((p.type === 'alliance' || p.type === 'league') && p.members.includes(top.id)) for (const m of p.members) if (m !== top.id) out.add(m);
    return [...out].filter(id => { const c = getC(id); return alive(c) && !c.liege && c.titles.length; });
  }

  // ------------------------------------------------------------ succession
  function genderPref(ch) {
    const g = govOf(ch);
    if (g.gender === 'female') return 'female';
    const c = w.cultures[ch.cul];
    const m = c && c.martial;
    if (m === 'martial_custom_male_only') return 'male';
    if (m === 'martial_custom_female_only') return 'female';
    return 'equal';
  }
  function cultureLaw(ch) {
    const c = w.cultures[ch.cul] || {};
    const trad = c.traditions || [];
    if (trad.includes('tradition_hereditary_hierarchy')) return 'primo';
    const p = primaryTitle(ch);
    const cap = p && p.cap ? T(p.cap) : null;
    const capC = cap && cap.ci ? w.counties[cap.ci] : null;
    if (capC && capC.tribal) return 'partition';
    if (c.ethos === 'ethos_bellicose' || c.ethos === 'ethos_communal') return 'partition';
    return 'primo';
  }
  function successionLaw(ch) {
    const g = govOf(ch);
    if (g.succ === 'law') return cultureLaw(ch);
    return g.succ;
  }
  function sortKids(ids, pref) {
    const ks = ids.map(getC).filter(Boolean);
    ks.sort((a, b) => {
      if (pref !== 'equal') {
        const pa = (pref === 'male') ? (a.fem ? 1 : 0) : (a.fem ? 0 : 1);
        const pb = (pref === 'male') ? (b.fem ? 1 : 0) : (b.fem ? 0 : 1);
        if (pa !== pb) return pa - pb;
      }
      return a.born - b.born;
    });
    return ks;
  }
  function lineOf(person, pref, out, seen, depth) {
    if (depth > 4 || out.length >= 6) return;
    for (const k of sortKids(person.kids, pref)) {
      if (seen.has(k.id)) continue; seen.add(k.id);
      if (alive(k)) out.push(k);
      lineOf(k, pref, out, seen, depth + 1);
      if (out.length >= 6) return;
    }
  }
  function heirsOf(ch) {
    const law = successionLaw(ch);
    if (law === 'election' || law === 'elder') return [];
    const pref = genderPref(ch);
    const out = [], seen = new Set([ch.id]);
    lineOf(ch, pref, out, seen, 0);
    let anc = ch;
    for (let up = 0; up < 3 && out.length < 3; up++) {
      const f = getC(anc.father) || getC(anc.mother);
      if (!f) break;
      seen.add(f.id);
      if (up > 0 && alive(f)) out.push(f);
      lineOf(f, pref, out, seen, 0);
      anc = f;
    }
    if (!out.length && ch.dyn) {
      let best = null;
      for (const c of w.living) if (c.dyn === ch.dyn && alive(c) && c !== ch && isAdult(c)) { if (!best || c.born < best.born) best = c; }
      if (best) out.push(best);
    }
    if (law === 'strongest' || law === 'elective') {
      const cands = out.filter(isAdult);
      if (ch.dyn) for (const c of w.living) if (c.dyn === ch.dyn && alive(c) && c !== ch && isAdult(c) && !cands.includes(c) && cands.length < 10) cands.push(c);
      const score = c => law === 'strongest' ? c.st[1] + c.st[5] + R() * 4 : c.st.reduce((a, b) => a + b, 0) / 6 + R() * 2;
      cands.sort((a, b) => score(b) - score(a));
      if (cands.length) return cands.concat(out.filter(x => !cands.includes(x)));
    }
    return out;
  }
  function vassalsOf(ch) { const out = []; for (const c of (w.landed || w.living)) if (c.liege === ch.id && c.titles.length && c.dead == null && !c.gone) out.push(c); return out; }
  function capitalCounty(ch) {
    const p = primaryTitle(ch);
    if (p && p.cap && T(p.cap) && T(p.cap).ci && T(p.cap).holder === ch.id) return w.counties[T(p.cap).ci];
    const k = ch.titles.find(x => T(x).ci);
    return k ? w.counties[T(k).ci] : null;
  }
  function electNew(dead, kind) {
    // a non-dynastic successor: consul, magistrate, elder or grand master
    const cap = capitalCounty(dead) || w.counties[T(dead.titles.find(k => T(k).ci) || dead.titles[0]).ci || 1];
    const cands = [];
    if (kind === 'election') {
      for (const k of dead.kids) { const c = getC(k); if (alive(c) && isAdult(c)) cands.push(c); }
      for (let i = 0; i < 3; i++) { const c = makeLocalRuler(cap, { cul: dead.cul, race: weightedGroup(cap, 1).r, femChance: 0.4 }); if (accepts(dead.cul, c.race)) c.cul = dead.cul; if (faithFits(dead.fai, c.cul)) c.fai = dead.fai; cands.push(c); }
      cands.sort((a, b) => (b.st[0] + b.st[2] + R() * 5) - (a.st[0] + a.st[2] + R() * 5));
    } else {
      for (let i = 0; i < 2; i++) {
        const g = weightedGroup(cap, 1);
        const d = demo[g.r] || demo.human;
        const c = makeLocalRuler(cap, { cul: dead.cul, race: g.r, femChance: 0.45, noDyn: govKey(dead) === 'theocracy' });
        c.born = now() - (d.immortal ? 300 : Math.max(d.adult + 10, Math.min((d.life || 70) * 0.7, d.life - 3)));
        c.life = drawLife(c.race, ageOf(c)); c.st[4] += 3; if (faithFits(dead.fai, c.cul)) c.fai = dead.fai;
        cands.push(c);
      }
      cands.sort((a, b) => (b.st[4] + ageOf(b) / ((demo[b.race] || demo.human).life || 100) * 10) - (a.st[4] + ageOf(a) / ((demo[a.race] || demo.human).life || 100) * 10));
    }
    return cands[0];
  }
  function succeed(dead) {
    const titles = dead.titles.slice().sort((a, b) => TIER[T(b).t] - TIER[T(a).t]);
    if (!titles.length) return;
    const vassals = vassalsOf(dead);
    const law = successionLaw(dead);
    const gk = govKey(dead);
    const wasIndependent = !getC(dead.liege) || !alive(getC(dead.liege));
    const prim = primaryTitle(dead);
    const rsize = (w.sub && w.sub.get(dead.id)) || 1;
    const notable = TIER[prim.t] >= 3 || rsize >= 6;
    if (prim && !prim.gov && wasIndependent) prim.gov = gk;
    if (law === 'sire') {
      let heir = w.living.find(c => alive(c) && c.race === 'vampire' && c !== dead && (c.court === dead.id || (c.dyn && c.dyn === dead.dyn)) && !c.titles.length);
      if (!heir) { const hs = heirsOf(dead); heir = hs.find(isAdult) || hs[0] || null; }
      if (!heir) heir = electNew(dead, 'elder');
      if (heir.race !== 'vampire') { heir.race = 'vampire'; heir.life = -1; if (!heir.tr.includes('vampiric')) heir.tr.push('vampiric'); if (notable) chron('succession', `${fullName(heir)} recebe o sangue e torna-se vampiro para herdar ${realmName(dead)}.`, { c: [heir.id] }, 1); }
      return handOver(dead, heir, titles, vassals, wasIndependent, notable, `${styledName(heir)} herda o domínio de sangue de ${fullName(dead)}.`);
    }
    if (law === 'election' || law === 'elder') {
      const heir = electNew(dead, law);
      const g = GOV[gk];
      return handOver(dead, heir, titles, vassals, wasIndependent, notable,
        law === 'election' ? `${fullName(heir)} é eleito(a) ${g.ruler ? g.ruler[heir.fem ? 1 : 0] : 'líder'} de ${deN(prim.n)} após a morte de ${fullName(dead)}.`
          : `O conselho escolhe ${fullName(heir)} para guiar ${deN(prim.n)} após ${fullName(dead)}.`, true);
    }
    const heirs = heirsOf(dead);
    if (!heirs.length) {
      const liege = getC(dead.liege);
      if (liege && alive(liege)) {
        for (const k of titles) setHolder(k, liege.id);
        for (const v of vassals) setLiege(v, liege.id);
        if (notable) chron('succession', `${fullName(dead)} morreu sem herdeiros; os seus títulos revertem para ${styledName(liege)}.`, { c: [dead.id, liege.id] }, 2);
        return;
      }
      let heir;
      if (vassals.length) {
        heir = vassals.slice().sort((a, b) => ((w.sub.get(b.id) || 0) - (w.sub.get(a.id) || 0)))[0];
        return handOver(dead, heir, titles, vassals, true, notable, `Sem herdeiros, ${fullName(dead)} é sucedido(a) pelo seu vassalo mais poderoso, ${fullName(heir)}.`);
      }
      const capC = capitalCounty(dead) || w.counties[1];
      heir = makeLocalRuler(capC, { cul: dead.cul });
      heir.fai = dead.fai;
      return handOver(dead, heir, titles, vassals, true, notable, `A linhagem de ${fullName(dead)} extinguiu-se. ${fullName(heir)} toma o poder em ${deN(prim.n)}.`);
    }
    const main = heirs[0];
    const kids = heirs.filter(h => (h.father === dead.id || h.mother === dead.id) && h !== main).slice(0, 3);
    let assignments = new Map();
    const splitChance = law === 'partition' ? 1 : (GOV[gk].split || 0);
    if (kids.length && chance(splitChance)) {
      const all = [main, ...kids];
      const counties = titles.filter(k => T(k).t === 'c');
      const high = titles.filter(k => T(k).t !== 'c');
      for (const k of all) assignments.set(k, []);
      assignments.get(main).push(...high.slice(0, 1));
      high.slice(1).forEach((k, i) => assignments.get(all[(i + 1) % all.length]).push(k));
      const capK = prim.cap && counties.includes(prim.cap) ? prim.cap : counties[0];
      let rr = 1;
      for (const k of counties) {
        if (k === capK) { assignments.get(main).push(k); continue; }
        const duchy = T(T(k).p);
        let target = null;
        for (const [h, ts] of assignments) if (duchy && ts.includes(duchy.k)) target = h;
        if (!target) { target = all[rr % all.length]; rr++; }
        assignments.get(target).push(k);
      }
    } else assignments.set(main, titles);
    const mainHadLiege = main.liege && main.titles.length;
    for (const [h, ts] of assignments) for (const k of ts) setHolder(k, h.id);
    if (wasIndependent) setLiege(main, null);
    else if (!mainHadLiege) setLiege(main, dead.liege);
    const mainTier = tierOf(main);
    for (const [h] of assignments) {
      if (h === main || !h.titles.length) continue;
      if (tierOf(h) < mainTier && GOV[gk].vassals) setLiege(h, main.id); else setLiege(h, wasIndependent ? null : dead.liege);
      h.lastSucc = w.year;
      if (!h.liege) { addRel(h.id, main.id, -20); const pp = primaryTitle(h); if (pp && !pp.gov) pp.gov = gk; }
    }
    for (const v of vassals) { if (v === main || assignments.has(v)) continue; setLiege(v, main.id); }
    main.lastSucc = w.year;
    if (wasIndependent) inheritDiplomacy(dead.id, main.id);
    if (notable) {
      const others = [...assignments.keys()].filter(h => h !== main && h.titles.length);
      let txt = `${styledName(main)} sucede a ${fullName(dead)}.`;
      if (others.length) txt += ` O reino é repartido com ${others.map(fullName).join(', ')}.`;
      chron('succession', txt, { c: [dead.id, main.id, ...others.map(o => o.id)], t: [prim.k] }, TIER[prim.t] >= 3 ? 2 : 1);
    }
  }
  function handOver(dead, heir, titles, vassals, wasIndependent, notable, text, nonDyn) {
    const prim = primaryTitle(dead);
    for (const k of titles) setHolder(k, heir.id);
    for (const v of vassals) if (v !== heir) setLiege(v, heir.id);
    if (wasIndependent) setLiege(heir, null); else setLiege(heir, dead.liege);
    heir.lastSucc = w.year; heir.termStart = w.year;
    if (wasIndependent) inheritDiplomacy(dead.id, heir.id);
    if (notable) chron('succession', text, { c: [dead.id, heir.id], t: prim ? [prim.k] : [] }, prim && TIER[prim.t] >= 3 ? 2 : 1);
  }

  function die(ch, cause) {
    if (!alive(ch)) return;
    if (ch.canonUntil && w.year < ch.canonUntil && !w._scripted) return;     // a canonical life is not over yet
    ch.dead = now(); ch.cause = cause;
    const sp = getC(ch.spouse);
    if (sp && sp.spouse === ch.id) sp.spouse = null;
    if (ch.titles.length) {
      const p = primaryTitle(ch);
      const sz = (w.sub && w.sub.get(ch.id)) || 1;
      const big = TIER[p.t] >= 3 || sz >= 6;
      if (big && !ch.liege) chron('death', `Morreu ${styledName(ch)}, com ${fmtAge(ageOf(ch))} (${causePT(cause)}).`, { c: [ch.id] }, TIER[p.t] >= 3 ? 2 : 1);
      succeed(ch);
    }
    if (w.sub && w.sub.has(ch.id)) for (const v of (w.landed || w.living)) if (v.liege === ch.id && v.dead == null) { v.liege = null; w.dirty = true; }
    if (ch.plan) ch.plan = null;
  }
  function causePT(c) {
    return { natural: 'causas naturais', old: 'velhice', child: 'doença na infância', disease: 'doença', battle: 'em batalha',
      plague: 'peste', murder: 'assassinado(a)', execution: 'executado(a)', accident: 'acidente', tempest: 'tempestade', uprising: 'na revolta' }[c] || c;
  }

  // ------------------------------------------------------------ yearly: demography
  function yearDemography() {
    const ys = [];
    for (const ch of w.living) {
      if (!alive(ch)) continue;
      const a = ageOf(ch);
      const d = demo[ch.race] || demo.human;
      if (ch.life >= 0 && a >= ch.life) { ys.push([ch, a > d.life ? 'old' : 'natural']); continue; }
      const scale = d.immortal ? 0.6 : Math.min(1, 70 / Math.max(70, d.life));
      let hz = a < 5 ? 0.025 * (d.adult > 16 ? 16 / d.adult : 1) : 0.0035 * scale;
      if (d.immortal) hz = 0.002;
      if (chance(hz)) ys.push([ch, a < 5 ? 'child' : chance(0.5) ? 'disease' : 'accident']);
    }
    for (const [ch, c] of ys) die(ch, c);
    for (const mom of w.living) {
      if (!mom.fem || !alive(mom) || !mom.spouse) continue;
      const dad = getC(mom.spouse); if (!alive(dad)) continue;
      if (prof(mom.race).breeds === false || prof(dad.race).breeds === false) continue;
      const d = demo[mom.race] || demo.human;
      const a = ageOf(mom);
      if (a < d.adult || a > d.fertEnd) continue;
      const da = demo[dad.race] || demo.human;
      if (ageOf(dad) < da.adult) continue;
      const p = d.rate * raceCompat(mom.race, dad.race) * (1 / (1 + mom.kids.length * 0.45)) * S.growth;
      if (chance(p)) birth(mom, dad);
    }
  }
  function raceCompat(a, b) {
    if (a === b) return 1;
    if (ELVES.has(a) && ELVES.has(b)) return 1;
    if (HUMANLIKE.has(a) && HUMANLIKE.has(b)) return 0.85;
    if ((ELVES.has(a) && HUMANLIKE.has(b)) || (ELVES.has(b) && HUMANLIKE.has(a))) return 0.5;
    if (a === 'giant' || b === 'giant' || a === 'half_giant' || b === 'half_giant') return 0.4;
    if (['dwarf', 'fhuarve'].includes(a) && ['dwarf', 'fhuarve'].includes(b)) return 0.9;
    if (['goblin', 'hobgoblin', 'bugbear'].includes(a) && ['goblin', 'hobgoblin', 'bugbear'].includes(b)) return 0.8;
    return 0.15;
  }
  // mod v0.9.14: half-elves come only from an elf with a human, a Grey Heraclid or a half-elf; two elven peoples make an elf
  const HALF_ELF_KIN = new Set(['human', 'grey_heraclid', 'half_elf']);
  function childRace(m, f) {
    if ((ELVES.has(m.race) && HALF_ELF_KIN.has(f.race)) || (ELVES.has(f.race) && HALF_ELF_KIN.has(m.race))) return 'half_elf';
    if ((m.race === 'giant') !== (f.race === 'giant')) return 'half_giant';
    return chance(0.5) ? m.race : f.race;
  }
  function birth(mom, dad) {
    const matri = mom.titles.length > 0 && dad.titles.length === 0;
    const base = matri ? mom : dad;
    let race = childRace(mom, dad);
    if (race !== 'half_elf' && race !== 'half_giant' && mom.race !== dad.race && (accepts(base.cul, base.race) || (ELVES.has(mom.race) && ELVES.has(dad.race)))) race = base.race;
    const kid = makeChar({ fem: chance(0.5), cul: base.cul, fai: base.fai, race, father: dad.id, mother: mom.id,
      dyn: base.dyn || mom.dyn || dad.dyn, born: now() });
    mom.kids.push(kid.id); dad.kids.push(kid.id);
    return kid;
  }
  function blood(ch) {
    if (ch.titles.length) return true;
    for (const n of [getC(ch.father), getC(ch.mother)]) if (n && alive(n) && n.titles.length) return true;
    for (const k of ch.kids) { const c = getC(k); if (c && alive(c) && c.titles.length) return true; }
    const gp = [getC(ch.father), getC(ch.mother)].filter(Boolean);
    for (const p of gp) { const g = getC(p.father); if (g && alive(g) && g.titles.length) return true; }
    for (const p of gp) for (const s of p.kids) { const c = getC(s); if (c && c !== ch && alive(c) && c.titles.length) return true; }
    return false;
  }
  function isRelevant(ch) {
    if (ch.canonUntil && w.year < ch.canonUntil) return true;      // canonical lives stay in the story
    if (blood(ch)) return true;
    const sp = getC(ch.spouse);
    if (sp && alive(sp) && blood(sp)) return true;
    if (ch.court && alive(getC(ch.court))) return true;
    return false;
  }
  function prune() {
    for (const ch of w.living) if (alive(ch) && isAdult(ch) && !isRelevant(ch)) {
      ch.gone = w.year;
      const sp = getC(ch.spouse); if (sp && sp.spouse === ch.id) sp.spouse = null;
    }
    w.living = w.living.filter(c => c.dead == null && !c.gone);
    w.dirty = true;
    if (w.chars.size > 12000) {
      for (const [id, ch] of w.chars) {
        if (ch.dead == null && !ch.gone) continue;
        const keepKids = ch.kids.some(k => { const c = getC(k); return c && (c.wasLanded || c.dead == null); });
        const since = now() - (ch.dead != null ? ch.dead : ch.gone);
        if (!ch.wasLanded && !keepKids) w.chars.delete(id);
        else if (ch.wasLanded && !keepKids && (((ch.maxTier || 1) < 2 && since > 150) || ((ch.maxTier || 1) < 3 && since > 400))) w.chars.delete(id);
      }
    }
  }
  function yearMarriages() {
    const pool = { m: [], f: [] };
    for (const ch of w.living) {
      if (!alive(ch) || ch.spouse || !isAdult(ch)) continue;
      const d = demo[ch.race] || demo.human;
      if (!d.immortal && ageOf(ch) > d.fertEnd * 1.4 + 5) continue;
      (ch.fem ? pool.f : pool.m).push(ch);
    }
    const seekers = [];
    for (const ch of [...pool.m, ...pool.f]) if (chance(ch.titles.length ? 0.55 : (isRelevant(ch) ? 0.3 : 0.05))) seekers.push(ch);
    for (const ch of seekers) {
      if (ch.spouse) continue;
      const cand = ch.fem ? pool.m : pool.f;
      let best = null, bs = 0;
      for (let i = 0; i < Math.min(40, cand.length); i++) {
        const o = cand[Math.floor(R() * cand.length)];
        if (o.spouse || o === ch || related(ch, o)) continue;
        let s = 10;
        const comp = raceCompat(o.race, ch.race);
        if (o.race === ch.race) s += 30; else s += comp >= 0.5 ? 12 : comp >= 0.3 ? 0 : -25;
        if (o.cul === ch.cul) s += 25; else if (ch.cul === 'og_myndorian') s -= 40;
        if (o.fai === ch.fai) s += 10;
        if (o.titles.length && ch.titles.length) {
          s += 10;
          const A = topLiege(o), B = topLiege(ch);
          if (A !== B) { const rel = relation(A, B); if (rel < -30) s -= 40; if (hasTrait(A, 'perjurer') || hasTrait(B, 'perjurer')) s -= 30; }
        }
        const lifeA = (demo[ch.race] || demo.human).life || 500, lifeB = (demo[o.race] || demo.human).life || 500;
        s -= Math.abs(ageOf(ch) / lifeA - ageOf(o) / lifeB) * 120;
        if (s > bs) { bs = s; best = o; }
      }
      if (best && bs > 35) { marry(ch, best); if (ch.titles.length && best.titles.length) { const A = topLiege(ch), B = topLiege(best); if (A !== B) addRel(A.id, B.id, 20); } }
      else if (ch.titles.length || chance(0.5)) {
        const d = demo[ch.race] || demo.human;
        const span = d.immortal ? 60 : Math.max(4, (d.life || 70) * 0.08);
        const sp = makeChar({ fem: !ch.fem, cul: ch.cul, fai: ch.fai, race: prof(ch.race).breeds === false ? 'human' : ch.race, born: ch.born + gauss(0, span) * 0.6 });
        if (ageOf(sp) < (demo[sp.race] || d).adult) sp.born = now() - (demo[sp.race] || d).adult - R() * 3;
        if (chance(0.5)) sp.dyn = newDynasty(ch.cul);
        marry(ch, sp);
      }
    }
  }
  function related(a, b) {
    if (a.father && (a.father === b.father || a.father === b.id)) return true;
    if (a.mother && (a.mother === b.mother || a.mother === b.id)) return true;
    if (b.father === a.id || b.mother === a.id) return true;
    return false;
  }

  // ------------------------------------------------------------ yearly: populations, economy, culture
  function yearPopulation() {
    const conv = S.conversion;
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i];
      if (c.hidden || c.wild) continue;
      const cap = c.capC = capacity(c);
      const pressure = c.pop / Math.max(1, cap);
      for (const g of c.pops) {
        const p = prof(g.r);
        const h = habitat(g.r, c);
        const rate = 0.012 * p.growth * S.growth * (h >= 1 ? 1 : 0.4 + 0.6 * h) * (c.holder ? 1 : 0.5);
        g.n = Math.max(0, g.n + g.n * rate * (1 - pressure) - (h < 0.4 ? g.n * 0.004 : 0));
      }
      // migration toward emptier neighbouring lands (humans spread fastest; nomads roam)
      if (c.nb.length || c.wnb.length) {
        const j = c.wnb.length && (!c.nb.length || chance(0.35)) ? pick(c.wnb) : pick(c.nb), o = w.counties[j];
        if (!o.hidden && !o.wild) {
          const oc = o.capC || capacity(o), op = o.pop / Math.max(1, oc);
          if (op < pressure - 0.08) {
            for (const g of c.pops) {
              const p = prof(g.r);
              const welcome = !o.holder || o.pops.some(x => (x.r === g.r || x.c === g.c) && x.n > o.pop * 0.03) || accepts(o.cul, g.r);
              if (!welcome || o.pops.some(x => clash(x.r, g.r) && x.n > 1)) continue;
              if (o.under && (!p.aquatic || habitat(g.r, o) < 0.3)) continue;      // seas not yet reached stay empty
              const mob = (g.r === 'human' ? 0.014 : 0.008) * (p.nomadic ? 2 : 1) * (habitat(g.r, o) >= 0.8 ? 1 : 0.2);
              const mv = g.n * mob * Math.min(1, pressure - op);
              if (mv > 3) { g.n -= mv; addPop(o, g.r, g.c, mv, g.f); }
            }
            derive(o);
          }
        }
      }
      // elves and dwarves do not share a land: the smaller of the two leaves for its own people's lands, or dwindles
      {
        let e = 0, d = 0; for (const g of c.pops) { if (ELVES0.has(g.r)) e += g.n; else if (DWARVES.has(g.r)) d += g.n; }
        if (e > 0 && d > 0) {
          const leavers = e < d ? ELVES0 : DWARVES;
          const dest = c.nb.map(j => w.counties[j]).filter(o => !o.hidden && !o.wild && !o.pops.some(x => clash(x.r, [...leavers][0]) && x.n > 1));
          for (const g of c.pops) if (leavers.has(g.r)) {
            const mv = Math.max(g.n * 0.06, Math.min(g.n, 20));
            g.n -= mv;
            if (dest.length) { const o = pick(dest); addPop(o, g.r, g.c, mv * 0.8, g.f); derive(o); }
          }
        }
      }
      // mixing: elves and humans living together give rise to half-elves; giants and others to half-giants
      let el = 0, hu = 0, gi = 0, other = 0;
      for (const g of c.pops) { if (ELVES.has(g.r)) el += g.n; else if (g.r === 'human') hu += g.n; else if (g.r === 'giant') gi += g.n; else other += g.n; }
      if (el > c.pop * 0.08 && hu > c.pop * 0.08) { const cu = cultureFor('half_elf', c.cul, c); addPop(c, 'half_elf', cu, Math.min(el, hu) * 0.003); }
      if (gi > 0 && (hu + other) > c.pop * 0.2) addPop(c, 'half_giant', cultureFor('half_giant', c.cul, c), gi * 0.004);
      // assimilation into the ruler's culture (any race can adopt a culture; slower for other peoples)
      const h = getC(c.holder);
      if (h) {
        const top = topLiege(h) || h;
        const rc = h.cul;
        for (const g of c.pops.slice()) {
          if (g.c !== rc) {
            if (!accepts(rc, g.r)) continue;          // a people only adopts a culture that can be theirs
            const sameRace = g.r === h.race || g.r === top.race;
            const share = g.n / Math.max(1, c.pop);
            const r = 0.004 * conv * (1 + (h.st[0] + h.st[4]) / 25) * (sameRace ? 1 : 0.55) * (c.cul === rc ? 1.6 : 1) * (share < 0.2 ? 1.5 : 1) * (NATION_HOME.get(ci0(c)) === g.c ? 0.3 : 1);   // a nation's people hold on to their homeland
            const mv = g.n * r;
            if (mv > 1) { g.n -= mv; addPop(c, g.r, rc, mv, cultureFaith(rc)); w.conversions = (w.conversions || 0) + 1; }
          } else if (g.f !== h.fai && h.fai && faithFits(h.fai, g.c)) {
            // the ruler's faith spreads slowly among people of the ruler's own culture
            const mv = g.n * 0.002 * conv * (1 + h.st[4] / 12) * (g.f && g.f === peopleFaith(g.c) ? 0.1 : 1);
            if (mv > 1) { g.n -= mv; addPop(c, g.r, g.c, mv, h.fai); }
          }
        }
      }
      tidyPops(c);
    }
  }
  function yearEconomy() {
    refreshRealms();
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i];
      if (c.hidden || c.wild || !c.holder) continue;
      const h = getC(c.holder);
      if (!c.occ) c.dev = Math.min(100, c.dev + 0.04 + 0.012 * c.river + (h ? Math.max(0, h.st[2] - 5) * 0.015 : 0));
      let econ = 0; for (const g of c.pops) econ += g.n * prof(g.r).econ;
      const rr = w.realms.get(w.realmOf[i]);
      const inc = econ / 2500 * (GOV[rr && rr.gov] || GOV.feudal).econ * RIVER_TRADE[c.river];
      if (h) h.gold += inc;
      if (h && h.liege) { const l = getC(h.liege); if (l) { l.gold += inc * 0.2; h.gold -= inc * 0.2; } }
    }
    for (const ch of w.living) if (ch.titles.length) {
      ch.gold = Math.min(ch.gold, 6000);
      if (ch.exh) ch.exh = Math.max(0, ch.exh - 0.12);
      if (ch.infamy) ch.infamy = Math.max(0, ch.infamy - 1.5);
      if (ch.disc && !ch.liege) ch.disc = 0;
    }
    // relation memories fade
    if (w.year % 3 === 0) for (const [k, v] of w.rel) { const nv = v * 0.9; if (Math.abs(nv) < 1) w.rel.delete(k); else w.rel.set(k, nv); }
  }

  // ------------------------------------------------------------ titles, vassals, statehood
  function demesneLimit(ch) {
    const g = govOf(topLiege(ch) || ch);
    if (!g.vassals) return 1e9;
    return 3 + Math.floor(ch.st[2] / 4) + Math.max(0, tierOf(ch) - 2) + (g.demesne || 0);
  }
  const inOrk = ch => { const cap = ch && capitalCounty(ch); return !!(cap && ORKISH.has(cap.i)); };
  const orcish = r => r === 'orc' || r === 'goblin' || r === 'hobgoblin' || r === 'bugbear';
  // the orc clans never become one nation: big holdings break into clans, vassals go their own way, no greater titles
  function breakOrkish(quiet) {
    if (!ORKISH.size) return;
    refreshRealms();
    let broken = 0;
    for (const [id, r] of [...w.realms]) {
      const top = getC(id); if (!top) continue;
      const ork = r.counties.filter(ci => ORKISH.has(ci));
      if (!ork.length) continue;
      if (inOrk(top)) {
        // keep the clan's seat and one neighbour at most
        const cap = capitalCounty(top);
        const keep = new Set([cap.i]);
        for (const j of cap.nb) if (keep.size < ORK_MAX && w.realmOf[j] === id && ORKISH.has(j) && w.counties[j].holder === top.id) keep.add(j);
        for (const ci of r.counties) {
          if (keep.has(ci)) continue;
          const c = w.counties[ci];
          const h = getC(c.holder);
          let chief = h && h !== top && alive(h) ? h : null;
          if (!chief) { chief = makeLocalRuler(c, { race: 'orc', cul: 'og_fhuartyrian_orc' }); setHolder(c.k, chief.id); }
          setLiege(chief, null);
          broken++;
        }
        for (const k of top.titles.slice()) { const t = T(k); if (t.t !== 'c' && t.dj.length && t.dj.every(ci => ORKISH.has(ci))) setHolder(k, null); }
        for (const v of w.living) if (v.liege === id) { setLiege(v, null); broken++; }
      }
    }
    // the clans hold only their counties
    for (const [id] of w.realms) { const top = getC(id); if (top && inOrk(top)) { const p = primaryTitle(top); if (p && p.t === 'c') p.gov = 'clan'; } }
    if (broken) { w.dirty = true; refreshRealms(); if (!quiet && broken >= 3) chron('title', `Os clãs orcs do Orkish Territory recusam qualquer senhor comum: ${broken} chefes voltam a ser independentes.`, {}, 1); }
  }
  function yearTitles() {
    refreshRealms();
    if (w.year % 2 === 0) for (const t of w.titles.values()) {
      if (t.t === 'c' || !t.dj.length || t.dyn || t.nodj) continue;
      if (t.dj.every(ci => ORKISH.has(ci))) continue;             // no duke or king over the orc clans
      const counts = new Map();
      let visible = 0;
      for (const ci of t.dj) {
        const c = w.counties[ci];
        if (c.hidden) continue;
        visible++;
        if (t.t === 'd') { if (c.holder) counts.set(c.holder, (counts.get(c.holder) || 0) + 1); }
        else { const r = w.realmOf[ci]; if (r) counts.set(r, (counts.get(r) || 0) + 1); }
      }
      if (!visible) continue;
      let bestId = null, bestN = 0;
      for (const [id, n] of counts) if (n > bestN) { bestN = n; bestId = id; }
      if (!bestId) continue;
      const share = bestN / visible;
      const best = getC(bestId);
      if (!alive(best)) continue;
      const g = govOf(topLiege(best) || best);
      if (TIER[t.t] > maxTierOf(topLiege(best) || best)) continue;
      if (loreActive() && (LORE_EXTINCT.includes(t.k) || loreKeyOf((topLiege(best) || best).id))) continue;   // the nations of today keep their own crowns
      if (t.t === 'e') { const ks = t.kids.filter(k => { const kt = T(k); const kh = kt && getC(kt.holder); return kh && topLiege(kh) === best; }); if (ks.length < 2) continue; }
      const need = t.t === 'd' ? 0.5 : t.t === 'k' ? 0.6 : 0.55;
      const minN = t.t === 'd' ? 2 : t.t === 'k' ? 5 : 15;
      const holder = getC(t.holder);
      if (t.t !== 'd' && best.liege) continue;
      if (t.t === 'e' && tierOf(best) < 3) continue;
      if (holder && alive(holder)) {
        if (holder === best) continue;
        const hold = counts.get(holder.id) || 0;
        if (share >= 0.75 && bestN >= minN && hold / visible < 0.1) {
          if (t.t !== 'd' && topLiege(holder) === best) continue;
          const oldPrim = primaryTitle(best);
          setHolder(t.k, best.id);
          if (!t.gov && oldPrim) t.gov = oldPrim.gov || govKey(best);
          if (oldPrim && TIER[t.t] > TIER[oldPrim.t] && !best.liege) t.alias = titleName(oldPrim);
          if (t.t !== 'd') chron('title', `${styledName(best)} usurpa o título de ${deN(t.n)}.`, { c: [best.id], t: [t.k] }, 2);
        }
        continue;
      }
      if (share >= need && bestN >= minN && (t.t === 'd' ? tierOf(best) <= 2 : TIER[t.t] >= tierOf(best))) {
        if (t.t === 'd' && tierOf(best) >= 3 && best.titles.filter(k => T(k).t === 'd').length >= 2) continue;
        const oldPrim = primaryTitle(best);
        const oldGov = govKey(best);
        const oldName = oldPrim ? titleName(oldPrim) : null;
        setHolder(t.k, best.id);
        t.created = w.year;
        t.gov = oldPrim && oldPrim.gov ? oldPrim.gov : oldGov;
        // the realm keeps its own name (Myndor stays Myndor); the de jure title only raises its rank
        if (oldName && !best.liege && TIER[t.t] > TIER[oldPrim.t] && oldName !== deN(t.n)) t.alias = oldName;
        if (t.t !== 'd') {
          const txt = oldPrim && TIER[t.t] <= TIER[oldPrim.t] ? `${styledName(best)} acrescenta aos seus títulos o de ${deN(t.n)}.`
            : t.alias ? `${fullName(best)} reclama o título de ${deN(t.n)} — ${t.alias} sobe de categoria: ${realmName(best)}.`
            : `${fullName(best)} reclama o título de ${deN(t.n)}: nasce o ${realmName(best)}.`;
          chron('title', txt, { c: [best.id], t: [t.k] }, t.t === 'e' ? 3 : 2);
        }
      }
    }
    for (const ch of w.living) {
      if (!ch.titles.length) continue;
      if (!ch.titles.some(k => T(k).ci)) {
        const p = primaryTitle(ch);
        if (TIER[p.t] >= 3 && !ch.liege) chron('title', `${realmName(ch)} desaparece: ${fullName(ch)} já não governa quaisquer terras.`, { c: [ch.id], t: [p.k] }, 2);
        for (const k of ch.titles.slice()) setHolder(k, null);
        for (const v of w.living) if (v.liege === ch.id) setLiege(v, null);
        setLiege(ch, null);
      }
    }
    refreshRealms();
    // statehood: scattered human communities organise into their traditional form of government
    for (const [id, r] of w.realms) {
      const top = getC(id); if (!top) continue;
      const p = primaryTitle(top); if (!p) continue;
      if (!PRESTATE.has(top.cul)) continue;
      const dg = defaultGov(top.cul);
      if (!(govKey(top) === 'tribal' || (govKey(top) === 'feudal' && dg !== 'feudal' && dg !== 'imperial'))) continue;
      const devAvg = r.counties.reduce((s, ci) => s + w.counties[ci].dev, 0) / r.counties.length;
      if (r.counties.length >= 4 && devAvg >= 12 && w.year >= 25 && chance(0.15)) {
        p.gov = defaultGov(top.cul);
        if (p.gov === 'imperial' && r.counties.length < 25) p.gov = 'feudal';
        chron('title', `Os ${w.cultures[top.cul].name} de ${deN(p.n)} deixam de ser comunidades dispersas: organizam-se como ${GOV[p.gov].name.toLowerCase()} (${realmName(top)}).`, { c: [id], t: [p.k] }, 2);
      }
    }
    // peoples with an imperial tradition become bureaucratic empires only once they are large
    for (const [id, r] of w.realms) {
      const top = getC(id); if (!top) continue; const p = primaryTitle(top); if (!p) continue;
      if (p.gov === 'feudal' && defaultGov(top.cul) === 'imperial' && r.counties.length >= 30 && chance(0.2)) { p.gov = 'imperial'; chron('title', `${realmName(top)} torna-se um império burocrático.`, { c: [id], t: [p.k] }, 2); }
      else if (p.gov === 'imperial' && r.counties.length < 12 && chance(0.1)) p.gov = 'feudal';
    }
    // de jure drift
    for (const ch of w.living) {
      if (!ch.titles.length || !ch.liege) continue;
      const p = primaryTitle(ch);
      const parentT = T(p.p);
      if (!parentT || !parentT.holder || parentT.holder === ch.id || parentT.holder === ch.liege) continue;
      const ph = getC(parentT.holder);
      if (!alive(ph) || topLiege(ph) !== topLiege(ch) || tierOf(ph) <= tierOf(ch)) continue;
      let x = ph, n = 0, bad = false; while (x && n < 12) { if (x.id === ch.id) { bad = true; break; } x = getC(x.liege); n++; }
      if (!bad) setLiege(ch, ph.id);
    }
    // demesne overflow → grants to vassals (only governments with vassals)
    for (const ch of w.living) {
      if (!ch.titles.length) continue;
      const counties = ch.titles.filter(k => T(k).t === 'c');
      const lim = demesneLimit(ch);
      if (counties.length <= lim) continue;
      const capC = capitalCounty(ch) || w.counties[T(counties[0]).ci];
      const far = counties.filter(k => T(k).ci !== capC.i).map(k => w.counties[T(k).ci])
        .sort((a, b) => Math.hypot(b.x - capC.x, b.y - capC.y) - Math.hypot(a.x - capC.x, a.y - capC.y));
      let excess = counties.length - lim;
      for (const c of far) {
        if (excess <= 0) break;
        const duchy = T(c.d);
        let g = duchy && duchy.holder && duchy.holder !== ch.id ? getC(duchy.holder) : null;
        if (g && (!alive(g) || topLiege(g) !== topLiege(ch))) g = null;
        if (!g) g = findGrantee(ch, c);
        setHolder(c.k, g.id);
        if (!g.liege && g !== ch) setLiege(g, ch.id);
        excess--;
      }
    }
    for (const ch of w.living) {
      if (tierOf(ch) < 3) continue;
      const ds = ch.titles.filter(k => T(k).t === 'd');
      if (ds.length <= 2) continue;
      const capC = capitalCounty(ch);
      const capD = capC ? capC.d : null;
      for (const dk of ds) {
        if (dk === capD) continue;
        if (ch.titles.filter(k => T(k).t === 'd').length <= 2) break;
        const d = T(dk);
        const cnt = new Map();
        for (const ci of d.dj) { const h = w.counties[ci].holder; if (h && h !== ch.id) cnt.set(h, (cnt.get(h) || 0) + 1); }
        let best = null, bn = 0; for (const [id, n] of cnt) if (n > bn) { bn = n; best = getC(id); }
        if (best && alive(best) && topLiege(best) === topLiege(ch) && tierOf(best) <= 1) { setHolder(dk, best.id); setLiege(best, ch.id); }
      }
    }
  }
  function findGrantee(ch, c) {
    if (w.forbidden && w.forbidden.length && ch.titles.includes('k_myndor')) {
      const f = w.forbidden.map(getC).find(x => x && alive(x) && !x.titles.length);
      if (f && chance(0.5)) return f;
    }
    const fam = [];
    for (const k of ch.kids) { const x = getC(k); if (alive(x) && isAdult(x) && !x.titles.length) fam.push(x); }
    const f = getC(ch.father);
    if (f) for (const k of f.kids) { const x = getC(k); if (x && x !== ch && alive(x) && isAdult(x) && !x.titles.length) fam.push(x); }
    if (fam.length && chance(0.7)) return fam[0];
    // a local notable: either of the ruler's people or of the people who live there
    const local = chance(0.5);
    const g = makeLocalRuler(c, local ? {} : { cul: ch.cul, race: ch.race });
    g.fai = chance(0.7) && faithFits(ch.fai, g.cul) ? ch.fai : (faithFits(c.fai, g.cul) ? c.fai : cultureFaith(g.cul) || g.fai);
    return g;
  }

  // ------------------------------------------------------------ elections (republics and leagues)
  function yearElections() {
    for (const [id] of w.realms) {
      const top = getC(id); if (!top || !alive(top) || !top.titles.length) continue;
      const g = govOf(top);
      if (!g.term) continue;
      if (top.termStart == null) top.termStart = w.year;
      if (w.year - top.termStart < g.term) continue;
      if (inWar(id)) continue;
      const prim = primaryTitle(top);
      if (chance(0.25 + top.st[0] / 60)) { top.termStart = w.year; chron('election', `${fullName(top)} é reeleito(a) ${g.ruler[top.fem ? 1 : 0]} de ${deN(prim.n)}.`, { c: [id], t: [prim.k] }, 1); continue; }
      const heir = electNew(top, 'election');
      if (heir === top) { top.termStart = w.year; continue; }
      const titles = top.titles.slice();
      const vassals = vassalsOf(top);
      handOver(top, heir, titles, vassals, true, true, `Fim do mandato de ${fullName(top)}: ${fullName(heir)} é eleito(a) ${g.ruler[heir.fem ? 1 : 0]} de ${deN(prim.n)}.`);
      top.court = null;
    }
  }

  // ------------------------------------------------------------ opinion, discontent and revolts
  function opinion(v, l) {
    let o = 0;
    o += v.cul === l.cul ? 15 : -12;
    o += v.fai === l.fai ? 12 : (w.faiths[v.fai] && w.faiths[l.fai] && w.faiths[v.fai].religion === w.faiths[l.fai].religion ? -5 : -25);
    o += v.race === l.race ? 4 : (v.cul === l.cul ? 0 : -6);
    if (v.cul === 'og_myndorian' && l.cul !== 'og_myndorian') o -= 40;
    if (v.dyn && v.dyn === l.dyn) o += 25;
    o += (l.st[0] - 7) * 2.5;
    if (w.year - l.lastSucc < 6) o -= 15;
    if (hasTrait(l, 'just')) o += 6; if (hasTrait(l, 'arbitrary')) o -= 8;
    if (hasTrait(l, 'perjurer')) o -= 25;
    if (hasTrait(v, 'ambitious')) o -= 12; if (hasTrait(v, 'content')) o += 12;
    if (w.year < 100) o += 15;                                         // the aftermath of the Tempest: loyal vassals
    if (v.bound && l.titles.includes('k_myndor') && !w.flags.eclipse) o += 25;   // bound by Myndor's rites
    o += relMem(v.id, l.id) * 0.5;
    const r = w.realms.get(l.id);
    if (r) o -= Math.max(0, r.counties.length - 30) / 3;
    return o;
  }
  function yearRevolts() {
    refreshRealms();
    for (const [id, r] of w.realms) {
      const top = getC(id);
      if (!top || r.counties.length < 4) continue;
      const g = govOf(top);
      if (w.wars.some(x => x.cb === 'independence' && x.def === id)) continue;
      const total = r.counties.length;
      for (const v of w.landed) {
        if (v.liege !== id || v.dead != null) continue;
        const sz = w.sub.get(v.id) || 0;
        if (sz < 2) continue;
        const op = opinion(v, top);
        // discontent builds up over years; only lasting grievances lead to rebellion
        if (op < -12) v.disc = (v.disc || 0) + 1; else v.disc = Math.max(0, (v.disc || 0) - 2);
        const need = Math.round(3 + patience(v) * 2);
        if (v.disc < need) continue;
        const hon = honor(v);
        const p = 0.06 * S.revolts * g.revolt * restraint() * Math.min(3, -op / 25) * (sz / total > 0.12 ? 1 : 0.25) * (hon > 70 ? 0.4 : 1) * intrigue(v, top);
        if (!chance(p)) continue;
        const rebels = [v.id];
        for (const o of w.landed) {
          if (o === v || o.liege !== id || o.dead != null) continue;
          if ((w.sub.get(o.id) || 0) < 1) continue;
          if ((o.disc || 0) >= 2 && opinion(o, top) < -5 && chance(0.7)) rebels.push(o.id);
        }
        const war = declareWar(v, top, 'independence', []);
        war.rebels = rebels;
        if (rebels.length > 1 && war.big) chron('war', `${rebels.length} vassalos juntam-se à revolta contra ${styledName(top)}: ${rebels.slice(1, 6).map(x => fullName(getC(x))).join(', ')}${rebels.length > 6 ? '…' : ''}.`, { c: rebels.slice(0, 8), w: [war.id] }, 1);
        break;
      }
    }
  }

  // loose polities (clans, tribes, nomads, warlords) fall apart when they grow too big
  function yearFragmentation() {
    breakOrkish(false);
    // elven rulers do not keep other peoples' lands for long: where neither their people nor their culture took root, the land breaks away
    refreshRealms();
    for (const [id, r] of [...w.realms]) {
      const top = getC(id); if (!top || !(ELVES0.has(top.race) || top.race === 'vampire') || r.counties.length < 3 || loreActive()) continue;
      const capC0e = capitalCounty(top);
      for (const ci of r.counties) {
        const c = w.counties[ci]; if (!c.pop || c.under || (capC0e && ci === capC0e.i)) continue;
        if (top.titles.includes('k_myndor') && MYN_DJ().has(ci)) continue;
        let mine = 0; for (const g of c.pops) if ((top.race === 'vampire' ? g.r === 'vampire' : ELVES0.has(g.r)) || g.c === top.cul) mine += g.n;
        if (mine > c.pop * 0.15 || !chance(0.012)) continue;
        const old = getC(c.holder);
        const lr = makeLocalRuler(c); setHolder(c.k, lr.id); setLiege(lr, null);
        if (old && old !== top && !old.titles.some(k => T(k).ci)) for (const k of old.titles.slice()) setHolder(k, null);
        addRel(lr.id, id, -20);
      }
    }
    refreshRealms();
    // outsiders do not keep the clan lands for long
    for (const ci of ORKISH) {
      const c = w.counties[ci]; if (!c.holder || !c.pop) continue;
      const top = getC(w.realmOf[ci]); if (!top || inOrk(top)) continue;
      const oc = c.pops.filter(g => orcish(g.r)).reduce((a, g) => a + g.n, 0);
      if (oc < c.pop * 0.5 || !chance(0.04)) continue;
      const old = getC(c.holder);
      const chief = makeLocalRuler(c, { race: 'orc', cul: 'og_fhuartyrian_orc' });
      setHolder(c.k, chief.id); setLiege(chief, null);
      if (old && old !== top && !old.titles.some(k => T(k).ci)) for (const k of old.titles.slice()) setHolder(k, null);
      addRel(chief.id, top.id, -40);
      chron('title', `Os clãs orcs expulsam ${realmName(top)} de ${c.n}: a terra volta a um chefe de clã.`, { c: [top.id, chief.id], k: [ci] }, 1);
    }
    refreshRealms();
    for (const [id, r] of [...w.realms]) {
      const top = getC(id); if (!top || atWar(id)) continue;
      if (loreActive() && loreKeyOf(id)) continue;                       // the nations of today hold together at the end of the age
      const msz = maxSizeOf(top);
      // lands where the ruling people cannot live and where neither their people nor their culture took root drift away
      const capC0 = capitalCounty(top);
      for (const ci of r.counties) {
        const c = w.counties[ci];
        if (capC0 && ci === capC0.i) continue;
        if (habitat(top.race, c) >= 0.5) continue;
        let mine = 0; for (const g2 of c.pops) if (g2.r === top.race || g2.c === top.cul) mine += g2.n;
        if (mine > c.pop * 0.15 || !chance(0.01)) continue;
        const lead = makeLocalRuler(c);
        const h = getC(c.holder);
        setHolder(c.k, lead.id); setLiege(lead, null);
        if (h && h !== top && !h.titles.some(k => T(k).ci)) for (const k of h.titles.slice()) setHolder(k, null);
        const pt = primaryTitle(lead); if (pt) pt.gov = PRESTATE.has(lead.cul) ? 'tribal' : defaultGov(lead.cul);
        addRel(lead.id, id, -20);
      }
      // lands far beyond what the realm cares about (an inheritance across the sea, a far-flung conquest) do not stay for long
      {
        const amb = ambition(top), home = homeRegions(top);
        const near = rg => home.has(rg) || (amb !== 'local' && [...home].some(h => REGION_ADJ[h] && REGION_ADJ[h].has(rg)));
        const outside = r.counties.filter(ci => !near(w.counties[ci].region) && (!capC0 || ci !== capC0.i));
        if (outside.length && chance(0.04)) {
          const rg = w.counties[pick(outside)].region;
          const part = outside.filter(ci => w.counties[ci].region === rg);
          // a vassal who holds lands there takes them all; otherwise a local lord rises
          let lead = null;
          for (const ci of part) { const h = getC(w.counties[ci].holder); if (h && h !== top && alive(h) && isAdult(h)) { lead = h; break; } }
          if (!lead) lead = makeLocalRuler(w.counties[part[0]]);
          for (const ci of part) { const c = w.counties[ci]; const h = getC(c.holder); if (h === lead) continue; setHolder(c.k, lead.id); if (h && h !== top && !h.titles.some(k => T(k).ci)) for (const k of h.titles.slice()) setHolder(k, null); }
          for (const k of lead.titles.slice()) { const t = T(k); if (t.ci && !part.includes(t.ci)) setHolder(k, top.id); }
          for (const v of w.living) if (v.liege === lead.id && !v.titles.some(k => T(k).ci && part.includes(T(k).ci))) setLiege(v, top.id);
          setLiege(lead, null);
          const pt = primaryTitle(lead); if (pt && !pt.gov) pt.gov = defaultGov(lead.cul);
          addRel(lead.id, id, -15);
          if (part.length >= 3) chron('title', `${realmName(top)} não consegue governar terras tão distantes: ${part.length} territórios em ${REGION_PT(rg)} seguem ${fullName(lead)} e tornam-se independentes.`, { c: [id, lead.id], k: part.slice(0, 6) }, 2);
          refreshRealms();
        }
      }
      if (msz >= 1e9 || r.counties.length <= msz) continue;
      if (!chance(0.12 * (r.counties.length / msz - 0.8))) continue;
      const capC = capitalCounty(top); if (!capC) continue;
      const far = r.counties.slice().sort((a, b) => Math.hypot(w.counties[b].x - capC.x, w.counties[b].y - capC.y) - Math.hypot(w.counties[a].x - capC.x, w.counties[a].y - capC.y))[0];
      const inR = new Set(r.counties), part = [far], seen = new Set([far]);
      const want = Math.max(2, Math.round(r.counties.length * (0.2 + R() * 0.2)));
      for (let k = 0; k < part.length && part.length < want; k++) for (const j of w.counties[part[k]].nb) if (inR.has(j) && !seen.has(j) && j !== capC.i && part.length < want) { seen.add(j); part.push(j); }
      const lead = makeLocalRuler(w.counties[far]);
      for (const ci of part) { const c = w.counties[ci]; const h = getC(c.holder); setHolder(c.k, lead.id); if (h && h !== top && !h.titles.some(k => T(k).ci)) for (const k of h.titles.slice()) setHolder(k, null); }
      setLiege(lead, null);
      const pt = primaryTitle(lead); if (pt) pt.gov = govKey(top);
      addRel(lead.id, id, -25);
      if (r.counties.length >= 12) chron('title', `${realmName(top)} parte-se: ${part.length} territórios seguem ${fullName(lead)} e formam ${realmName(lead)}.`, { c: [id, lead.id], k: part.slice(0, 6) }, 2);
    }
    // large realms without a fitting title raise one of their own
    if (w.year % 2) return;
    refreshRealms();
    for (const [id, r] of w.realms) {
      const top = getC(id); if (!top || top.liege) continue;
      if (loreActive() && loreKeyOf(id)) continue;
      const g = govOf(top); const p = primaryTitle(top); if (!p) continue;
      const tier = TIER[p.t];
      let nt = null;
      if (tier <= 2 && g.maxTier >= 3 && r.counties.length >= 22) nt = 'k';
      else if (tier === 3 && g.maxTier >= 4 && r.counties.length >= 70) nt = 'e';
      if (!nt) continue;
      const key = nt + '_x_' + p.k.slice(2);
      if (T(key) && T(key).holder) continue;
      const t = makeTitle(key, nt, p.n, p.c, r.counties, id, p.gov || govKey(top));
      t.created = w.year;
      chron('title', `${fullName(top)} eleva o seu domínio: nasce o ${realmName(top)} (${r.counties.length} territórios).`, { c: [id], t: [key] }, nt === 'e' ? 3 : 2);
    }
  }

  // ------------------------------------------------------------ wars
  function declareWar(att, def, cb, targets, o = {}) {
    refreshRealms();
    const war = { id: w.warSeq++, att: att.id, def: def.id, cb, targets: targets.slice(), occ: [], score: 0,
      start: now(), startY: w.year, name: o.name || '', aAll: [], dAll: [], bonusA: o.bonusA || 1, bonusD: o.bonusD || 1,
      minEnd: o.minEnd || null, forceEnd: o.forceEnd || null, forceResult: o.forceResult || null, canon: !!o.canon, betray: o.betray || null };
    if (cb !== 'independence') {
      // defenders: leagues, alliances and coalitions honour their word; marriage allies join if relations are good
      const dAll = new Set();
      for (const p of w.pacts) {
        if (!p.members.includes(def.id)) continue;
        if (p.type === 'league' || p.type === 'alliance') for (const m of p.members) if (m !== def.id && m !== att.id) dAll.add(m);
      }
      for (const p of w.pacts) if (p.type === 'coalition' && p.target === att.id && p.members.includes(def.id)) for (const m of p.members) if (m !== def.id) dAll.add(m);
      if (inOrk(def) && !inOrk(att)) {
        const clans = [...w.realms.keys()].map(getC).filter(c => c && c !== def && !c.liege && inOrk(c) && orcish(c.race));
        for (const c of clans) dAll.add(c.id);
        if (clans.length) {
          formPact('league', 'Liga dos Clãs', [def.id, ...clans.map(c => c.id)], w.year + 10);
          chron('diplo', `Os clãs orcs esquecem as suas rixas e formam uma liga temporária para defender o Orkish Territory de ${realmName(att)}.`, { c: [def.id, att.id] }, 1);
        }
      }
      for (const m of marriageAllies(def)) if (m !== att.id && relation(getC(m), def) > 10 && chance(0.6)) dAll.add(m);
      // attackers: formal allies join only against an enemy they dislike
      const aAll = new Set();
      for (const p of w.pacts) if ((p.type === 'alliance' || p.type === 'league') && p.members.includes(att.id)) for (const m of p.members) {
        if (m === att.id || dAll.has(m) || m === def.id) continue;
        if (relation(getC(m), def) < 0 && chance(0.5)) aAll.add(m);
      }
      war.aAll = [...aAll].filter(id => alive(getC(id)) && !getC(id).liege).slice(0, 4);
      war.dAll = [...dAll].filter(id => alive(getC(id)) && !getC(id).liege && !war.aAll.includes(id)).slice(0, 8);
    }
    if (!war.name) war.name = cb === 'independence'
      ? `Revolta de ${fullName(att)} contra ${realmName(def)}`
      : `${CB_PT[cb]}: ${realmName(att)} contra ${realmName(def)}`;
    w.wars.push(war);
    att.plan = null;
    addRel(att.id, def.id, -40);
    const ra = w.realms.get(att.id), rd = w.realms.get(def.id);
    war.big = war.canon || (cb === 'independence' ? (rd && rd.counties.length >= 10) : ((ra && ra.counties.length >= 5) || (rd && rd.counties.length >= 5) || tierOf(att) >= 3 || tierOf(def) >= 3));
    if (war.big) {
      let txt = `Guerra: ${war.name}.`;
      if (targets.length && cb !== 'independence') txt += ` Alvo: ${targets.slice(0, 4).map(i => w.counties[i].n).join(', ')}${targets.length > 4 ? '…' : ''}.`;
      if (war.aAll.length || war.dAll.length) txt += ` Aliados: ${[...war.aAll, ...war.dAll].map(id => fullName(getC(id))).join(', ')}.`;
      chron('war', txt, { c: [att.id, def.id], k: targets.slice(0, 6), w: [war.id] }, war.canon ? 3 : 2);
    }
    return war;
  }
  // Myndor's Ashen Peaks: very hard to take from the Dark Elves, above all the interior
  let ASH_SET = null, ASH_IN = null;
  let MYN_SET = null;
  const MYN_DJ = () => MYN_SET || (MYN_SET = new Set((T('k_myndor') || { dj: [] }).dj));
  // ------------------------------------------------------------ after the Eclipse: the Ashen Peaks remade
  const GOBLINOID = new Set(['bugbear', 'goblin', 'hobgoblin']);
  let MYN_HEART_SET = null;
  // the heart of the Ashen Peaks that Myndor keeps (its nation of today; else its own duchies)
  const MYN_HEART = () => MYN_HEART_SET || (MYN_HEART_SET = new Set((LORE_LAND.myndor && LORE_LAND.myndor.length) ? LORE_LAND.myndor : MYN_DJ()));
  // the lands of Korag (south-west) and of the Broken Kingdom (north-east), from the map of today or, without it, from the shape of the mountains
  function ASH_ZONE(key) {
    if (LORE_LAND[key] && LORE_LAND[key].length) return LORE_LAND[key];
    const ash = regionSplit('og_region_ashen_peaks', () => true); if (!ash.length) return [];
    const [cx, cy] = centroid(ash);
    return ash.filter(ci => !MYN_HEART().has(ci) && (key === 'korag' ? w.counties[ci].x < cx && w.counties[ci].y > cy : w.counties[ci].x > cx && w.counties[ci].y < cy));
  }
  function goblinShare(c) { let n = 0; for (const g of c.pops) if (GOBLINOID.has(g.r)) n += g.n; return n / Math.max(1, c.pop); }
  function ashenAfterEclipse() {
    if (!w.flags.eclipse || loreActive()) return;
    // a kingdom of warlords can fall apart; the pressure from the north builds up again and it is proclaimed anew
    if (w.flags.korag && !holderTop('k_korag') && chance(0.03)) EVENTS.korag();        // the clans unite again
    if (w.flags.broken) {                                    // a crown carried off by a realm of other lands is laid down
      const tk = loreTitleKey('broken_kingdom'), bt = T(tk), bh = holderTop(tk), bl = new Set(ASH_ZONE('broken_kingdom'));
      if (bt && bh && w.realms.has(bh.id)) { let n = 0; for (const ci of w.realms.get(bh.id).counties) if (bl.has(ci)) n++; if (n === 0) { setHolder(tk, null); } }
    }
    if (w.flags.broken && !holderTop(loreTitleKey('broken_kingdom'))) { w.flags.broken = 0; w.flags.bkP = 15; w.flags.bkAgain = (w.flags.bkAgain || 0) + 1; }
    // 1. the goblinoids gather in the south-west: out of the tunnels, from the ruins, from afar; their clans take the land
    if (w.flags.goblinMig && !w.flags.korag) {
      const land = ASH_ZONE('korag');
      for (const ci of land) {
        const c = w.counties[ci], cap = capacity(c);
        if (goblinShare(c) < 0.6) { addPop(c, 'bugbear', 'og_korag', cap * (0.008 + R() * 0.012)); addPop(c, chance(0.5) ? 'goblin' : 'hobgoblin', 'og_korag', cap * 0.004 * R()); tidyPops(c); derive(c); }
      }
      if (chance(0.5)) {                                   // goblins and hobgoblins of other lands come to join them
        const from = []; for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (!c.hidden && !land.includes(i) && c.pops.some(g => (g.r === 'goblin' || g.r === 'hobgoblin') && g.n > 40)) from.push(i); }
        for (const i of from.slice(0, 4)) { const c = w.counties[i]; const dst = w.counties[pick(land)]; for (const g of c.pops) if ((g.r === 'goblin' || g.r === 'hobgoblin') && g.n > 40) { const mv = g.n * 0.01; g.n -= mv; addPop(dst, g.r, 'og_korag', mv); } tidyPops(c); derive(c); tidyPops(dst); derive(dst); }
      }
      refreshRealms();
      for (const ci of land) {
        const c = w.counties[ci]; const top = getC(w.realmOf[ci]);
        if (top && GOBLINOID.has(top.race)) continue;
        if (goblinShare(c) < 0.3 || !chance(0.05)) continue;
        const mc = top && capitalCounty(top); if (mc && mc.i === ci) continue;
        const g = c.pops.filter(x => GOBLINOID.has(x.r)).sort((a, b) => b.n - a.n)[0];
        const chief = makeLocalRuler(c, { race: g.r, cul: 'og_korag' }); seize([ci], chief, {}); setLiege(chief, null); T(c.k).gov = 'clan';
        if (top) addRel(chief.id, top.id, -30);
        if (chance(0.25)) chron('title', `Um clã de ${g.r === 'bugbear' ? 'bugbears' : g.r === 'goblin' ? 'goblins' : 'hobgoblins'} toma ${c.n}${top ? ` a ${realmName(top)}` : ''}, entre as ruínas de Myndor.`, { c: [chief.id].concat(top ? [top.id] : []), k: [ci] }, 1);
      }
    }
    // 1b. Myndor, broken, withdraws to the heart of the mountains: the outer lands it still holds slip away, little by little,
    // to the peoples it created (vampires, shadow elves), to the clans of the south-west and to the warlords of the north-east
    if (w.year >= w.flags.eclipse + 15) {
      const myn = holderTop('k_myndor'), rm = myn && w.realms.get(myn.id);
      if (rm) {
        const ZT = { shadowlands: 'k_shadowlands', bluttadya: 'k_bluttadya', korag: 'k_korag', broken_kingdom: loreTitleKey('broken_kingdom') };
        for (const ci of rm.counties.slice()) {
          const zk = LORE_OF.get(ci); if (!zk || !ZT[zk] || MYN_HEART().has(ci)) continue;
          if (!chance(0.035 + 0.03 * Math.min(1, myn.exh || 0))) continue;
          const mc = capitalCounty(myn); if (mc && mc.i === ci) continue;
          let to = holderTop(ZT[zk]); if (to && (!w.realms.has(to.id) || to.id === myn.id || arcRole(to.id) !== 1)) to = null;
          if (!to) {
            const g = zk === 'korag' ? w.counties[ci].pops.filter(x => GOBLINOID.has(x.r)).sort((a, b) => b.n - a.n)[0] : null;
            to = g ? makeLocalRuler(w.counties[ci], { race: g.r, cul: 'og_korag' }) : makeLocalRuler(w.counties[ci]);
            if (g) { addPop(w.counties[ci], g.r, 'og_korag', capacity(w.counties[ci]) * 0.02); tidyPops(w.counties[ci]); }
            setLiege(to, null); const t0 = T(w.counties[ci].k); if (t0) t0.gov = zk === 'korag' ? 'clan' : 'warlords'; }
          seize([ci], to, {});
          if (chance(0.15)) chron('title', `${w.counties[ci].n} liberta-se de Myndor${zk === 'shadowlands' ? ' e passa aos elfos-sombra' : zk === 'bluttadya' ? ' e passa aos vampiros' : zk === 'korag' ? ' e cai nas mãos dos clãs goblinoides' : ' e cai nas mãos de um senhor da guerra'}.`, { c: [to.id, myn.id], k: [ci] }, 1);
        }
      }
    }
    // 2. north of the Ashen Peaks the peoples press on the broken lands: mercenaries, warlords, fortified towns
    if (!w.flags.broken && w.year >= w.flags.eclipse + 30) brokenKingdom(false);
  }
  function brokenKingdom(force) {
    const land = ASH_ZONE('broken_kingdom'); if (!land.length) return;
    const set = new Set(land), ash = new Set(regionSplit('og_region_ashen_peaks', () => true));
    if (!w.bkNorth) { const n = new Set(); for (const ci of land) for (const j of w.counties[ci].nb) if (!set.has(j) && !ash.has(j) && !w.counties[j].under) n.add(j); w.bkNorth = [...n]; }
    const north = w.bkNorth.map(i => w.counties[i]).filter(c => c.pop > 0);
    if (!north.length && !force) return;
    let press = 0; for (const c of north) press += c.pop / Math.max(1, c.capC || capacity(c));
    press /= Math.max(1, north.length);
    const myn = holderTop('k_myndor');
    w.flags.bkP = (w.flags.bkP || 0) + Math.max(0, press - 0.5) * (myn && (myn.exh || 0) > 0.3 ? 1.6 : 1);
    // bands from the north settle in the broken lands; some become lords
    if (north.length && chance(0.6)) {
      const src = pick(north), dst = w.counties[pick(land)];
      const g = src.pops.filter(x => !prof(x.r).aquatic && habitat(x.r, dst) >= 0.35).sort((a, b) => b.n - a.n)[0];
      if (g && g.n > 100) { const mv = g.n * 0.01; g.n -= mv; addPop(dst, g.r, g.c, mv, g.f); tidyPops(src); derive(src); tidyPops(dst); derive(dst); }
    }
    refreshRealms();
    for (const ci of land) {
      const c = w.counties[ci]; if (MYN_HEART().has(ci) || !chance(0.012 + Math.min(0.03, (w.flags.bkP || 0) / 4000))) continue;
      const top = getC(w.realmOf[ci]); const pt = top && primaryTitle(top); if (pt && pt.gov === 'warlords' && !top.liege) continue;
      const mc = top && capitalCounty(top); if (mc && mc.i === ci) continue;
      let out = 0; for (const g of c.pops) if (!ELVES0.has(g.r) && !GOBLINOID.has(g.r) && g.r !== 'vampire') out += g.n;
      if (out < c.pop * 0.25 && !force) continue;
      const lr = makeLocalRuler(c); seize([ci], lr, {}); setLiege(lr, null); T(c.k).gov = 'warlords';
      if (top) addRel(lr.id, top.id, -30);
    }
    // the kingdom is proclaimed once the pressure has built up and the warlords are many
    refreshRealms();
    const lords = [...w.realms.entries()].map(([id, r]) => [getC(id), r]).filter(([c, r]) => c && alive(c) && !c.liege && !(w.lore && w.lore.of && w.lore.of[c.id]) && r.counties.length <= 8 && r.counties.some(ci => set.has(ci)) && !ELVES0.has(c.race) && !GOBLINOID.has(c.race) && c.race !== 'vampire');
    if (!force && ((w.flags.bkP || 0) < 60 || lords.length < 3)) return;
    if (!lords.length) { if (force) { const ci = land.find(i => !MYN_HEART().has(i)); if (ci) { const lr = makeLocalRuler(w.counties[ci]); seize([ci], lr, {}); setLiege(lr, null); lords.push([lr, null]); } } if (!lords.length) return; }
    lords.sort((a, b) => realmStrength(b[0].id) - realmStrength(a[0].id));
    const lead = lords[0][0];
    const t = makeTitle(loreTitleKey('broken_kingdom'), 'k', LORE_DEF.broken_kingdom.n, (LORE_COL.broken_kingdom || [185, 178, 133]).slice(), land.slice(), lead.id, 'warlords');
    if (LORE_DEF.broken_kingdom.rank) t.rank = LORE_DEF.broken_kingdom.rank;
    const cap = capitalCounty(lead); if (cap) t.cap = cap.k;
    for (const [o] of lords.slice(1)) if (chance(0.75)) setLiege(o, lead.id);
    w.flags.broken = w.year;
    if (w.flags.bkAgain) chron('world', `Ano ${w.year} AGT: o Broken Kingdom volta a ser proclamado — os senhores da guerra a norte dos Picos Cinzentos escolhem ${fullName(lead)} para rei.`, { c: [lead.id], t: [t.k] }, 2);
    else chron('world', `Ano ${w.year} AGT: fundação do Broken Kingdom — a norte dos Picos Cinzentos, mercenários, senhores da guerra e vilas fortificadas, que há gerações pressionavam as terras perdidas por Myndor, proclamam ${fullName(lead)} rei. Não é um reino unido: cada senhor guarda a sua fortaleza, e a Legião Quebrada é o seu exército.`, { c: [lead.id].concat(lords.slice(1, 4).map(x => x[0].id)), t: [t.k] }, 3);
    if (myn) addRel(myn.id, lead.id, -40);
  }
  function ashenFortress(ci, defId) {
    if (ORKISH.has(ci) && w.realmOf[ci] === defId) { const d0 = getC(defId); if (d0 && orcish(d0.race)) return 0.35; }   // mountain fortresses of the clans
    if (!ASH_SET) {
      ASH_SET = new Set(regionCounties.og_region_ashen_peaks || []);
      ASH_IN = new Set([...ASH_SET].filter(i => w.counties[i].nb0.every(j => ASH_SET.has(j))));
    }
    if (!ASH_SET.has(ci) || w.realmOf[ci] !== defId) return 1;
    const d = getC(defId); if (!d) return 1;
    if (d.titles.includes('k_myndor') && MYN_DJ().has(ci)) return ASH_IN.has(ci) ? 0.02 : 0.1;   // the heartland of Myndor
    if (d.race === 'dark_elf') return ASH_IN.has(ci) ? 0.08 : 0.2;
    if (d.race === 'vampire' || d.race === 'shadow_elf') return 0.2;   // the mountains also shelter the peoples Myndor created
    return 1;
  }
  function secretPair(a, b) {
    const f = w.flags.desertRoutes; if (!f) return false;
    const al = getC(w.canon && w.canon.alparos), xy = getC(w.canon && w.canon.xyarrine);
    if (!al || !xy || !alive(al) || !alive(xy)) return false;
    const ra = topLiege(al), rx = topLiege(xy);
    return (a === ra.id && b === rx.id) || (a === rx.id && b === ra.id);
  }
  function desertRoutes(id) {
    if (!w.flags.desertRoutes) return false;
    const al = getC(w.canon && w.canon.alparos), xy = getC(w.canon && w.canon.xyarrine);
    if (!al || !xy || !alive(al) || !alive(xy) || !al.titles.length) return false;
    return topLiege(xy).id === id && getC(id).titles.includes('k_myndor');
  }
  function warSide(war, side) {
    const lead = getC(side === 'a' ? war.att : war.def);
    if (!lead || !alive(lead)) return 0;
    let s = 0;
    if (side === 'a' && war.cb === 'independence') {
      for (const id of (war.rebels || [lead.id])) { const r = getC(id); if (r && alive(r) && r.liege === war.def) s += subRealmStrength(r); }
    } else if (side === 'd' && war.cb === 'independence') {
      s = realmStrength(lead.id);
      for (const id of (war.rebels || [war.att])) { const r = getC(id); if (r && alive(r) && r.liege === war.def) s -= subRealmStrength(r) / 1.15; }
      s = Math.max(s, realmStrength(lead.id) * 0.25);
    } else s = realmStrength(lead.id);
    for (const id of (side === 'a' ? war.aAll : war.dAll)) { const a = getC(id); if (a && alive(a) && !a.liege) s += realmStrength(id) * 0.5; }
    if (war.naval && side === 'a') s *= navalFactor(lead.id);
    if (side === 'd') { const sh = realmRaceShare(lead.id); if ((sh.wolfkin || 0) > 0.3) s *= 1.1; }   // wolfkin foresight
    if (side === 'd' && war.targets.length && war.targets.every(ci => ashenFortress(ci, lead.id) < 1)) s *= 1.6;   // fighting in the Ashen Peaks
    if (desertRoutes(lead.id)) s *= 1.15;
    if (lead.titles.includes('k_myndor') && !w.flags.eclipse) s *= w.flags.shadowRites ? 1.2 : w.flags.bloodRites ? 1.07 : 1;   // the created peoples fight for Myndor
    if (side === 'd' && lead.titles.includes('k_myndor') && w.flags.eclipse && war.targets.length && war.targets.every(ci => MYN_HEART().has(ci))) s *= 1.5;   // the heart of the Ashen Peaks holds
    if (side === 'd' && !war.naval && war.targets.length && war.targets.every(ci => riverToward(ci, war.att) > 0)) s *= 1.12;   // holding a river line
    if (ELVES0.has(lead.race)) s *= 0.8;
    if (lead.race === 'vampire') s *= 0.8;                        // vampires are few, and they cannot march by day                         // elves are few: their armies are small for the lands they claim                       // supplies and spies through Alparos's desert routes
    s *= side === 'a' ? war.bonusA : war.bonusD;
    if (war.targets.length && war.targets.every(ci => w.counties[ci].under)) s *= Math.max(0.05, aquaShare(lead.id) * 1.2);   // a war under the sea
    return Math.max(1, s);
  }
  function subRealmStrength(ch) {
    if (!w.subLevy) refreshRealms();
    return ((w.subLevy && w.subLevy.get(ch.id)) || 0) * (1 + 0.04 * (ch.st[1] - 6)) * 1.15;
  }
  function monthWars() {
    for (const war of w.wars.slice()) {
      const A = getC(war.att), D = getC(war.def);
      if (!A || !D || !alive(A) || !alive(D)) { endWar(war, 'white'); continue; }
      if (war.cb !== 'independence' && (A.liege || D.liege)) { endWar(war, 'white'); continue; }
      if (war.cb === 'independence' && A.liege !== D.id) { endWar(war, 'white'); continue; }
      const sa = warSide(war, 'a'), sd = warSide(war, 'd');
      if (chance(0.3)) {
        const pa = Math.pow(sa, 1.25) / (Math.pow(sa, 1.25) + Math.pow(sd, 1.25));
        const aw = chance(pa);
        const delta = 6 + R() * 14 * (aw ? Math.min(2, sa / sd) : Math.min(2, sd / sa));
        war.score += aw ? delta : -delta;
        const loser = aw ? D : A;
        loser.exh = Math.min(0.85, (loser.exh || 0) + 0.05);
        if (chance(0.01)) die(loser, 'battle');
        war.battles = (war.battles || 0) + 1;
      }
      if (war.cb !== 'independence') {
        const free = war.targets.filter(i => !war.occ.includes(i) && (!w.counties[i].under || aquaShare(war.att) >= 0.2));
        if (free.length && sa > sd * 0.75 && chance(0.35 * Math.min(1.5, sa / sd))) {
          // the army takes first what it can reach without crossing a river (from its own lands or what it already holds)
          let ci = free[0], cx = 9;
          for (const i of free) { let x = riverToward(i, war.att, war.occ); if (x < 0) x = 2; if (x < cx) { cx = x; ci = i; } if (!x) break; }
          if (chance(ashenFortress(ci, war.def) * RIVER_CROSS[Math.min(3, cx)])) { war.occ.push(ci); w.counties[ci].occ = war.id; }
        } else if (war.occ.length && sd > sa * 0.9 && chance(0.25)) {
          const ci = war.occ.pop(); w.counties[ci].occ = 0;
        }
        for (const ci of war.occ) { const c = w.counties[ci]; for (const g of c.pops) g.n *= 0.993; c.pop *= 0.993; c.dev = Math.max(0, c.dev - 0.15); }
        if (war.targets.length) war.score += (war.occ.length / war.targets.length) * 3 - 0.4;
      } else war.score += (sa > sd ? 1.2 : -1.2);
      A.exh = Math.min(0.85, (A.exh || 0) + 0.008); D.exh = Math.min(0.85, (D.exh || 0) + 0.008);
      war.score = clamp(war.score, -100, 100);
      const dur = now() - war.start;
      if (war.forceEnd && w.year >= war.forceEnd) { endWar(war, war.forceResult || (war.score > 0 ? 'att' : war.score < 0 ? 'def' : 'white')); continue; }
      if (war.minEnd && w.year < war.minEnd) continue;
      if (war.forceResult) { if ((war.forceResult === 'att' && war.score >= 100) || (war.forceResult === 'def' && war.score <= -100)) endWar(war, war.forceResult); continue; }
      if (war.score >= 100) endWar(war, 'att');
      else if (war.score <= -100) endWar(war, 'def');
      else if (dur > 8) endWar(war, war.score > 30 ? 'att' : war.score < -30 ? 'def' : 'white');
    }
  }
  function endWar(war, result) {
    refreshRealms();
    w.wars = w.wars.filter(x => x !== war);
    for (const ci of war.occ) if (w.counties[ci].occ === war.id) w.counties[ci].occ = 0;
    const A = getC(war.att), D = getC(war.def);
    if (!A || !D) return;
    const dur = Math.max(1, Math.round(now() - war.start));
    let txt = '';
    if (result === 'att') {
      if (war.cb === 'independence') {
        const freed = (war.rebels || [A.id]).map(getC).filter(r => r && alive(r) && (r.liege === D.id || r === A));
        for (const r of freed) { setLiege(r, null); addRel(r.id, D.id, -60); const p = primaryTitle(r); if (p && !p.gov) p.gov = defaultGov(r.cul) === 'tribal' ? 'tribal' : (govKey(D) || defaultGov(r.cul)); }
        txt = freed.length > 1
          ? `A revolta triunfa: ${freed.length} senhores, liderados por ${fullName(A)}, separam-se de ${realmName(D)}.`
          : `${fullName(A)} vence a revolta: ${realmName(A)} torna-se independente de ${realmName(D)}.`;
      } else {
        let lost = war.targets.filter(ci => w.realmOf[ci] === D.id && (ashenFortress(ci, D.id) === 1 || war.occ.includes(ci)));
        if (!war.canon) lost = chainFrom(lost, A.id, !!war.naval);   // only what joins the winner's lands (the canon wars of the lore take what the lore says)
        for (const ci of lost) {
          const c = w.counties[ci];
          const old = getC(c.holder);
          addClaim(old && old.dyn ? old.dyn : D.dyn, ci, 150);
          setHolder(c.k, A.id);
          if (war.cb === 'holy' && chance(0.35)) { for (const g of c.pops.slice()) { if (!faithFits(A.fai, g.c)) continue; const mv = g.n * 0.25; g.n -= mv; addPop(c, g.r, g.c, mv, A.fai); } tidyPops(c); }
        }
        A.infamy = (A.infamy || 0) + lost.length * (war.betray ? 9 : 4);
        if (D.gold > 0) { const g = D.gold * 0.25; D.gold -= g; A.gold += g; }
        txt = lost.length ? `${realmName(A)} vence a guerra contra ${realmName(D)} e conquista ${lost.length === 1 ? w.counties[lost[0]].n : lost.length + ' territórios'}.`
          : `${realmName(A)} vence a guerra contra ${realmName(D)}.`;
        war._lost = lost;
      }
    } else if (result === 'def') {
      if (war.cb === 'independence') {
        const leader = A;
        for (const r of (war.rebels || [A.id]).map(getC)) {
          if (!r || !alive(r)) continue;
          const mine = r.titles.filter(k => T(k).t === 'c');
          const take = mine.slice(1, 1 + Math.min(3, Math.ceil(mine.length / 2)));
          for (const k of take) setHolder(k, D.id);
          r.gold *= 0.2; r.disc = 0;
          if (!r.tr.includes('rebel')) r.tr.push('rebel');
          addRel(r.id, D.id, -30);
        }
        // the leader of a failed rebellion pays with life or lands
        if (alive(leader) && chance(honor(D) < 40 ? 0.6 : 0.3)) { chron('war', `${fullName(leader)}, cabecilha da revolta, é executado(a) por ordem de ${styledName(D)}.`, { c: [leader.id, D.id] }, 1); die(leader, 'execution'); }
        else if (alive(leader)) { for (const k of leader.titles.slice()) if (T(k).t !== 'c' || chance(0.5)) setHolder(k, D.id); }
        txt = `A revolta de ${fullName(A)} é esmagada por ${styledName(D)}.`;
      } else {
        const g = Math.min(A.gold, 50 + A.gold * 0.3); A.gold -= g; D.gold += g;
        txt = `${realmName(D)} repele o ataque de ${realmName(A)}.`;
        A.exh = Math.min(0.85, (A.exh || 0) + 0.2);
      }
    } else txt = `Paz branca entre ${realmName(A)} e ${realmName(D)}.`;
    // long truces: the longer-lived the peoples, the longer they remember
    const tl = Math.round((15 + randInt(0, 10)) * Math.min(3, Math.max(patience(A), patience(D)) * 0.8));
    w.truces.set(truceKey(A, D), w.year + tl);
    addRel(A.id, D.id, result === 'white' ? 10 : -15);
    if (war.big) chron('peace', `${txt} (${war.name}, ${dur} ${dur === 1 ? 'ano' : 'anos'}${war.battles ? ', ' + war.battles + ' batalhas' : ''}; trégua de ${tl} anos)`, { c: [A.id, D.id], k: (war._lost || []).slice(0, 8), w: [war.id] }, war.canon ? 3 : 2);
    w.dirty = true;
  }
  function addClaim(dyn, ci, years) {
    if (!dyn) return;
    let m = w.claims.get(dyn); if (!m) { m = new Map(); w.claims.set(dyn, m); }
    m.set(ci, Math.max(m.get(ci) || 0, w.year + years));
  }

  // betrayal: breaking a truce, a non-aggression pact, an alliance or a league
  function betray(att, def, kind) {
    const label = { truce: 'quebra a trégua', nap: 'rasga o pacto de não-agressão', alliance: 'trai a aliança', league: 'trai a liga' }[kind] || 'trai a palavra dada';
    if (!att.tr.includes('perjurer')) att.tr.push('perjurer');
    att.infamy = (att.infamy || 0) + 45;
    for (const p of w.pacts) if (p.members.includes(att.id) && (p.type === 'alliance' || p.type === 'league' || p.type === 'nap')) leavePact(p, att.id);
    refreshRealms();
    for (const [id] of w.realms) if (id !== att.id) addRel(att.id, id, -35);
    addRel(att.id, def.id, -80);
    for (const v of w.landed) if (v.liege === att.id) addRel(v.id, att.id, -30);
    const coal = formCoalition(att);
    chron('betrayal', `Traição: ${styledName(att)} ${label} com ${realmName(def)}. Os vizinhos não esquecerão${coal ? ` — forma-se a ${coal.name} (${coal.members.length} reinos)` : ''}.`, { c: [att.id, def.id] }, 3);
  }
  function formCoalition(target) {
    refreshRealms();
    const r = w.realms.get(target.id); if (!r) return null;
    let p = w.pacts.find(x => x.type === 'coalition' && x.target === target.id);
    const members = [];
    for (const [nid] of r.nbs) { const n = getC(nid); if (n && alive(n) && !n.liege && relation(n, target) < -10) members.push(nid); }
    if (!members.length) return p || null;
    if (!p) p = formPact('coalition', `Coligação contra ${realmName(target)}`, members, w.year + 60, { target: target.id });
    else for (const m of members) if (!p.members.includes(m)) p.members.push(m);
    return p;
  }

  // ------------------------------------------------------------ AI: patient war planning
  function ageFactor() { return w.year >= 5001 && w.year < 5304 ? 0.3 : 1; }
  // the first century of the Third Age: survivors of the Tempest are slow to turn on each other (mod: Aftermath of the Tempest)
  function restraint() { return w.year < 100 ? 0.6 : 1; }
  // how far a realm's ambitions reach. local: only its own region(s); regional: also the neighbouring regions it borders by land;
  // expansionist: anywhere by land, and over the sea only when there is nothing left to take by land
  const HOMEBOUND = new Set(['dwarf', 'fhuarve', 'gnome', 'halfling', 'faerie', 'dryad', 'nymph', 'treefolk', 'merfolk', 'sea_elf', 'wood_elf', 'high_elf',
    'fhuartyrian_elf', 'centaur', 'wolfkin', 'mudglider', 'lizardfolk', 'wingedfolk', 'scorpionfolk', 'serpentfolk', 'giant', 'half_giant', 'lynxkin', 'leonin', 'morphiccan', 'shadow_elf']);
  const CULT_REGIONS = {};
  { const cnt = {}; for (let i = 1; i <= NC; i++) { const c = w.counties[i]; const cu = data.counties[i - 1].culture; if (!cu) continue; (cnt[cu] = cnt[cu] || {})[c.region] = (cnt[cu][c.region] || 0) + 1; }
    for (const cu in cnt) { const tot = Object.values(cnt[cu]).reduce((a, b) => a + b, 0); CULT_REGIONS[cu] = Object.keys(cnt[cu]).filter(r => cnt[cu][r] >= tot * 0.2); } }
  const REGION_ADJ = {};
  for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.under) continue; for (const j of c.nb0) { const o = w.counties[j]; if (!o.under && o.region !== c.region) (REGION_ADJ[c.region] = REGION_ADJ[c.region] || new Set()).add(o.region); } }
  const REGION_PT = rg => (data.regions && (typeof data.regions[rg] === 'string' ? data.regions[rg] : data.regions[rg] && data.regions[rg].name)) || rg.replace('og_region_', '').replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase());
  function ambition(ch) {
    // Myndor: offensive at the start of the Elven Wars and again with its servants after the rites; otherwise it holds what it has
    if (ch.titles.includes('k_myndor') && ch.race === 'dark_elf') return w.flags.elvenWars && !w.flags.eclipse && (w.year <= 154 || w.flags.bloodRites) ? 'expansionist' : w.flags.eclipse ? 'local' : 'regional';
    if (ch.race === 'dark_elf' && w.flags.elvenEnd) return 'local';      // diminished and isolated in the Ashen Peaks
    if (ch.race === 'vampire') return 'local';                            // the vampire bloodlines keep to their mountains
    if (ch.bonusAggr && ch.bonusAggr.y >= w.year) return 'expansionist';
    const g = govKey(ch);
    if (['imperial', 'autocracy', 'khanate', 'warlords'].includes(g)) return 'expansionist';
    if (HOMEBOUND.has(ch.race) || ['theocracy', 'sanctuary', 'republic', 'league', 'council', 'confederacy'].includes(g)) return 'local';
    return 'regional';
  }
  function homeRegions(ch) {
    const set = new Set(CULT_REGIONS[ch.cul] || []);
    const cap = capitalCounty(ch); if (cap) set.add(cap.region);
    const r = w.realms.get(ch.id);
    if (r && ambition(ch) !== 'local') { const cnt = {}; for (const ci of r.counties) cnt[w.counties[ci].region] = (cnt[w.counties[ci].region] || 0) + 1; for (const k in cnt) if (cnt[k] >= r.counties.length * 0.3) set.add(k); }
    return set;
  }
  function aggression(ch) {
    let a = 0.045 * S.aggression * govOf(ch).aggr * ageFactor() * restraint();
    a *= { local: 0.5, regional: 0.85, expansionist: 1.15 }[ambition(ch)];
    if (ELVES.has(ch.race) && ch.race !== 'dark_elf' && ch.race !== 'shadow_elf') a *= 0.75;   // patient elves space out their wars
    if (ELVES0.has(ch.race) && (w.flags.elvenEnd || !w.flags.elvenWars)) a *= 0.6;          // after the Elven Wars the elves turn inward
    for (const t of ch.tr) a *= 1 + (AGGR[t] || 0);
    const c = w.cultures[ch.cul] || {};
    if (c.ethos === 'ethos_bellicose') a *= 1.4;
    if (c.ethos === 'ethos_courtly' || c.ethos === 'ethos_spiritual') a *= 0.85;
    // Myndor: a burst of conquest at the start of the Elven Wars; then it stalls, until the rites give it new servants to fight with
    if (ch.titles.includes('k_myndor') && ch.race === 'dark_elf' && w.flags.elvenWars && !w.flags.elvenEnd && S.canonEvents) a *= w.flags.eclipse ? 0.6 : w.flags.shadowRites ? 1.6 : w.flags.bloodRites ? 1.2 : w.year <= 154 ? 2.5 : 1;
    if (ch.bonusAggr && ch.bonusAggr.y >= w.year) a *= ch.bonusAggr.m;
    const r = w.realms.get(ch.id);
    if (r && r.counties.length > 60) a *= 0.7;
    if (r && r.counties.length > 120) a *= 0.6;
    if (r && r.counties.length > 200) a *= 0.5;
    if (w.year - ch.lastSucc < 3) a *= 0.4;
    if ((ch.infamy || 0) > 30) a *= 0.5;
    if (!isAdult(ch)) a *= 0.2;
    return a;
  }
  function choosePlan(ch) {
    const r = w.realms.get(ch.id); if (!r) return null;
    if (r.counties.length >= maxSizeOf(ch)) return null;     // clans, tribes, nomads and loosely organised peoples do not build empires
    if (inOrk(ch) && r.counties.length >= ORK_MAX) return null;        // an orc clan only defends and raids
    const aq = aquaShare(ch.id);
    const myLore = loreActive() ? loreKeyOf(ch.id) : null;
    const mynBroken = ch.titles.includes('k_myndor') && w.flags.eclipse;
    const suits = ci => { const c = w.counties[ci]; if (c.under && aq < 0.25) return false; if (mynBroken && !MYN_HEART().has(ci)) return false; if (loreActive() && LORE_OF.has(ci) && LORE_OF.get(ci) !== myLore) return false; if (habitat(ch.race, c) >= 0.55) return true; for (const g of c.pops) if ((g.r === ch.race || g.c === ch.cul) && g.n > c.pop * 0.15) return true; return false; };
    const myS = realmStrength(ch.id);
    const myClaims = w.claims.get(ch.dyn);
    const myRel = w.faiths[ch.fai] ? w.faiths[ch.fai].religion : null;
    const hon = honor(ch);
    const amb = ambition(ch), home = homeRegions(ch);
    const seafaring = (prof(ch.race).naval || 1) >= 1.3;
    // 1 = within its horizon, 0.4 = a neighbouring region reached by land (regional realms), 0 = out of its interests
    const reach = (ci, byLand) => {
      const rg = w.counties[ci].region;
      if (home.has(rg)) return byLand || seafaring || amb === 'expansionist' ? 1 : 0;
      if (!byLand || amb === 'local') return 0;                // no overseas adventures beyond its own region
      for (const h of home) if (REGION_ADJ[h] && REGION_ADJ[h].has(rg)) return amb === 'expansionist' ? 1 : 0.4;
      return 0;                                                // never further than the neighbouring regions
    };
    let best = null, bs = 0;
    for (let pass = 0; pass < 2 && !best; pass++)
    for (const [oid, kind] of r.nbs) {
      // first only lands reached overland; the sea only if nothing can be taken by land (and only for the expansionist or seafaring)
      if (pass === 0 && !(kind & 1)) continue;
      if (pass === 1 && ((kind & 1) || !(amb === 'expansionist' || seafaring))) continue;
      const o = getC(oid);
      if (!o || o.liege || !alive(o)) continue;
      if (govOf(o).protected) continue;                 // sacred neutral lands (Dragon's Tear)
      if (o.dyn && o.dyn === ch.dyn) continue;
      if (secretPair(ch.id, oid)) continue;                    // secret lovers' realms do not fight
      if (gardenPeace(ch.id, oid) || arcPeace(ch.id, oid)) continue;                   // the peoples of the Garden Isle do not subjugate each other
      // in the Elven Wars Myndor's war is against the elven kingdoms, not the rest of the world
      if (ch.titles.includes('k_myndor') && ch.race === 'dark_elf' && w.flags.elvenWars && !w.flags.eclipse && !(ELVES.has(o.race) && o.race !== 'dark_elf')) continue;
      // after the Eclipse, Myndor keeps to its mountains: it does not try to take back the peoples it created (they hem it in)
      if (ch.titles.includes('k_myndor') && w.flags.eclipse && (o.race === 'vampire' || o.race === 'shadow_elf')) continue;
      const prot = protectedFrom(ch.id, oid);
      const or = w.realms.get(oid);
      const oS = realmStrength(oid);
      const ratio = myS / Math.max(1, oS);
      let need = 1.35;
      if (ch.titles.includes('k_myndor') && w.flags.elvenWars && !w.flags.eclipse && (w.year <= 154 || w.flags.shadowRites)) need = 1.0;
      else if (ch.titles.includes('k_myndor') && w.flags.elvenWars && !w.flags.eclipse && w.flags.bloodRites) need = 1.2;   // the vampires help, but not enough
      if (ch.titles.includes('k_myndor') && w.flags.eclipse) need = 1.9;             // broken Myndor: too weak to grow, it only dreams of its lost lands
      let betrayal = null;
      if (prot) {
        // only the dishonourable consider it, and only for an overwhelming advantage
        if (hon >= 25 || ratio < 2.6 || !chance(0.25)) continue;
        betrayal = prot;
      }
      if (ratio < need) continue;
      const rel = relation(ch, o);
      if (rel > 40 && !betrayal) continue;
      const landTo = i => w.counties[i].nb.some(j => w.realmOf[j] === ch.id);
      const inReach = i => reach(i, landTo(i) || (kind & 1) === 1) > 0;
      const border = or.counties.filter(i => suits(i) && inReach(i) && (landTo(i) || (kind === 2 && w.counties[i].snb.some(j => w.realmOf[j] === ch.id))));
      const val = new Map(border.map(i => [i, landValue(i, ch.id)]));
      border.sort((a, b) => val.get(b) - val.get(a));     // river valleys first, lands across a river last
      let cb = null, targets = [], wgt = 0;
      for (const tk of ch.titles) {
        const t = T(tk); if (t.t === 'c') continue;
        const tg = t.dj.filter(i => w.realmOf[i] === oid && suits(i) && inReach(i));
        if (tg.length) { const cand = tg.filter(i => border.includes(i)); const use = (cand.length ? cand : tg).slice(0, 4); if (1.5 > wgt) { cb = 'dejure'; targets = use; wgt = 1.5; } }
      }
      if (myClaims) { const tg = or.counties.filter(i => (myClaims.get(i) || 0) > w.year && suits(i) && inReach(i)); if (tg.length && 1.4 > wgt) { cb = 'claim'; targets = tg.slice(0, 5); wgt = 1.4; } }
      const oRel = w.faiths[o.fai] ? w.faiths[o.fai].religion : null;
      if (myRel && oRel && myRel !== oRel) {
        const z = hasTrait(ch, 'zealous') ? 1.6 : hasTrait(ch, 'cynical') ? 0.4 : 1;
        const holy = or.counties.filter(i => w.counties[i].holy.includes(ch.fai) && suits(i) && inReach(i));
        const tg = holy.length ? holy : border.slice(0, 3);
        if (tg.length && 1.1 * z > wgt) { cb = 'holy'; targets = tg.slice(0, 4); wgt = 1.1 * z; }
      }
      if (border.length) {
        const c = w.cultures[ch.cul] || {};
        const cw = (c.ethos === 'ethos_bellicose' || hasTrait(ch, 'ambitious') || hasTrait(ch, 'wrathful') || govKey(ch) === 'autocracy' || govKey(ch) === 'khanate') ? 0.85 : 0.4;
        if (cw > wgt) { cb = 'conquest'; targets = border.slice(0, 2); wgt = cw; }
      }
      if (!cb) continue;
      targets = chainFrom(targets, ch.id, !(kind & 1));          // a realm grows outward from its borders, not by islands of land
      if (!targets.length) continue;
      const far = Math.max(...targets.map(i => reach(i, landTo(i) || (kind & 1) === 1)));   // targets in a neighbouring region tempt less
      const tv = targets.reduce((a, i) => a + (val.get(i) || landValue(i, ch.id)), 0) / targets.length;
      const score = tv * wgt * Math.min(4, Math.pow(ratio, 1.2)) * (kind & 1 ? 1 : 0.55 * navalFactor(ch.id)) * far * (1 + Math.max(0, -rel) / 60) * (0.6 + R() * 0.8);
      if (score > bs) { bs = score; best = { t: oid, cb, targets, naval: !(kind & 1), betray: betrayal }; }
    }
    if (!best) return null;
    best.since = w.year;
    best.need = Math.max(1, Math.round(randInt(2, 6) * patience(ch) * (best.betray ? 1.5 : 1)));
    return best;
  }
  function yearWarAI() {
    refreshRealms();
    for (const [id] of w.realms) {
      const ch = getC(id);
      if (!ch || ch.liege || !alive(ch)) continue;
      if (atWar(id) || (ch.exh || 0) > 0.3) continue;
      if (ch.plan) {
        const p = ch.plan;
        const o = getC(p.t);
        const still = o && alive(o) && !o.liege && w.realms.has(o.id) && realmStrength(id) / Math.max(1, realmStrength(o.id)) >= 1.05 && (!protectedFrom(id, o.id) || p.betray);
        if (!still || ageFactor() < 1 && chance(0.5)) { ch.plan = null; continue; }
        if (w.year - p.since < p.need) continue;
        if (p.betray) betray(ch, o, p.betray);
        const war = declareWar(ch, o, p.cb, p.targets.filter(i => w.realmOf[i] === o.id), { betray: p.betray });
        war.naval = p.naval;
        continue;
      }
      if (chance(aggression(ch))) ch.plan = choosePlan(ch);
    }
  }
  // raids: clans, khanates, jarls and nomads plunder without conquering
  function yearRaids() {
    for (const [id, r] of w.realms) {
      const ch = getC(id); if (!ch || !alive(ch)) continue;
      const g = govOf(ch); if (!g.raid || atWar(id)) continue;
      if (!chance(0.12 * g.aggr * S.aggression * ageFactor() * restraint() * Math.sqrt(intrigue(ch, ch)))) continue;
      const nb = [...r.nbs.keys()].filter(o => !protectedFrom(id, o) && !govOf(getC(o)).protected && !gardenPeace(id, o) && !arcPeace(id, o));
      if (!nb.length) continue;
      const oid = pick(nb); const o = getC(oid); const or = w.realms.get(oid);
      const tgts = or.counties.filter(i => w.counties[i].nb.some(j => w.realmOf[j] === id) || w.counties[i].snb.some(j => w.realmOf[j] === id));
      if (!tgts.length) continue;
      const ci = pick(tgts), c = w.counties[ci];
      const sa = realmStrength(id), sd = realmStrength(oid);
      if (chance(sa / (sa + sd * 0.8))) {
        const loot = Math.min(c.pop * 0.003, 400);
        ch.gold += loot; o.gold = Math.max(0, o.gold - loot * 0.5);
        for (const gr of c.pops) gr.n *= 0.96; c.dev = Math.max(0, c.dev - 1.5); derive(c);
        addRel(id, oid, -12);
        if ((r.counties.length >= 6 || or.counties.length >= 10) && chance(0.25)) chron('raid', `Saque: guerreiros de ${realmName(ch)} pilham ${c.n} (${realmName(o)}).`, { c: [id, oid], k: [ci] }, 1);
      } else { ch.exh = Math.min(0.85, (ch.exh || 0) + 0.1); addRel(id, oid, -6); }
    }
  }
  // diplomacy: neighbours sign non-aggression pacts, threatened realms seek alliances, coalitions punish the infamous
  function yearDiplomacy() {
    refreshRealms();
    w.pacts = w.pacts.filter(p => (!p.until || p.until > w.year) && p.members.some(m => alive(getC(m))));
    for (const p of w.pacts) p.members = p.members.filter(m => { const c = getC(m); return c && alive(c) && !c.liege && c.titles.length; });
    w.pacts = w.pacts.filter(p => p.type === 'coalition' ? (p.members.length && alive(getC(p.target)) && ((getC(p.target).infamy || 0) > 15 || hasTrait(getC(p.target), 'perjurer'))) : p.members.length >= 2);
    for (const [id, r] of w.realms) {
      const ch = getC(id); if (!ch || !alive(ch) || ch.liege) continue;
      // confederacies: realms of the same confederate people join their league
      if (govOf(ch).league) {
        let lg = w.pacts.find(p => p.type === 'league' && p.cul === ch.cul);
        if (!lg) { const others = [...w.realms.keys()].filter(o => o !== id && getC(o) && getC(o).cul === ch.cul && govOf(getC(o)).league); if (others.length) lg = formPact('league', leagueName(ch.cul), [id, ...others], null, { cul: ch.cul }); }
        else if (!lg.members.includes(id)) lg.members.push(id);
      }
      if (!chance(0.15)) continue;
      for (const [oid] of r.nbs) {
        const o = getC(oid); if (!o || o.liege || !alive(o)) continue;
        const rel = relation(ch, o);
        const prot = protectedFrom(id, oid);
        if (!prot && rel > 15 && chance(0.25)) formPact('nap', `Pacto de não-agressão ${shortName(ch)}–${shortName(o)}`, [id, oid], w.year + Math.round(25 * Math.min(4, Math.max(patience(ch), patience(o)))));
      }
      // a threatened realm looks for a defensive ally
      const threats = [...r.nbs.keys()].map(getC).filter(o => o && !o.liege && realmStrength(o.id) > realmStrength(id) * 1.6 && relation(ch, o) < 0);
      if (threats.length && !pactsOf(id, 'alliance').length) {
        const cand = [...r.nbs.keys()].map(getC).filter(o => o && !o.liege && !threats.includes(o) && relation(ch, o) > 10 && !inWar(o.id));
        if (cand.length) { const o = cand.sort((a, b) => relation(ch, b) - relation(ch, a))[0]; formPact('alliance', `Aliança ${shortName(ch)}–${shortName(o)}`, [id, o.id], w.year + 50); }
      }
    }
    // infamy breeds coalitions; a strong coalition strikes back
    for (const [id] of w.realms) {
      const ch = getC(id); if (!ch) continue;
      if ((ch.infamy || 0) > 40 || hasTrait(ch, 'perjurer')) {
        const coal = formCoalition(ch);
        if (coal && coal.members.length >= 2 && !atWar(id)) {
          let s = 0; for (const m of coal.members) s += realmStrength(m);
          const lead = coal.members.map(getC).filter(Boolean).sort((a, b) => realmStrength(b.id) - realmStrength(a.id))[0];
          if (lead && !atWar(lead.id) && s > realmStrength(id) * 1.4 && chance(0.12)) {
            const claims = w.realms.get(id).counties.filter(ci => { for (const m of coal.members) { const c = getC(m); const cl = w.claims.get(c && c.dyn); if (cl && (cl.get(ci) || 0) > w.year) return true; } return false; });
            const war = declareWar(lead, ch, 'coalition', (claims.length ? claims : w.realms.get(id).counties.filter(ci => w.counties[ci].nb.some(j => w.realmOf[j] === lead.id))).slice(0, 6), { name: `${coal.name}` });
            for (const m of coal.members) if (m !== lead.id && !war.aAll.includes(m)) war.aAll.push(m);
          }
        }
      }
    }
  }
  function leagueName(cul) {
    if (cul === 'og_fhuarven') return 'Aliança de Nordhaven';
    if (cul === 'og_wildlander') return 'Confederação das Terras Selvagens';
    return `Liga ${w.cultures[cul] ? w.cultures[cul].name : cul}`;
  }

  // ------------------------------------------------------------ unowned land: settlement and new communities
  function colonizable(c) { return !c.holder && !c.hidden && !c.wild && !c.free; }
  // unowned land wholly surrounded by owned land is taken by the neighbouring realm that borders it most
  function absorbEnclaves() {
    refreshRealms();
    const open = c => !c.holder && !c.hidden && !c.wild && !c.free && !c.under;
    const seen = new Set();
    let taken = 0;
    for (let i = 1; i <= NC; i++) {
      const c0 = w.counties[i];
      if (seen.has(i) || !open(c0) || !c0.nb.length) continue;
      const comp = [], q = [i]; seen.add(i);
      let edge = false; const border = new Map();
      while (q.length) {
        const ci = q.pop(); comp.push(ci);
        for (const j of w.counties[ci].nb) {
          const o = w.counties[j];
          if (o.hidden) continue;
          if (o.under) continue;
          if (open(o)) { if (!seen.has(j)) { seen.add(j); q.push(j); } continue; }
          const rid = w.realmOf[j];
          if (!rid) { edge = true; continue; }          // wild forest, a neutral island or other land without a lord: not enclosed
          border.set(rid, (border.get(rid) || 0) + 1);
        }
      }
      if (edge || !border.size) continue;
      for (const ci of comp) {
        const c = w.counties[ci];
        if (c.open0) continue;      // land the owner marked as nobody's stays open (no realm swallows it)
        let best = null, bn = -1, lord = null;
        for (const j of c.nb) {
          const rid = w.realmOf[j]; if (!rid) continue;
          const n = border.get(rid) || 0;
          if (n > bn) { const h = getC(w.counties[j].holder); if (h && alive(h)) { bn = n; best = rid; lord = h; } }
        }
        if (!lord) { const rid = [...border.entries()].sort((a, b) => b[1] - a[1])[0][0]; lord = getC(rid); }
        if (!lord || !alive(lord)) continue;
        setHolder(c.k, lord.id);
        taken++;
      }
    }
    if (taken) w.dirty = true;
    return taken;
  }
  // a realm does not keep small inland pockets cut off from its lands: they go to the neighbour around them
  // (exchanged, sold, or simply ruled from closer by). Overseas holdings and the lands of the lore stay.
  function yearExclaves() {
    if (w.year % 2) return;
    refreshRealms();
    let moved = 0;
    for (const [id, r] of [...w.realms]) {
      const top = getC(id); if (!top || !alive(top) || top.liege || r.counties.length < 3) continue;
      const own = new Set(r.counties.filter(i => !w.counties[i].under && !w.counties[i].sky));
      const cap = capitalCounty(top);
      const comps = []; const seen = new Set();
      for (const s0 of own) {
        if (seen.has(s0)) continue;
        const comp = [], q = [s0]; seen.add(s0);
        while (q.length) { const c = q.pop(); comp.push(c); for (const j of w.counties[c].nb) if (own.has(j) && !seen.has(j)) { seen.add(j); q.push(j); } }
        comps.push(comp);
      }
      if (comps.length < 2) continue;
      comps.sort((a, b) => b.length - a.length);
      const main = cap && own.has(cap.i) ? comps.find(cm => cm.includes(cap.i)) : comps[0];
      for (const cm of comps) {
        if (cm === main || cm.length > 3 || cm.length > own.size * 0.2) continue;
        if (cm.some(ci => w.counties[ci].coast || w.counties[ci].holy.length || w.counties[ci].occ)) continue;
        if (loreActive() && cm.some(ci => LORE_OF.has(ci))) continue;
        if (!chance(0.06)) continue;
        const around = new Map();
        for (const ci of cm) for (const j of w.counties[ci].nb) { const o = w.realmOf[j]; if (o && o !== id && !w.counties[j].under) around.set(o, (around.get(o) || 0) + 1); }
        const best = [...around.entries()].sort((a, b) => b[1] - a[1])[0]; if (!best) continue;
        const nb = getC(best[0]); if (!nb || !alive(nb) || nb.liege || inWar(id) || inWar(nb.id) || govOf(nb).protected || gardenPeace(id, nb.id) || arcPeace(id, nb.id)) continue;
        for (const ci of cm) setHolder(w.counties[ci].k, nb.id);
        addRel(id, nb.id, 5); top.gold += 30 * cm.length; nb.gold = Math.max(0, nb.gold - 30 * cm.length);
        moved += cm.length;
        if (chance(0.3)) chron('title', `${realmName(top)} cede ${cm.length === 1 ? w.counties[cm[0]].n : cm.length + ' territórios isolados'} a ${realmName(nb)}, que o${cm.length === 1 ? '' : 's'} rodeia.`, { c: [id, nb.id], k: cm }, 1);
      }
    }
    if (moved) w.dirty = true;
  }
  function yearSettlement() {
    absorbEnclaves();
    refreshRealms();
    for (const [id, r] of w.realms) {
      const ch = getC(id); if (!ch || !alive(ch) || atWar(id)) continue;
      const g = govOf(ch);
      if (r.counties.length >= maxSizeOf(ch)) continue;
      const sh = realmRaceShare(id);
      const flyers = Object.keys(sh).some(k => prof(k).flying && sh[k] > 0.25);
      const swimmers = Object.keys(sh).some(k => prof(k).aquatic && sh[k] > 0.25);
      const ok = cc => colonizable(cc) && (!cc.sky || flyers) && (!cc.under || swimmers);
      const cand = new Set();
      for (const ci of r.counties) { const c = w.counties[ci]; for (const j of c.nb) if (ok(w.counties[j])) cand.add(j); if (swimmers) for (const j of c.wnb) if (ok(w.counties[j])) cand.add(j); }
      const flyOrSwim = flyers || swimmers;
      if (flyOrSwim || r.coastal > 2) { const home = homeRegions(ch); for (const ci of r.counties) for (const j of w.counties[ci].snb) if (ok(w.counties[j]) && (flyOrSwim || home.has(w.counties[j].region))) cand.add(j); }   // settlers cross the sea only within their own region
      if (flyers) for (const ci of SKY) if (ok(w.counties[ci])) cand.add(ci);      // the winged can fly to any floating land
      if (!cand.size) continue;
      const tryN = Math.min(2, cand.size);
      for (let n = 0; n < tryN; n++) {
        const ci = pick([...cand]); const c = w.counties[ci];
        let hab = 0; for (const k in sh) hab += sh[k] * habitat(k, c);
        hab *= 1 + 0.12 * c.river;                       // settlers follow the rivers
        if (c.under) { let a = 0, hs = 0; for (const k in sh) if (prof(k).aquatic) { a += sh[k]; hs += sh[k] * habitat(k, c); } hab = a ? hs / a : 0; }   // only the realm's amphibious people go below
        let press = 0; for (const ci2 of r.counties) { const c2 = w.counties[ci2]; press += c2.pop / Math.max(1, c2.capC || capacity(c2)); } press /= r.counties.length;
        if (hab < 0.5 || (press < 0.7 && !(c.sky && flyers && press > 0.45) && !(c.under && press > 0.5))) continue;
        if (c.pops.some(g => g.n > c.pop * 0.05 && Object.keys(sh).some(k => sh[k] > 0.3 && clash(k, g.r)))) continue;   // no elven settlers among dwarves, nor dwarven among elves
        const p = 0.006 * g.colonize * (1 + ch.st[2] / 20) * clamp(hab, 0.1, 2) * (press - 0.45) * 2 / (1 + r.counties.length / 25) * (c.pop > 400 ? 0.6 : 1);
        if (!chance(p)) continue;
        setHolder(c.k, id);
        // settlers arrive, natives stay
        const cap = capacity(c);
        const settlers = Math.max(150, cap * 0.08);
        const domR = Object.keys(sh).filter(k => !c.under || prof(k).aquatic).sort((a, b) => sh[b] - sh[a])[0] || ch.race;
        const settlerRace = habitat(domR, c) >= 0.6 ? domR : ch.race;
        const scul = cultureFor(settlerRace, ch.cul, capitalCounty(ch) || c);
        addPop(c, settlerRace, scul, settlers, scul === ch.cul ? ch.fai : cultureFaith(scul));
        tidyPops(c);
        cand.delete(ci);
        if (r.counties.length >= 8 && chance(0.15)) chron('settle', `Colonos de ${realmName(ch)} estabelecem-se em ${c.n}, terra até aqui sem dono.`, { c: [id], k: [ci] }, 1);
      }
    }
    // peoples of unclaimed lands may organise themselves
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i];
      if (!colonizable(c) || c.pop < 1500 || !chance(0.0015)) continue;
      const lr = makeLocalRuler(c);
      setHolder(c.k, lr.id);
      const p = primaryTitle(lr); p.gov = PRESTATE.has(lr.cul) || orgOf(lr.race) < 2 ? (prof(lr.race).nomadic ? 'nomadic' : 'tribal') : defaultGov(lr.cul);
      if (p.gov === 'feudal' && chance(0.6)) p.gov = 'tribal';
    }
    // neutral free lands (Bone Island): fishermen, sailors and guides from the nearby coasts settle there; no one rules them
    for (const ci of FREE) {
      const c = w.counties[ci]; if (c.hidden) continue;
      const cap = c.capC || capacity(c);
      if (c.pop < cap * 0.6 && chance(0.2)) {
        if (!c.near) c.near = c.snb.slice().sort((a, b) => Math.hypot(w.counties[a].x - c.x, w.counties[a].y - c.y) - Math.hypot(w.counties[b].x - c.x, w.counties[b].y - c.y)).slice(0, 6);
        const src = c.near.map(j => w.counties[j]).filter(o => !o.hidden && !o.wild && o.pop > 500);
        const o = src.length ? pick(src) : null;
        if (o) {
          let tot = 0; for (const g of o.pops) tot += g.n;
          let x = R() * tot, g0 = null; for (const g of o.pops) { x -= g.n; if (x <= 0) { g0 = g; break; } }
          if (g0 && habitat(g0.r, c) >= 0.6 && !c.pops.some(x => clash(x.r, g0.r) && x.n > 1)) {
            const amt = Math.min(g0.n * 0.02, 60 + cap * 0.01);
            if (amt > 5) {
              g0.n -= amt; addPop(c, g0.r, g0.c, amt, g0.f); tidyPops(o); derive(o);
              if (!w.flags.freeSettled) { w.flags.freeSettled = w.year; chron('settle', `Pescadores e marinheiros vindos de ${o.n} fixam-se em ${c.n}. A ilha continua neutra e sem governo: não pertence a ninguém.`, { k: [ci] }, 2); }
            }
          }
        }
      }
      // the islanders slowly become a people of their own
      if (c.pop > 400 && w.cultures.og_bone_islander) {
        const fai = cultureFaith('og_bone_islander');
        for (const g of c.pops.slice()) {
          if (g.c === 'og_bone_islander' || !accepts('og_bone_islander', g.r)) continue;
          const mv = g.n * 0.03; g.n -= mv; addPop(c, g.r, 'og_bone_islander', mv, fai || g.f);
        }
      }
      tidyPops(c); derive(c);
    }
  }

  // ------------------------------------------------------------ dynamic titles (realms born from events)
  function makeTitle(key, tier, name, color, counties, holderId, gov) {
    let t = T(key);
    if (!t) {
      t = { k: key, t: tier, n: name, p: null, c: color, cap: counties.length ? w.counties[counties[0]].k : null, holder: null, dj: counties.slice(), kids: [], created: w.year, gov: gov || null, dyn: true, fixedName: false };
      w.titles.set(key, t);
      w.dynTitles.push(key);
    } else { t.dj = [...new Set([...t.dj, ...counties])]; if (gov) t.gov = gov; }
    if (holderId) setHolder(key, holderId);
    return t;
  }

  // ------------------------------------------------------------ canon events (always happen; dates seeded when the canon gives none)
  const AGENDA_DEF = [
    { key: 'elven_wars', name: 'Início das Guerras Élficas', y: 11 },
    { key: 'verdant', name: 'Revolta Verdejante (Pacto Verdejante)', y: 24 },
    { key: 'larethil', name: 'Queda de Larethil', y: 42 },
    { key: 'grianua_int', name: 'Intervenção Grianuana', y: 53 },
    { key: 'desert_dip', name: 'Diplomacia do Deserto', y: 60 },
    { key: 'eldar', name: 'Formação do Acordo Eldar', y: 99 },
    { key: 'desert_all', name: 'Alianças do Deserto', y: 138 },
    { key: 'twilight', name: 'Tratado do Repouso do Crepúsculo', y: 143 },
    // the long Elven Wars: when Myndor's expansion stalls it turns to the rites; its servants later fracture the Ashen Peaks
    // (cond: happens when the story calls for it; the year shown is the latest it can happen)
    { key: 'blood_rites', name: 'Ritos de Sangue: os primeiros vampiros', range: [400, 700], cond: true },
    { key: 'shadow_rites', name: 'Ritos de Sombra: os primeiros elfos-sombra', after: 'blood_rites', delay: [200, 500], cond: true },
    { key: 'eclipse', name: 'Revolta do Eclipse', after: 'shadow_rites', delay: [300, 700], cond: true },
    { key: 'elven_end', name: 'Fim das Guerras Élficas', after: 'eclipse', delay: [15, 60] },
    { key: 'goblin_mig', name: 'Migração dos Goblinoides', after: 'eclipse', delay: [5, 80], max: 4300 },
    { key: 'korag', name: 'Fundação de Korag', after: 'goblin_mig', delay: [80, 500], max: 4450 },
    { key: 'broken', name: 'Fundação do Broken Kingdom', after: 'eclipse', delay: [250, 1100], max: 4450 },
    { key: 'tiluan_trek', name: 'Migração dos Tiluani para sudoeste', range: [300, 1500] },
    { key: 'tiluan_settle', name: 'Os Tiluani assentam em Tiluan', after: 'tiluan_trek', delay: [80, 220] },
    { key: 'lava', name: 'Guerra da Montanha de Lava', range: [250, 3600] },
    { key: 'rendal', name: 'Ascensão do Império de Rendal', range: [300, 3000] },
    { key: 'morphicca', name: 'Fundação de Morphicca', range: [60, 220] },
    { key: 'atlantean', name: 'Tempestade Atlante', range: [200, 500] },
    { key: 'under_sea', name: 'Guerra Debaixo do Mar', after: 'atlantean', delay: [15, 500], max: 4990 },
    { key: 'bloody_clouds', name: 'Guerra das Nuvens Sangrentas', range: [100, 3900] },
    { key: 'golden', name: 'Guerra Dourada', range: [400, 4900] },
    { key: 'moon', name: 'Guerra da Lua', range: [400, 4900] },
    { key: 'renewal', name: 'Fim da Age of Reckoning; início da Age of Renewal — fim da simulação', y: END_YEAR },
  ];
  // the simulation covers the Age of Reckoning and stops when the Age of Renewal begins
  function ended() { return w.year >= END_YEAR; }
  function buildAgenda() {
    const ag = [];
    const yOf = {};
    for (const d of AGENDA_DEF) {
      let y;
      if (d.y) y = d.y;
      else if (d.range) y = randInt(d.range[0], d.range[1]);
      else if (d.after) y = Math.min(d.max || 1e9, (yOf[d.after] || 1000) + randInt(d.delay[0], d.delay[1]));
      yOf[d.key] = y;
      ag.push({ key: d.key, name: d.name, y, done: false, fixed: !!d.y, cond: !!d.cond });
    }
    if (yOf.under_sea <= yOf.atlantean) ag.find(a => a.key === 'under_sea').y = yOf.atlantean + 10;
    return ag.sort((a, b) => a.y - b.y);
  }
  function agendaYear(key) { const a = w.agenda.find(x => x.key === key); return a ? a.y : null; }
  // ------------------------------------------------------------ the nations of today
  const NATION_HOME = new Map();            // county index -> the culture whose nation's homeland it is
  const NATION_OF = new Map();              // culture -> [name, gov, tier]
  for (const [nm, cul, gov, tier] of PRESENT_NATIONS) NATION_OF.set(cul, [nm, gov, tier]);
  for (let i = 1; i <= NC; i++) { const cu = data.counties[i - 1].culture; if (cu && NATION_OF.has(cu)) NATION_HOME.set(i, cu); }
  const ci0 = c => c.i;
  function yearNations() {
    if (w.year < 150 || loreActive()) return;
    refreshRealms();
    const have = new Set();
    for (const [id, r] of w.realms) {
      const c = getC(id); if (!c || !r.counties.some(ci => !w.counties[ci].under)) continue;
      let cu = c.cul; have.add(cu);
      for (let g = 0; g < 6 && w.cultures[cu] && w.cultures[cu].parent; g++) { cu = w.cultures[cu].parent; have.add(cu); }   // a daughter culture carries the nation on
    }
    const late = w.year > 4300 ? 4 : w.year > 3500 ? 2.5 : 1;                         // the nations of today take shape towards the end of the age
    for (const [cul, [nm, gov, tier]] of NATION_OF) {
      if (have.has(cul) || cul === 'og_myndorian' || cul === 'og_atlantean' && !w.flags.atlantean) continue;
      if (cul === 'og_morphiccan' && !w.flags.morphicca) continue;
      if (!chance(0.01 * late)) continue;
      // the homeland where the people still live, under foreign rule
      const land = [];
      for (const [ci, cu] of NATION_HOME) {
        if (cu !== cul) continue;
        const c = w.counties[ci]; if (c.hidden || !c.pop || !c.holder) continue;
        let n = 0; for (const g of c.pops) if (g.c === cul) n += g.n;
        const lt = getC(w.realmOf[ci]);
        if (n >= c.pop * 0.35 && lt && lt.cul !== cul) land.push(ci);
      }
      if (!land.length) continue;
      // one connected piece of the homeland, around its most populous county
      land.sort((a, b) => w.counties[b].pop - w.counties[a].pop);
      const piece = [land[0]], set = new Set(land);
      for (let k = 0; k < piece.length && piece.length < 12; k++) for (const j of w.counties[piece[k]].nb) if (set.has(j) && !piece.includes(j)) piece.push(j);
      const lordTop = getC(w.realmOf[piece[0]]);
      const lordSize = lordTop && w.realms.has(lordTop.id) ? w.realms.get(lordTop.id).counties.length : 0;
      if (lordSize < 15 && !chance(0.3)) continue;                    // small realms hold on to what they have
      const g0 = w.counties[piece[0]].pops.filter(g => g.c === cul).sort((a, b) => b.n - a.n)[0];
      const lead = makeLocalRuler(w.counties[piece[0]], { cul, race: g0 ? g0.r : originRace(cul) });
      lead.st = lead.st.map(v => v + 2);
      const tk = (tier === 'e' ? 'e' : tier === 'd' ? 'd' : 'k') + '_nat_' + cul.replace('og_', '');
      seize(piece, lead, {});
      const t = makeTitle(tk, tier === 'e' ? 'k' : tier, nm, (w.cultures[cul] && w.cultures[cul].color) || [120, 110, 150], piece, lead.id, gov);
      t.created = w.year; t.fixedName = true;
      chron('title', `Os ${(w.cultures[cul] && w.cultures[cul].name) || cul} erguem-se na sua terra natal: nasce ${titleRank(t)} de ${nm}${lordTop ? `, livre de ${realmName(lordTop)}` : ''}.`, { c: [lead.id].concat(lordTop ? [lordTop.id] : []), k: piece.slice(0, 6) }, w.year > 4000 ? 2 : 1);
      // the old masters may try to take it back; the people fight for their homeland
      if (lordTop && w.realms.has(lordTop.id) && lordTop !== lead && lordSize >= 20 && chance(0.45)) canonWar(lordTop, lead, 'claim', piece.slice(0, 3), { name: `Guerra pela independência de ${nm}`, bonusD: 2.5, minEnd: w.year + 2 });
      else if (lordTop) w.truces.set(truceKey(lordTop, lead), w.year + 40);
      refreshRealms();
    }
  }
  // ------------------------------------------------------------ the end of the age: the map of the Lore Bible
  // From LORE_START the history is pulled towards the map of the Lore Bible: the nations of today rise, the lands
  // go to the nation they belong to (revolts, wars, cessions), the realms that are not in the lore fade away;
  // in the last year the treaties at the end of the age settle whatever is still out of place.
  const LORE_OF = new Map();
  if (data.lore && data.lore.map) {
    const byK = new Map(); for (let i = 1; i <= NC; i++) byK.set(data.counties[i - 1].k, i);
    for (const k in data.lore.map) { const i = byK.get(k); if (i && LORE_DEF[data.lore.map[k]]) LORE_OF.set(i, data.lore.map[k]); }
  }
  const LORE_LAND = {}; for (const [ci, n] of LORE_OF) (LORE_LAND[n] = LORE_LAND[n] || []).push(ci);
  const cultureRoot = cu => { for (let g = 0; g < 8 && w.cultures[cu] && w.cultures[cu].parent; g++) cu = w.cultures[cu].parent; return cu; };
  const cultureIn = (cu, list) => { if (!list.length) return true; for (let g = 0; g < 8 && cu; g++) { if (list.includes(cu)) return true; cu = w.cultures[cu] && w.cultures[cu].parent; } return false; };
  const loreTitleKey = key => LORE_DEF[key].t || `${LORE_DEF[key].tier}_lore_${key}`;
  const loreActive = () => LORE_OF.size > 0 && S.canonEvents && w.year >= LORE_START;
  // the name of a nation of today; open nations take the name their realm had (or the land where it rose)
  const loreName = key => LORE_DEF[key].n || (w.lore && w.lore.names && w.lore.names[key]) || '?';
  function loreNameFor(key, ch, seedCi) {
    const d = LORE_DEF[key]; if (d.n) return d.n;
    w.lore.names = w.lore.names || {};
    if (w.lore.names[key]) return w.lore.names[key];
    const p = ch && primaryTitle(ch);
    let n = p && !p.lore && p.t !== 'c' ? titleName(p) : null;
    if (!n || Object.values(w.lore.names).includes(n)) {
      const land = (LORE_LAND[key] || []).filter(ci => !ch || w.realmOf[ci] === ch.id);
      const ci = seedCi || land.sort((a, b) => w.counties[b].pop - w.counties[a].pop)[0] || (LORE_LAND[key] || [])[0];
      n = w.counties[ci].n;
    }
    return (w.lore.names[key] = n);
  }
  function loreProtected(ci) {
    const c = w.counties[ci];
    if (c.hidden || c.free || (c.under && !LORE_OF.has(ci))) return true;    // the seas of the amphibious nations are theirs too
    if (LORE_OF.get(ci) === 'dragons_tear') return true;                // the sanctuary of the Three Sisters
    const h = getC(w.realmOf[ci]); return !!(h && govKey(h) === 'guardians');      // the guardians of Fireseed
  }
  function loreRealm(key) {
    const d = LORE_DEF[key]; if (!d || d.special) return null;
    if (d.open) {                                                          // whoever holds the land, if not a nation of today
      const h = holderTop(loreTitleKey(key)); if (h && w.realms.has(h.id) && !h.liege) return h;
      let best = null, bn = 0; const land = LORE_LAND[key] || [];
      const cnt = new Map(); for (const ci of land) { const id = w.realmOf[ci]; if (id) cnt.set(id, (cnt.get(id) || 0) + 1); }
      for (const [id, n] of cnt) {
        const c = getC(id); if (!c || c.liege || (w.lore.of && w.lore.of[id])) continue;
        const p = primaryTitle(c); if (p && p.lore) continue;
        const r = w.realms.get(id); if (!r || n < Math.max(1, land.length * 0.25) || r.counties.length > land.length * 3) continue;   // a realm of this land, not a great power passing by
        if (n > bn) { bn = n; best = c; }
      }
      return best;
    }
    // a name of a nation belongs to a realm that really holds land of it (a realm of its people far away does not carry it:
    // no Trevhapur outside the desert, no Gweiheim without Fhuartyr); the land of the nation is otherwise raised anew
    const landN = (LORE_LAND[key] || []).length;
    const holds = r => { let n = 0; for (const ci of r.counties) if (LORE_OF.get(ci) === key) n++; return n; };
    const enough = r => { const n = holds(r); return n >= 1 && (n >= landN * 0.2 || n >= r.counties.length * 0.5); };
    const h = holderTop(loreTitleKey(key));
    if (h && w.realms.has(h.id) && cultureIn(h.cul, d.cul) && enough(w.realms.get(h.id))) return h;
    if (!d.cul.length) return null;
    let best = null, bn = 0;
    for (const [id, r] of w.realms) {
      const c = getC(id); if (!c || c.liege || !cultureIn(c.cul, d.cul)) continue;
      if (Object.keys(LORE_DEF).some(k => k !== key && w.lore && w.lore.of && w.lore.of[id] === k)) continue;
      if (!enough(r)) continue;
      const n = holds(r);
      if (n > bn) { bn = n; best = c; }
    }
    return best;
  }
  // the crown of a nation of today: its own name (no old alias) and the colour of the lore map
  function loreStyle(key) {
    const t = T(loreTitleKey(key)); if (!t) return;
    t.n = loreName(key); t.alias = null; t.lore = true;
    if (LORE_COL[key]) t.c = LORE_COL[key].slice();
  }
  // lands of many small lords (the orc clans, the warlords of the Broken Kingdom) take shades of their nation's colour
  function loreTint() {
    for (const [ci, key] of LORE_OF) {
      const d = LORE_DEF[key]; if (!d.special || !LORE_COL[key]) continue;
      const top = getC(w.realmOf[ci]); const p = top && primaryTitle(top); if (!p || p.lore) continue;
      let h = 0; for (const ch of p.k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      p.c = LORE_COL[key].map((v, j) => clamp(Math.round(v + (((h >> (j * 5)) & 31) - 15) * 1.6), 0, 255));
    }
  }
  // open lands may become one nation instead of two: a nation of the same lands that already holds much of this one
  function loreMerge(key, nat) {
    const d = LORE_DEF[key]; if (!d.open) return null;
    const land = LORE_LAND[key] || []; if (!land.length) return null;
    for (const k2 in nat) {
      if (k2 === key || LORE_DEF[k2].open !== d.open || !nat[k2]) continue;
      const id = nat[k2].id; let n = 0; for (const ci of land) if (w.realmOf[ci] === id) n++;
      if (n >= land.length * 0.4) return nat[k2];
    }
    return null;
  }
  function loreProclaim(key, ch, quiet) {
    const d = LORE_DEF[key];
    const tk = loreTitleKey(key), had = T(tk) && T(tk).holder === ch.id;
    const nm = loreNameFor(key, ch), gov = d.gov || govKey(ch), op = primaryTitle(ch);
    const col = LORE_COL[key] || (d.open && op && op.c) || (w.cultures[d.cul[0] || ch.cul] && w.cultures[d.cul[0] || ch.cul].color) || [120, 110, 150];
    const t = makeTitle(tk, d.tier, nm, col, LORE_LAND[key] || [], ch.id, gov);
    t.n = nm; t.fixedName = true; loreStyle(key); if (d.rank) t.rank = d.rank; t.gov = gov; t.dj = (LORE_LAND[key] || []).slice();
    if (d.open) t.c = col.slice();
    // a nation of today is no greater than it is: higher crowns of the old age are laid down
    const tier = TIER[d.tier];
    for (const k of ch.titles.slice()) { const o = T(k); if (k !== tk && o.t !== 'c' && TIER[o.t] > tier) setHolder(k, null); }
    w.lore.of[ch.id] = key;
    if (d.cul.length && FAITH0[d.cul[0]] && faithFits(FAITH0[d.cul[0]], ch.cul)) ch.fai = FAITH0[d.cul[0]];
    if (!had && !quiet) chron('title', `${fullName(ch)} proclama-se ${rulerTitle(ch) || 'soberano(a)'} de ${nm}: ${titleRank(t)} de ${nm} ganha a forma que terá na Age of Renewal.`, { c: [ch.id], t: [tk] }, 2);
  }
  function loreCreate(key, s) {
    const d = LORE_DEF[key];
    const land = (LORE_LAND[key] || []).filter(ci => !loreProtected(ci));
    if (!land.length) return null;
    const share = ci => { const c = w.counties[ci]; let n = 0; for (const g of c.pops) if (d.cul.length ? cultureIn(g.c, d.cul) : true) n += g.n; return n / Math.max(1, c.pop); };
    land.sort((a, b) => share(b) - share(a) || w.counties[b].pop - w.counties[a].pop);
    const seed = w.counties[land[0]];
    let cul = d.cul[0], race = d.race;
    if (!d.cul.length) { const g = weightedGroup(seed, 1); cul = g.c; race = g.r; }               // a people of the place
    else {
      const g = seed.pops.filter(x => cultureIn(x.c, d.cul)).sort((a, b) => b.n - a.n)[0];
      if (g) { cul = g.c; race = g.r; }
      else {                                                                                  // descendants and exiles come back
        race = race || originRace(cul);
        for (const ci of land.slice(0, 3)) { const c = w.counties[ci]; addPop(c, race, cul, capacity(c) * 0.25); tidyPops(c); }
      }
    }
    if (d.race && race !== d.race && !d.cul.length) race = d.race;
    const lead = makeLocalRuler(seed, { cul, race }); lead.st = lead.st.map(v => v + 2);
    if (d.open) { w.lore.names = w.lore.names || {}; if (!w.lore.names[key]) loreNameFor(key, null, seed.i); }
    if (d.cul.length && !cultureIn(lead.cul, d.cul)) { lead.cul = cul; if (!accepts(cul, lead.race)) lead.race = originRace(cul); }
    const set = new Set(land), piece = [seed.i];
    const want = Math.max(2, Math.ceil(land.length * (0.25 + 0.6 * s)));
    for (let k = 0; k < piece.length && piece.length < want; k++) for (const j of w.counties[piece[k]].nb) if (set.has(j) && !piece.includes(j) && piece.length < want) piece.push(j);
    const prev = [...new Set(piece.map(ci => w.realmOf[ci]).filter(Boolean))].map(getC).filter(Boolean);
    seize(piece, lead, {}); setLiege(lead, null); lead.court = null;
    refreshRealms();
    loreProclaim(key, lead, true);
    const t = T(loreTitleKey(key));
    chron('title', `Ano ${w.year} AGT: ${titleRank(t)} de ${loreName(key)} ergue-se${prev.length ? ` das terras de ${prev.slice(0, 2).map(realmName).join(' e ')}` : ''}, com ${fullName(lead)} à frente.`, { c: [lead.id].concat(prev.slice(0, 2).map(x => x.id)), k: piece.slice(0, 6), t: [t.k] }, 2);
    return lead;
  }
  // the clans of the Orkish Territory and the warlords of the Broken Kingdom: small independent lords, never one realm
  function loreSpecial(ci, key, force) {
    const d = LORE_DEF[key], c = w.counties[ci];
    const top = getC(w.realmOf[ci]);
    if (d.special === 'clans') {
      if (top && orcish(top.race) && !top.liege && (w.realms.get(top.id) || { counties: [] }).counties.length <= ORK_MAX) return false;
      if (!force && !chance(0.08)) return false;
      if (!c.pops.some(g => orcish(g.r))) { addPop(c, 'orc', 'og_fhuartyrian_orc', capacity(c) * 0.3); tidyPops(c); }
      const g = c.pops.filter(x => orcish(x.r)).sort((a, b) => b.n - a.n)[0];
      const lr = makeLocalRuler(c, { cul: g.c, race: g.r }); seize([ci], lr, {}); setLiege(lr, null); T(c.k).gov = 'clan';
      return true;
    }
    if (d.special === 'warlords') {
      const r = top && w.realms.get(top.id);
      if (top && !top.liege && r && r.counties.length <= 3 && !w.lore.of[top.id]) return false;
      if (!force && !chance(0.08)) return false;
      const lr = makeLocalRuler(c); seize([ci], lr, {}); setLiege(lr, null); T(c.k).gov = 'warlords';
      return true;
    }
    if (d.special === 'none' && key === 'bone_island') { if (c.holder && !force) return false; if (c.holder) { setHolder(c.k, null); return true; } }
    return false;
  }
  const LORE_EXTINCT = ['k_larethil', 'k_thessaryn', 'k_selandor', 'k_talvenn', 'k_scathur'];
  function loreKeyOf(id) { return w.lore && w.lore.of ? w.lore.of[id] : undefined; }
  function yearLore() {
    if (!loreActive()) return;
    if (!w.lore) w.lore = { of: {} };
    const s = Math.min(1, (w.year - LORE_START) / Math.max(1, END_YEAR - 1 - LORE_START));
    refreshRealms();
    // 1. every nation of the Lore Bible has its realm, and its ruler proclaims it
    const nat = {};
    w.lore.of = {};
    for (const key in LORE_DEF) {
      const d = LORE_DEF[key]; if (d.special) continue;
      if (key === 'atlantis' && !w.flags.atlantean) continue;
      let r = loreRealm(key);
      if (r && w.lore.of[r.id]) r = null;                                   // one realm cannot be two nations
      if (r) { nat[key] = r; loreProclaim(key, r, false); continue; }
      const m = loreMerge(key, nat); if (m) { nat[key] = m; continue; }
      if (chance(0.05 + 0.5 * s * s)) { r = loreCreate(key, s); if (r) nat[key] = r; }
    }
    refreshRealms();
    // 2. the lands go to the nation they belong to
    const groups = new Map();
    for (const [ci, key] of LORE_OF) {
      const d = LORE_DEF[key]; if (loreProtected(ci)) continue;
      if (d.special) { if (loreSpecial(ci, key, false)) w.dirty = true; continue; }
      const n = nat[key]; if (!n) continue;
      const own = w.realmOf[ci]; if (own === n.id) continue;
      const gk = (own || 0) + '|' + key; if (!groups.has(gk)) groups.set(gk, []); groups.get(gk).push(ci);
    }
    for (const [gk, cis] of groups) {
      const [fromId, key] = gk.split('|'); const to = nat[key]; if (!to || !alive(to)) continue;
      const from = getC(+fromId);
      if (!chance(0.03 + 0.35 * s * s)) continue;
      const near = cis.filter(ci => w.counties[ci].nb.some(j => w.realmOf[j] === to.id));
      const take = (near.length ? near : cis).slice(0, Math.max(1, Math.ceil(cis.length * (0.3 + 0.7 * s))));
      const d = LORE_DEF[key];
      if (from && w.realms.has(from.id) && !w.wars.some(x => (x.att === to.id && x.def === from.id) || (x.att === from.id && x.def === to.id)) && chance(0.6 - 0.4 * s)) {
        canonWar(to, from, 'claim', take.slice(0, 6), { name: `Guerra de ${loreName(key)} pelas suas terras`, bonusA: 1.5 + 2 * s, minEnd: w.year + 1, forceEnd: w.year + 2 + Math.round(5 * (1 - s)), forceResult: 'att' });
      } else {
        seize(take, to, {});
        const how = from ? (w.realms.has(from.id) && (w.realms.get(from.id).counties.length > take.length) ? `${realmName(from)} cede` : `as últimas terras de ${realmName(from)} juntam-se a`) : 'juntam-se a';
        chron('title', `${take.length === 1 ? w.counties[take[0]].n : take.length + ' territórios'}: ${how} ${realmName(to)}.`.replace(/^(.)/, m => m.toUpperCase()), { c: [to.id].concat(from ? [from.id] : []), k: take.slice(0, 6) }, 1);
      }
    }
    lorePeoples(nat, s);
    loreTint();
    w.dirty = true;
  }
  // the nations of today are lands of their own peoples and faiths: in a nation's lands its people keep (or return to)
  // their own faith, and some of the other peoples settle into the nation's culture. Minorities remain.
  function lorePeoples(nat, s) {
    for (const key in nat) { const d = LORE_DEF[key]; const cu = d.cul && d.cul[0]; if (cu && w.cultures[cu] && FAITH0[cu]) w.cultures[cu].fai = FAITH0[cu]; }
    for (const [ci, key] of LORE_OF) {
      const d = LORE_DEF[key], n = nat[key];
      if (d.cul && !d.cul.length && !loreProtected(ci)) {            // lands of no single people: only the old branches fade back into their roots
        const c = w.counties[ci]; let ch = false;
        for (const g of c.pops.slice()) {
          let root = g.c; while (w.cultures[root] && w.cultures[root].parent && w.cultures[w.cultures[root].parent]) root = w.cultures[root].parent;
          if (root !== g.c) { const mv = g.n * (0.006 + 0.025 * s); if (mv > 0.5) { g.n -= mv; addPop(c, g.r, root, mv, g.f); ch = true; } }
        }
        if (ch) tidyPops(c);
        continue;
      }
      if (!n || !d.cul || !d.cul.length || w.realmOf[ci] !== n.id || loreProtected(ci)) continue;
      const c = w.counties[ci]; if (!c.pops.length) continue;
      const cu0 = d.cul[0], nf = FAITH0[cu0];
      let ch = false;
      for (const g of c.pops.slice()) {
        if (cultureIn(g.c, d.cul)) {
          // the branches a people grew in the old kingdoms come back to the nation's own name and faith
          let root = g.c; while (!d.cul.includes(root) && w.cultures[root] && w.cultures[root].parent) root = w.cultures[root].parent;
          if (!d.cul.includes(root)) root = cu0;
          const f = FAITH0[root] || nf;
          if (root !== g.c || (f && g.f !== f && faithFits(f, root))) { const mv = g.n * (0.006 + 0.025 * s); if (mv > 0.5) { g.n -= mv; addPop(c, g.r, root, mv, faithFits(f, root) ? f : g.f); ch = true; } }
        } else if (w.cultures[g.c] && w.cultures[g.c].parent && w.cultures[w.cultures[g.c].parent]) {
          // a minority's branch of the old kingdoms fades back into its own people
          const mv = g.n * (0.006 + 0.025 * s); if (mv > 0.5) { g.n -= mv; addPop(c, g.r, w.cultures[g.c].parent, mv, g.f); ch = true; }
        } else if (nf && g.f !== nf && faithFits(nf, g.c) && !(FAITH_PEOPLE[g.f] && faithFits(g.f, g.c))) {   // a people's own faith stays theirs
          // other peoples who can share the nation's faith come to it slowly
          const mv = g.n * (0.002 + 0.01 * s); if (mv > 0.5) { g.n -= mv; addPop(c, g.r, g.c, mv, nf); ch = true; }
        } else if (accepts(cu0, g.r)) {
          const mv = g.n * (0.001 + 0.006 * s); if (mv > 0.5) { g.n -= mv; addPop(c, g.r, cu0, mv, nf); ch = true; }
        } else if (d.race !== 'vampire') {
          // peoples the nation cannot take in thin out slowly, and the nation's own people fill the land
          const mv = g.n * (0.001 + 0.005 * s); if (mv > 0.5) { g.n -= mv; addPop(c, d.race || originRace(cu0), cu0, mv * 0.6, nf); ch = true; }
        }
      }
      if (ch) tidyPops(c);
    }
  }
  // the treaties at the end of the age fix the borders the Age of Renewal inherits
  function settleLore() {
    w.flags.loreSettled = w.year;
    if (!w.lore) w.lore = { of: {} };
    for (const x of w.wars.slice()) endWar(x, 'white');
    refreshRealms();
    const nat = {}; w.lore.of = {};
    for (const key in LORE_DEF) {
      const d = LORE_DEF[key]; if (d.special) continue;
      let r = loreRealm(key); if (r && w.lore.of[r.id]) r = null;
      if (!r) { const m = loreMerge(key, nat); if (m) { nat[key] = m; continue; } }
      if (!r) r = loreCreate(key, 1);
      if (r) { nat[key] = r; loreProclaim(key, r, true); }
      refreshRealms();
    }
    let moved = 0;
    for (const [ci, key] of LORE_OF) {
      if (loreProtected(ci)) continue;
      const d = LORE_DEF[key];
      if (d.special) { if (loreSpecial(ci, key, true)) moved++; continue; }
      const n = nat[key]; if (!n || w.realmOf[ci] === n.id) continue;
      seize([ci], n, {}); moved++;
    }
    refreshRealms();
    // crowns of realms that are gone: the old kingdoms of the Elven Wars do not survive the age
    for (const k of LORE_EXTINCT) if (T(k) && T(k).holder) setHolder(k, null);
    for (const ch of w.living) for (const k of ch.titles.slice()) {
      const t = T(k); if (t.t === 'c') continue;
      const key = loreKeyOf(topLiege(ch).id); if (key && k === loreTitleKey(key)) continue;
      if (key && !ch.liege) { setHolder(k, null); continue; }             // a nation of today wears only its own crown
      const r = w.realms.get(topLiege(ch).id);
      if (!r || !t.dj.some(ci => w.realmOf[ci] === topLiege(ch).id)) setHolder(k, null);
    }
    w.dirty = true; refreshRealms(); loreTint(); w.dirty = true; refreshRealms();
    chron('world', `Ano ${w.year} AGT: tratados, cessões e o cansaço de cinco mil anos de guerras fixam as fronteiras que a Age of Renewal herdará${moved ? ` — ${moved} territórios mudam de mãos` : ''}.`, {}, 3);
  }
  // ------------------------------------------------------------ canonical lives
  const CANON_NAMES = { xyarrine: ['Xyarrine', 'og_myndorian'], rivundor: ['Rivundor', 'og_myndorian'], draeven: ['Draeven', 'og_myndorian'],
    nysserith: ['Nysserith', 'og_myndorian'], lya: ['Lya', 'og_myndorian'], myrrhael: ['Myrrhael', 'og_myndorian'], mynduimar_old: ['Mynduimar', 'og_myndorian'],
    oroastelle: ['Oroastelle', 'og_scathuri'], oroador: ['Oroador', 'og_scathuri'], scathela: ['Scathela', 'og_scathuri'], sliabeia: ['Sliabeia', 'og_scathuri'] };
  const CANON_NEW = { scathana: ['Scathana', 'og_scathuri', 'high_elf', true], passenra: ['Passenra', 'og_scathuri', 'high_elf', true],
    aislothea: ['Aislothea', 'og_thessaric', 'high_elf', true], xyuirrus: ['Xyuirrus', 'og_myndorian', 'dark_elf', false],
    vaeth: ['Vaeth', 'og_myndorian', 'dark_elf', false], ingerin: ['Ingerin', 'og_myndorian', 'dark_elf', false] };
  function canonRef(k) {
    w.canon = w.canon || {};
    if (k === '@scathur') return holderTop('k_scathur');
    let c = getC(w.canon[k]);
    if (c) return c;
    const nm = CANON_NAMES[k];
    if (nm) { c = [...w.chars.values()].find(x => x.name === nm[0] && x.cul === nm[1] && !x.dead && x.born < 0) || [...w.chars.values()].find(x => x.name === nm[0] && x.cul === nm[1]); }
    else if (CANON_NEW[k]) {
      const [n, cul, race, fem] = CANON_NEW[k];
      c = makeChar({ name: n, cul, race, fem, fai: cultureFaith(cul), born: now() - randInt(60, 250), dyn: newDynasty(cul) });
    }
    if (c) { w.canon[k] = c.id; if (CANON_UNTIL[k]) { c.canonUntil = CANON_UNTIL[k] + 0.5; c.life = Math.max(c.life || 0, CANON_UNTIL[k] + 5 - c.born); } }
    return c || null;
  }
  function initCanonLives() {
    w.canon = w.canon || {};
    w.canonIdx = 0;
    for (const k in CANON_NAMES) canonRef(k);
  }
  function canonTitleTake(ch, tk) {
    const t = T(tk); if (!t || !ch) return;
    refreshRealms();
    if (t.t === 'c' || t.t === 'd') {
      const cs = (t.t === 'c' ? [t.ci] : t.dj).filter(ci => ci && !w.counties[ci].hidden && w.counties[ci].holder !== ch.id);
      if (cs.length) seize(cs, ch, {});
      setHolder(tk, ch.id);
    } else {
      // a crown changes hands: the new ruler takes the old ruler's titles and vassals
      const old = holderTop(tk);
      if (old && old !== ch) {
        for (const k of old.titles.slice()) setHolder(k, ch.id);
        for (const v of w.living) if (v.liege === old.id && v !== ch) setLiege(v, ch.id);
      } else setHolder(tk, ch.id);
    }
    setLiege(ch, null); ch.court = null;
    w.dirty = true; refreshRealms();
  }
  function canonDie(ch, cause, heir) {
    if (!ch || !alive(ch)) return;
    if (heir && alive(heir) && heir !== ch) {
      for (const k of ch.titles.slice()) setHolder(k, heir.id);
      for (const v of w.living) if (v.liege === ch.id && v !== heir) setLiege(v, heir.id);   // the realm passes whole to the heir
      setLiege(heir, null); heir.court = null;
    }
    w._scripted = true; die(ch, cause); w._scripted = false;
    refreshRealms();
  }
  function canonStep(e) {
    const say = (txt, who, imp = 2) => { if (txt) chron('world', `Ano ${w.year} AGT: ${txt}`, { c: (who || []).filter(Boolean).map(c => c.id) }, imp); };
    switch (e.k) {
      case 'spawn': {
        const a = makeChar({ name: 'Alparos', cul: 'og_scathuri', race: 'high_elf', fem: false, fai: cultureFaith('og_scathuri'), born: -6,
          dyn: newDynasty('og_scathuri', 'White-Dragon'), tr: ['lustful', 'greedy', 'patient', 'deceitful', 'brave', 'gregarious', 'ambitious', 'arbitrary', 'vengeful'] });
        a.st = a.st.map(v => Math.max(v, 14)); w.canon.alparos = a.id; a.canonUntil = CANON_UNTIL.alparos + 0.5; a.life = 2200;
        say(e.text, [a], 3); break;
      }
      case 'take': { const c = canonRef(e.who); canonTitleTake(c, e.title); say(e.text, [c]); break; }
      case 'create': { const c = canonRef(e.who); const t = T(e.title); if (c && t) { setHolder(e.title, c.id); t.created = w.year; if (e.alias) t.alias = e.alias; } say(e.text, [c]); break; }
      case 'marry': { const a = canonRef(e.a), b = canonRef(e.b); if (a && b && alive(a) && alive(b)) { marry(a, b); chron('family', `${fullName(a)} casa com ${fullName(b)}.`, { c: [a.id, b.id] }, 1); } break; }
      case 'birth': {
        const mom = canonRef(e.mother); if (!mom || !alive(mom)) break;
        const dad = e.father === '@spouse' ? getC(mom.spouse) : canonRef(e.father);
        const base = e.secret || !dad ? mom : (e.mother === 'xyarrine' ? mom : dad);
        const elves = dad && ELVES.has(dad.race) && ELVES.has(mom.race);
        const race = dad ? (elves ? base.race : childRace(mom, dad)) : mom.race;
        const kid = makeChar({ name: e.name, fem: !!e.fem, cul: base.cul, fai: base.fai, race, father: dad ? dad.id : null, mother: mom.id, dyn: base.dyn || mom.dyn, born: now() });
        mom.kids.push(kid.id); if (dad) dad.kids.push(kid.id);
        if (e.secret) kid.secretFather = true;
        if (e.key === 'heir') { w.canon.heir_xyarrine = kid.id; kid.canonUntil = 600; kid.life = Math.max(kid.life, 700); }
        if (e.secret) chron('family', `Nasce ${kid.name}, filh${kid.fem ? 'a' : 'o'} de ${fullName(mom)} — e, em segredo, de ${fullName(dad)}.`, { c: [mom.id, kid.id] }, 1);
        break;
      }
      case 'lovers': { const a = canonRef(e.a), b = canonRef(e.b); w.flags.desertRoutes = w.year; say(e.text, [a, b], 2); break; }
      case 'note': say(e.text, (e.who || []).map(canonRef)); break;
      case 'war': {
        const att = e.att === '@scathur' ? holderTop('k_scathur') : canonRef(e.att);
        const def = e.defTitle ? holderTop(e.defTitle) : canonRef(e.defWho);
        const A = att && topLiege(att), D = def && topLiege(def);
        if (A && D && A !== D && w.realms.has(A.id) && w.realms.has(D.id)) {
          const tg = borderOf(D, A).slice(0, 3);
          canonWar(A, D, 'claim', tg, { name: e.name, minEnd: w.year + Math.ceil(e.dur * 0.6), forceEnd: w.year + e.dur, forceResult: e.result });
        }
        if (e.then) { const t2 = Object.assign({}, e.then, { y: w.year + e.dur }); w.canonLater = (w.canonLater || []).concat([t2]); }
        break;
      }
      case 'execute': case 'murder': case 'death': {
        const c = canonRef(e.who);
        let heir = e.heir ? (e.heir === 'Nyauwen' ? getC(w.canon.heir_xyarrine) : canonRef(e.heir)) : null;
        if (c && alive(c)) { say(e.text, [c, e.by ? canonRef(e.by) : null], e.k === 'execute' ? 3 : 2); canonDie(c, e.k === 'execute' ? 'execution' : e.k === 'murder' ? 'murder' : e.cause === 'accident' ? 'accident' : 'natural', heir); }
        break;
      }
      case 'free': { const c = canonRef(e.who); if (c) { c.canonUntil = 0; c.life = Math.max(ageOf(c) + 50, drawLife(c.race, ageOf(c))); } break; }
    }
  }
  function canonLivesTick() {
    if (!S.canonEvents) return;
    const t = w.year + Math.min(w.month, MONTHS - 1) / 7;
    while (w.canonIdx < CANON_LIVES.length && CANON_LIVES[w.canonIdx].y <= t) {
      const e = CANON_LIVES[w.canonIdx++];
      try { canonStep(e); } catch (err) { chron('world', `(vida canónica: ${err.message})`, {}, 1); }
    }
    if (w.canonLater && w.canonLater.length) {
      const due = w.canonLater.filter(e => e.y <= t); w.canonLater = w.canonLater.filter(e => e.y > t);
      for (const e of due) try { canonStep(e); } catch (err) { chron('world', `(vida canónica: ${err.message})`, {}, 1); }
    }
  }
  // re-plan what follows an event of the long Elven Wars once it happens
  function replanAfter(key, base = w.year) {
    const nx = { blood_rites: [['shadow_rites', 200, 500]], shadow_rites: [['eclipse', 300, 700]], eclipse: [['elven_end', 15, 60], ['goblin_mig', 5, 80], ['broken', 250, 1100]], goblin_mig: [['korag', 80, 500]] }[key] || [];
    for (const [k, a, b] of nx) {
      const ny = Math.min(k === 'korag' || k === 'broken' ? 4450 : k === 'goblin_mig' ? 4300 : 4900, base + randInt(a, b));
      setAgenda(k, ny);
      replanAfter(k, ny);
    }
  }
  function elvenWarsPhase() {
    if (!S.canonEvents || !w.flags.elvenWars || w.flags.elvenEnd) return;
    const myn = holderTop('k_myndor');
    if (myn) { const r = w.realms.get(myn.id); const n = r ? r.counties.length : 0; if (n >= (w.flags.mynPeak || 0) + 3 || !w.flags.mynPeak) { w.flags.mynPeak = Math.max(n, w.flags.mynPeak || 0); w.flags.mynPeakY = w.year; } }
    const stall = w.year - Math.max(w.flags.mynPeakY || 11, w.flags.shadowRites || w.flags.bloodRites || 0);
    const open = k => w.agenda.find(a => a.key === k && !a.done);
    // Myndor has stopped growing: it turns to blood magic, and later to shadow arts
    // distress: Myndor stops growing, loses much of what it held, or is losing a war
    const held = myn && w.realms.get(myn.id) ? w.realms.get(myn.id).counties.length : 0;
    const distress = myn && ((w.flags.mynPeak && held < w.flags.mynPeak * 0.75) || ((myn.exh || 0) > 0.4 && atWar(myn.id)));
    if (open('blood_rites') && w.year >= 120 && (stall >= 60 || distress) && chance(distress ? 0.2 : 0.12)) { setAgenda('blood_rites', w.year); return; }
    // the vampires were not enough: the shadow arts
    if (w.flags.bloodRites && open('shadow_rites') && w.year >= w.flags.bloodRites + 80 && (stall >= 60 || distress) && chance(distress ? 0.12 : 0.06)) { setAgenda('shadow_rites', w.year); return; }
    // the servant peoples rise when their masters falter: a war, exhaustion or a new king
    if (w.flags.shadowRites && open('eclipse') && w.year >= w.flags.shadowRites + 150 && w.year >= (CANON_UNTIL.xyarrine || 0) + 5) {
      const weak = myn && (atWar(myn.id) || (myn.exh || 0) > 0.3 || w.year - (myn.lastSucc || 0) < 3);
      if (chance(weak ? 0.04 : 0.008)) setAgenda('eclipse', w.year);
    }
  }
  function setAgenda(key, y) { const a = w.agenda.find(x => x.key === key); if (a && !a.done) { a.y = y; w.agenda.sort((p, q) => p.y - q.y); } }

  function holderTop(titleKey) { const t = T(titleKey); const h = t && getC(t.holder); return h && alive(h) ? topLiege(h) : null; }
  function largestOf(pred) {
    refreshRealms();
    let best = null, bn = 0;
    for (const [id, r] of w.realms) { const c = getC(id); if (c && pred(c, r) && r.counties.length > bn) { bn = r.counties.length; best = c; } }
    return best;
  }
  function realmByCulture(cul, region) {
    return largestOf((c, r) => c.cul === cul || (region && r.counties.some(ci => w.counties[ci].region === region) && r.counties.filter(ci => w.counties[ci].cul === cul).length > r.counties.length / 2));
  }
  function participant(titleKey, cul) { return holderTop(titleKey) || (cul ? realmByCulture(cul) : null); }
  function canonWar(att, def, cb, targets, o) {
    if (!att || !def || att === def || !alive(att) || !alive(def)) return null;
    for (const x of w.wars.slice()) if ((x.att === att.id && x.def === def.id) || (x.att === def.id && x.def === att.id)) endWar(x, 'white');
    w.truces.delete(truceKey(att, def));
    for (const p of w.pacts) if (p.type !== 'coalition' && p.members.includes(att.id) && p.members.includes(def.id)) leavePact(p, att.id);
    return declareWar(att, def, cb, targets && targets.length ? targets : borderOf(def, att).slice(0, 5), Object.assign({ canon: true }, o || {}));
  }
  function borderOf(of, against) {
    refreshRealms();
    const r = w.realms.get(of.id); if (!r) return [];
    const b = r.counties.filter(i => w.counties[i].nb.some(j => w.realmOf[j] === against.id));
    if (b.length) return b;
    return r.counties.filter(i => w.counties[i].snb.some(j => w.realmOf[j] === against.id)).concat(r.counties.slice(0, 3));
  }
  function seize(counties, ruler, o = {}) {
    for (const ci of counties) {
      const c = w.counties[ci];
      const old = getC(c.holder);
      setHolder(c.k, ruler.id);
      if (o.people) { c.pops = []; derive(c); c.pop = 0; addPop(c, o.people.r, o.people.c, capacity(c) * (o.people.fill || 0.6), ruler.fai); if (o.people.mix) for (const [r, s] of o.people.mix) addPop(c, r, o.people.c, capacity(c) * s, ruler.fai); tidyPops(c); }
      c.hidden = false; c.wild = false;
      if (o.dev) c.dev = o.dev;
      if (o.mod) c.mod = o.mod;
      if (old && old !== ruler && !old.titles.some(k => T(k).ci)) for (const k of old.titles.slice()) setHolder(k, null);
    }
    refreshAdjacency();
    w.dirty = true;
  }
  function claimsAround(counties, years) {
    refreshRealms();
    const set = new Set(counties), neigh = new Set();
    for (const ci of counties) for (const j of [...w.counties[ci].nb, ...w.counties[ci].snb]) if (!set.has(j) && w.realmOf[j]) neigh.add(w.realmOf[j]);
    for (const id of neigh) { const o = getC(id); const tg = pick(counties); if (o && tg) addClaim(o.dyn || o.id, tg, years); }
  }
  function regionSplit(region, fn) { return (regionCounties[region] || []).filter(ci => !w.counties[ci].hidden && !w.counties[ci].free && fn(w.counties[ci])); }
  function centroid(list) { let x = 0, y = 0; for (const ci of list) { x += w.counties[ci].x; y += w.counties[ci].y; } return [x / list.length, y / list.length]; }

  const EVENTS = {
    elven_wars() {
      w.flags.elvenWars = w.year;
      const myn = participant('k_myndor', 'og_myndorian');
      const lar = participant('k_larethil', 'og_larethian');
      if (!myn) return;
      const lya = w.living.find(c => c.name === 'Lylis' && c.cul === 'og_larethian');
      if (lar && lya && alive(lya) && !lya.spouse && !lar.spouse) marry(lar, lya);
      myn.rival = lar ? lar.id : null;
      if (lar) addRel(myn.id, lar.id, -80);
      refreshRealms();
      const grianua = participant('k_grianua');
      const targets = [];
      for (const ci of w.realms.get(myn.id).counties) for (const j of w.counties[ci].nb) {
        const rid = w.realmOf[j];
        const o = rid && getC(rid);
        if (o && rid !== myn.id && ELVES.has(o.race) && o.race !== 'dark_elf' && (!grianua || rid !== grianua.id) && !targets.includes(j)) targets.push(j);
      }
      for (const j of targets) addClaim(myn.dyn, j, 300);
      chron('world', `Ano ${w.year} AGT: Rivundor recusa a afronta de Larethil e os exércitos de Myndor marcham para lá dos Picos Cinzentos. Começam as Guerras Élficas.`, { c: [myn.id].concat(lar ? [lar.id] : []), t: ['k_myndor'] }, 3);
      // the first war is against Larethil, for a county on the border
      const larT = lar ? targets.filter(j => w.realmOf[j] === lar.id) : [];
      const first = larT.length ? larT[0] : pick(targets);
      if (first) { const def = getC(w.realmOf[first]); canonWar(myn, def, 'claim', [first], { name: def === lar ? 'Primeira campanha de Myndor contra Larethil' : 'Primeira campanha de Myndor' }); }
    },
    verdant() {
      const myn = participant('k_myndor', 'og_myndorian');
      const mem = [participant('k_talvenn', 'og_talvenni'), participant('k_selandor', 'og_selandorian'), participant('k_thessaryn', 'og_thessaric')].filter(Boolean);
      const uniq = [...new Set(mem)].filter(x => x !== myn);
      if (uniq.length >= 2) formPact('league', 'Pacto Verdejante', uniq.map(x => x.id), 38);
      chron('world', `Ano ${w.year} AGT: ${uniq.map(realmName).join(', ')} formam o Pacto Verdejante para travar Myndor. Começa a Revolta Verdejante, pelas florestas sagradas e pelos vales dos rios.`, { c: uniq.map(x => x.id) }, 3);
      if (myn && uniq.length) { const lead = uniq.sort((a, b) => realmStrength(b.id) - realmStrength(a.id))[0]; const w2 = canonWar(lead, myn, 'historic', borderOf(myn, lead).slice(0, 5), { name: 'Revolta Verdejante', minEnd: 30, forceEnd: 37 }); if (w2) for (const m of uniq) if (m !== lead && !w2.aAll.includes(m.id)) w2.aAll.push(m.id); }
    },
    larethil() {
      const myn = participant('k_myndor', 'og_myndorian');
      const lar = participant('k_larethil', 'og_larethian');
      if (!myn || !lar || myn === lar) { chron('world', `Ano ${w.year} AGT: Larethil já não existe como reino; o seu fim chegou mais cedo nesta história.`, {}, 2); return; }
      refreshRealms();
      canonWar(myn, lar, 'historic', w.realms.get(lar.id).counties.slice(0, 12), { name: 'Queda de Larethil', bonusA: 1.7, minEnd: 46, forceEnd: 49, forceResult: 'att' });
      w.flags.larethilKing = lar.id;
      chron('world', `Ano ${w.year} AGT: cerco, traição e guerra — Myndor lança-se sobre Larethil.`, { c: [myn.id, lar.id] }, 3);
      w.scheduled.push({ y: 49, type: 'larethil_fall' });
    },
    grianua_int() {
      const gri = participant('k_grianua', 'og_grianuan');
      const myn = participant('k_myndor', 'og_myndorian');
      if (!gri || !myn) return;
      gri.bonusAggr = { y: 67, m: 1.8 };
      chron('world', `Ano ${w.year} AGT: movida pelo luto, a vingança e a necessidade, ${realmName(gri)} entra nas Guerras Élficas. Começa a Intervenção Grianuana.`, { c: [gri.id] }, 3);
      canonWar(gri, myn, 'historic', borderOf(myn, gri).slice(0, 5), { name: 'Intervenção Grianuana', bonusA: 1.3, minEnd: 60, forceEnd: 67 });
    },
    desert_dip() {
      const myn = participant('k_myndor', 'og_myndorian'); if (!myn) return;
      const desert = [...w.realms.keys()].map(getC).filter(c => c && !c.liege && w.realms.get(c.id).counties.some(ci => w.counties[ci].region === 'og_region_eshkabar'));
      for (const d of desert.slice(0, 6)) formPact('nap', `Acordo do Deserto ${shortName(myn)}–${shortName(d)}`, [myn.id, d.id], 76);
      chron('world', `Ano ${w.year} AGT: Diplomacia do Deserto — Myndor faz acordos instáveis com ${desert.length} comunidades de Eshkabar: passagem segura, recursos e cooperação limitada.`, { c: [myn.id] }, 2);
    },
    eldar() {
      const gri = participant('k_grianua', 'og_grianuan'), tal = participant('k_talvenn', 'og_talvenni');
      if (gri && tal && gri !== tal) { formPact('alliance', 'Acordo Eldar', [gri.id, tal.id], null); addRel(gri.id, tal.id, 60); }
      chron('world', `Ano ${w.year} AGT: Grianua e ${tal ? realmName(tal) : 'Vaeloria'} assinam o Acordo Eldar — diplomacia, defesa mútua e expansão coordenada.`, { c: [gri, tal].filter(Boolean).map(x => x.id) }, 3);
    },
    desert_all() {
      const mem = [participant('k_selandor', 'og_selandorian'), participant('k_thessaryn', 'og_thessaric')].filter(Boolean);
      const desert = [...w.realms.keys()].map(getC).filter(c => c && !c.liege && w.realms.get(c.id).counties.some(ci => w.counties[ci].region === 'og_region_eshkabar'));
      for (const m of mem) for (const d of desert.slice(0, 3)) formPact('alliance', `Aliança do Deserto ${shortName(m)}–${shortName(d)}`, [m.id, d.id], 160);
      chron('world', `Ano ${w.year} AGT: Alianças do Deserto — Selandor e Thessaryn aliam-se a povoações-chave de Eshkabar para conter Myndor.`, { c: mem.map(x => x.id) }, 2);
    },
    blood_rites() { myndorRite(true); },
    shadow_rites() { myndorRite(false); },
    eclipse() {
      const myn = participant('k_myndor', 'og_myndorian');
      const ash = regionSplit('og_region_ashen_peaks', () => true);
      if (!ash.length) return;
      w.flags.eclipse = w.year;
      refreshRealms();
      // the rebels: the lord who holds the seat of the rites, else a lord of the rites, else any of the created
      const forb = (w.forbidden || []).map(getC).filter(c => c && alive(c) && isAdult(c));
      const seatOf = k => T(k) && T(k).ci ? w.counties[T(k).ci] : null;
      const pickRebel = (race, seatK) => { const s = seatOf(seatK); const h = s && getC(s.holder); if (h && h.race === race && alive(h)) return h; return forb.find(c => c.race === race && c.riteLord) || forb.find(c => c.race === race); };
      const fai = myn ? myn.fai : 'og_myndorian_creed';
      const vamp = pickRebel('vampire', 'c_umbrspire') || makeChar({ cul: 'og_bluttadyan', fai, race: 'vampire', fem: chance(0.5), born: now() - randInt(40, 120), tr: ['ambitious', 'wrathful', 'vengeful'] });
      const shad = pickRebel('shadow_elf', 'c_ulaedor') || makeChar({ cul: 'og_umbral', fai, race: 'shadow_elf', fem: chance(0.5), born: now() - randInt(60, 120), tr: ['ambitious', 'deceitful', 'brave'] });
      for (const c of [vamp, shad]) { c.cul = c.race === 'vampire' ? 'og_bluttadyan' : 'og_umbral'; c.court = null; c.bound = null; if (!c.dyn) c.dyn = newDynasty(c.cul); setLiege(c, null); }
      vamp.tr = vamp.tr.filter(t => t !== 'vampiric'); vamp.tr.push('vampiric');
      // the seat of the rites and the lands of the Ashen Peaks around it
      const mynCap = myn ? capitalCounty(myn) : null;
      const zone = (seatK, duchyK, n, avoid) => {
        const s = seatOf(seatK); if (!s) return [];
        const dj = T(duchyK) ? T(duchyK).dj.filter(ci => ash.includes(ci)) : [];
        const ashSet = new Set(ash);
        const rim = ci => w.counties[ci].nb0.some(j => !ashSet.has(j));       // the edges of the Ashen Peaks: Myndor keeps the heart
        const rest = ash.filter(ci => !dj.includes(ci) && !avoid.includes(ci) && rim(ci) && (!mynCap || ci !== mynCap.i)).sort((a, b) => Math.hypot(w.counties[a].x - s.x, w.counties[a].y - s.y) - Math.hypot(w.counties[b].x - s.x, w.counties[b].y - s.y));
        return dj.concat(rest).filter(ci => !avoid.includes(ci) && (!mynCap || ci !== mynCap.i)).slice(0, n);
      };
      const nw = zone('c_umbrspire', 'd_umbrspire', 8, []);
      const se = zone('c_ulaedor', 'd_ulaedor', 9, nw);
      seize(nw, vamp, {}); seize(se, shad, {});
      // the rebels' peoples: vampires stay few (they need others to feed on); shadow elves are a whole people
      for (const ci of nw) { const c = w.counties[ci]; const have = c.pops.filter(g => g.r === 'vampire').reduce((a, g) => a + g.n, 0); if (have < c.pop * 0.02) addPop(c, 'vampire', 'og_bluttadyan', c.pop * 0.02 - have, fai); tidyPops(c); }
      for (const ci of se) { const c = w.counties[ci]; const have = c.pops.filter(g => g.r === 'shadow_elf').reduce((a, g) => a + g.n, 0); if (have < c.pop * 0.25) addPop(c, 'shadow_elf', 'og_umbral', c.pop * 0.25 - have, fai); tidyPops(c); }
      makeTitle('k_bluttadya', 'k', 'Bluttadya', [150, 20, 45], nw, vamp.id, 'vampiric');
      makeTitle('k_shadowlands', 'k', 'Shadowlands', [55, 50, 85], se, shad.id, 'warlords');
      T('k_bluttadya').fixedName = false;
      T('k_bluttadya').created = w.year; if (T('k_shadowlands')) T('k_shadowlands').created = w.year;
      chron('world', `Ano ${w.year} AGT: a Revolta do Eclipse — os vampiros e os elfos-sombra, criados por Myndor para servir a sua expansão, erguem-se contra os seus senhores. ${fullName(vamp)} reclama Bluttadya; ${fullName(shad)} reclama as Shadowlands. Os Picos Cinzentos fraturam-se e Myndor fica cercado, mas o coração das montanhas continua seu.`, { c: [vamp.id, shad.id].concat(myn ? [myn.id] : []), t: ['k_bluttadya', 'k_shadowlands'] }, 3);
      if (myn && alive(myn)) {
        const minEnd = w.year + 2, forceEnd = Math.max(151, w.year + 3);
        canonWar(vamp, myn, 'historic', borderOf(myn, vamp).slice(0, 4), { name: 'Revolta do Eclipse (Bluttadya)', bonusA: 1.8, minEnd, forceEnd, forceResult: 'att' });
        canonWar(shad, myn, 'historic', borderOf(myn, shad).slice(0, 4), { name: 'Revolta do Eclipse (Shadowlands)', bonusA: 1.8, minEnd, forceEnd, forceResult: 'att' });
        addRel(vamp.id, myn.id, -120); addRel(shad.id, myn.id, -120);
        // the freed peoples stand together so that Myndor cannot take them back one by one
        formPact('alliance', 'Pacto do Eclipse', [vamp.id, shad.id], null); addRel(vamp.id, shad.id, 40);
        // beyond the Ashen Peaks, lands held only by force break away
        refreshRealms();
        const ashS = new Set(ash); let lostOut = 0;
        for (const ci of (w.realms.get(myn.id) || { counties: [] }).counties.slice()) {
          const c = w.counties[ci]; if (ashS.has(ci)) continue;
          const de = c.pops.filter(g => g.r === 'dark_elf').reduce((a, g) => a + g.n, 0);
          if (de > c.pop * 0.3 || !chance(0.6)) continue;
          const lr = makeLocalRuler(c); const old = getC(c.holder);
          setHolder(c.k, lr.id); setLiege(lr, null); lostOut++;
          if (old && old !== myn && !old.titles.some(k => T(k).ci)) for (const k of old.titles.slice()) setHolder(k, null);
        }
        if (lostOut) chron('world', `Com Myndor dividido, ${lostOut} terras que dominava fora dos Picos Cinzentos libertam-se.`, { c: [myn.id] }, 2);
        myn.exh = 0.6;
      }
    },
    twilight() {
      const myn = participant('k_myndor', 'og_myndorian');
      let n = 0;
      if (myn) for (const war of w.wars.slice()) if ((war.att === myn.id || war.def === myn.id) && !/Eclipse/.test(war.name)) { endWar(war, 'white'); n++; }
      chron('world', `Ano ${w.year} AGT: Thessaryn orquestra o Tratado do Repouso do Crepúsculo. ${n ? (n === 1 ? 'Uma guerra para' : n + ' guerras param') : 'As hostilidades abrandam'} — uma pausa frágil, com trocas de prisioneiros e novas alianças.${w.flags.eclipse ? ' A Revolta do Eclipse continua.' : ''}`, {}, 3);
    },
    elven_end() {
      const myn = participant('k_myndor', 'og_myndorian');
      const gri = participant('k_grianua', 'og_grianuan');
      if (myn) { myn.exh = 0.7; myn.infamy = (myn.infamy || 0) + 20; }
      if (gri) {
        refreshRealms();
        const r = w.realms.get(gri.id);
        const t = makeTitle('e_grianua', 'e', 'Grianua', [44, 80, 171], r ? r.counties : [], gri.id, govKey(gri));
        t.fixedName = false;
        gri.bonusAggr = { y: w.year + 450, m: 1.15 };
      }
      w.flags.elvenEnd = w.year;
      chron('world', `Ano ${w.year} AGT: fim das Guerras Élficas, ao fim de ${w.year - 11} anos. A unidade élfica nunca mais será recuperada; Myndor fica cercado por Bluttadya e pelas Shadowlands, mas inexpugnável no interior dos Picos Cinzentos.${gri ? ` ${fullName(gri)} eleva Grianua a império.` : ''}`, { c: [myn, gri].filter(Boolean).map(x => x.id), t: gri ? ['e_grianua'] : [] }, 3);
    },
    sky() {
      w.flags.sky = w.year;
      for (const ci of SKY) w.counties[ci].hidden = false;
      refreshAdjacency();
      const cap = w.counties[AETHEREA[0]];
      const ruler = makeChar({ cul: 'og_aetherean', fai: 'og_artists_devotion', race: 'wingedfolk', fem: chance(0.5), born: now() - randInt(30, 50), dyn: newDynasty('og_aetherean') });
      seize(AETHEREA, ruler, { people: { r: 'wingedfolk', c: 'og_aetherean', fill: 0.35 }, dev: 18, mod: 'Cidades nas nuvens' });
      for (const ci of AETHEREA) setHolder(w.counties[ci].k, ruler.id);
      const t = T('k_aetherea'); if (t) { setHolder('k_aetherea', ruler.id); t.gov = 'league'; }
      chron('world', `Ano ${w.year} AGT: os Arquipélagos Flutuantes erguem-se acima das nuvens — Aetherea a noroeste e a tempestuosa Fersturm a nordeste, terra sem dono que só quem voa pode alcançar. Os Wingedfolk dominam primeiro o mundo celeste e fundam cidades em Aetherea, sob ${fullName(ruler)}.`, { c: [ruler.id], t: ['k_aetherea'], k: [cap.i] }, 3);
    },
    // the Wolfkin of Tiluan rise south of Morphicca, wander south-west into the lands of the minotaurs, are beaten back by
    // them and settle further south, where Tiluan stands today
    tiluan_trek() {
      refreshRealms();
      const home = []; for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.hidden || LORE_OF.get(i) === 'tiluan') continue; let n = 0; for (const g of c.pops) if (g.c === 'og_tiluani') n += g.n; if (n > 50) home.push([i, n]); }
      const land = (LORE_LAND.tiluan || []).slice(); if (!home.length || !land.length) return;
      const [hx, hy] = centroid(home.map(h => h[0])), [lx, ly] = centroid(land);
      const mx = (hx * 0.45 + lx * 0.55), my = (hy * 0.45 + ly * 0.55);                 // half way: the borderlands of the minotaurs
      const wm = (LORE_LAND.werdmag || []).filter(i => !w.counties[i].hidden).sort((a, b) => Math.hypot(w.counties[a].x - mx, w.counties[a].y - my) - Math.hypot(w.counties[b].x - mx, w.counties[b].y - my));
      const stop = (wm.length ? wm : land).slice(0, 3);
      for (const [ci] of home) { const c = w.counties[ci]; for (const g of c.pops) if (g.c === 'og_tiluani') { const mv = g.n * 0.6; g.n -= mv; const dst = w.counties[stop[0]]; addPop(dst, g.r, 'og_tiluani', mv * 0.5, g.f); } tidyPops(c); derive(c); }
      for (const ci of stop) { const c = w.counties[ci]; tidyPops(c); derive(c); }
      refreshRealms();
      const ruler = makeLocalRuler(w.counties[stop[0]], { cul: 'og_tiluani', race: 'wolfkin' });
      const hold = getC(w.realmOf[stop[0]]);
      seize(stop.slice(0, 2), ruler, {}); setLiege(ruler, null);
      w.flags.tiluanTrek = ruler.id;
      chron('world', `Ano ${w.year} AGT: os Wolfkin (o povo-lobo) de Tiluan, que se tinham erguido ao sul de Morphicca, migram para sudoeste e instalam-se nas fronteiras das terras dos minotauros.`, { c: [ruler.id], k: stop }, 3);
      if (hold && hold !== ruler && alive(hold) && w.realms.has(hold.id)) canonWar(hold, ruler, 'claim', [stop[0], stop[1]].filter(Boolean), { name: 'Guerra dos Minotauros contra os Wolfkin', bonusA: 1.5, minEnd: w.year + 4, forceEnd: w.year + 12, forceResult: 'att' });
    },
    tiluan_settle() {
      refreshRealms();
      const land = (LORE_LAND.tiluan || []).filter(i => !w.counties[i].hidden); if (!land.length) return;
      const lead = getC(w.flags.tiluanTrek); const ruler = lead && alive(lead) ? lead : makeLocalRuler(w.counties[land[0]], { cul: 'og_tiluani', race: 'wolfkin' });
      const src = []; for (let i = 1; i <= NC; i++) { const c = w.counties[i]; let n = 0; for (const g of c.pops) if (g.c === 'og_tiluani') n += g.n; if (n > 20 && LORE_OF.get(i) !== 'tiluan') src.push([i, n]); }
      for (const [ci] of src) { const c = w.counties[ci]; for (const g of c.pops) if (g.c === 'og_tiluani') { const mv = g.n * 0.5; g.n -= mv; addPop(w.counties[pick(land)], g.r, 'og_tiluani', mv * 0.6, g.f); } tidyPops(c); derive(c); }
      const piece = land.slice(0, Math.max(3, Math.ceil(land.length * 0.5)));
      for (const ci of piece) { const c = w.counties[ci]; tidyPops(c); derive(c); }
      seize(piece, ruler, {}); setLiege(ruler, null); refreshRealms();
      chron('world', `Ano ${w.year} AGT: expulsos pelos minotauros, os Wolfkin descem mais para sul e fixam-se onde nascerá o santuário de Tiluan.`, { c: [ruler.id], k: piece.slice(0, 6) }, 3);
    },
    goblin_mig() {
      w.flags.goblinMig = w.year;
      chron('world', `Ano ${w.year} AGT: com o domínio de Myndor desfeito, bandos de bugbears, goblins e hobgoblins saem dos túneis e das ruínas e começam a juntar-se no sudoeste dos Picos Cinzentos. Outros povos menores seguem-nos.`, { k: ASH_ZONE('korag').slice(0, 6) }, 3);
    },
    korag() {
      refreshRealms();
      const land = new Set(ASH_ZONE('korag'));
      const clans = [...w.realms.entries()].map(([id, r]) => [getC(id), r]).filter(([c, r]) => c && alive(c) && !c.liege && GOBLINOID.has(c.race) && r.counties.some(ci => land.has(ci)));
      if (!clans.length) return w.flags.korag ? null : EVENTS.koragOld();
      const again = !!w.flags.korag;
      clans.sort((a, b) => realmStrength(b[0].id) - realmStrength(a[0].id));
      const [lead, lr] = clans[0];
      const t = makeTitle('k_korag', 'k', 'Korag', [120, 90, 50], [...land], lead.id, 'clan');
      const cap = capitalCounty(lead); if (cap) t.cap = cap.k;
      w.flags.korag = w.year;
      const joined = [], refused = [];
      for (const [c] of clans.slice(1)) { if (chance(0.7)) { setLiege(c, lead.id); joined.push(c); } else refused.push(c); }
      chron('world', `Ano ${w.year} AGT: ${again ? 'Korag renasce' : 'fundação de Korag'} — ${fullName(lead)} une os clãs goblinoides do sudoeste dos Picos Cinzentos${joined.length ? (joined.length === 1 ? ` (${fullName(joined[0])}, outro chefe de clã, jura-lhe lealdade)` : ` (${joined.length} chefes de clã juram-lhe lealdade)`) : ''} e ergue um reino entre as ruínas de terras outrora de Myndor.`, { c: [lead.id].concat(joined.slice(0, 4).map(c => c.id)), t: [t.k] }, 3);
      for (const o of refused) {
        const war = declareWar(lead, o, 'dejure', (w.realms.get(o.id) || { counties: [] }).counties.filter(ci => land.has(ci)).slice(0, 4));
        if (war) { war.name = 'Guerra dos Clãs de Korag'; chron('war', `${fullName(o)} recusa ajoelhar-se: começa a Guerra dos Clãs de Korag.`, { c: [lead.id, o.id], w: [war.id] }, 2); }
      }
      const myn = holderTop('k_myndor'); if (myn) addRel(myn.id, lead.id, -50);
    },
    broken() { brokenKingdom(true); },
    koragOld() {
      const ash = regionSplit('og_region_ashen_peaks', () => true);
      if (!ash.length) return;
      const [cx, cy] = centroid(ash);
      refreshRealms();
      const mynHeld = ci => { const h = getC(w.realmOf[ci]); return h && h.race === 'dark_elf' ? 2 : w.counties[ci].holder ? 1 : 0; };
      const sw = ash.filter(ci => w.counties[ci].x < cx && w.counties[ci].y > cy).sort((a, b) => mynHeld(a) - mynHeld(b)).slice(0, 7);
      if (!sw.length) return;
      const chief = makeChar({ cul: 'og_korag', fai: 'og_artists_devotion', race: 'bugbear', fem: chance(0.3), born: now() - randInt(25, 45), dyn: newDynasty('og_korag'), tr: ['brave', 'wrathful', 'honest'] });
      const victims = new Set(sw.map(ci => w.realmOf[ci]).filter(Boolean));
      seize(sw, chief, {});
      for (const ci of sw) { const c = w.counties[ci]; addPop(c, 'bugbear', 'og_korag', capacity(c) * 0.35); addPop(c, 'goblin', 'og_korag', capacity(c) * 0.08); tidyPops(c); }
      const t = makeTitle('k_korag', 'k', 'Korag', [120, 90, 50], sw, chief.id, 'clan');
      for (const v of victims) addRel(v, chief.id, -50);
      chron('world', `Ano ${w.year} AGT: entre as ruínas de terras outrora de Myndor, clãs de bugbears unem-se e fundam Korag, no sudoeste dos Picos Cinzentos.`, { c: [chief.id], t: [t.k] }, 3);
    },
    lava() {
      refreshRealms();
      const fh = regionSplit('og_region_fhuartyr', () => true);
      const vol = T('c_fireseed') && T('c_fireseed').ci;
      const volC = vol ? w.counties[vol] : null;
      // the four powers around the volcano: Drogathar, Esperlanze, Hagelburg and the Nordhaven Alliance
      const POWERS = [['og_drogathari', 'Drogathar'], ['og_esperlanzi', 'Esperlanze'], ['og_hagelburger', 'Hagelburg'], ['og_fhuarven', 'Aliança de Nordhaven']];
      const pw = [];
      for (const [cul, nm] of POWERS) {
        let best = null, bn = 0;
        for (const [id, r] of w.realms) {
          const c = getC(id); if (!c || c.liege || c.cul !== cul) continue;
          const n = r.counties.filter(ci => fh.includes(ci)).length;
          if (n > bn) { bn = n; best = c; }
        }
        if (best) { best.fsName = nm; pw.push(best); }
      }
      if (pw.length < 2) { chron('world', `Ano ${w.year} AGT: o vulcão Fireseed incendeia as ambições de Fhuartyr, mas não há potências anãs para o disputar.`, {}, 2); return; }
      const holder = volC ? getC(w.realmOf[vol]) : null;
      const dist = c => { const cap = capitalCounty(c); return cap && volC ? Math.hypot(cap.x - volC.x, cap.y - volC.y) : 1e9; };
      let def = holder && pw.includes(holder) ? holder : pw.slice().sort((a, b) => dist(a) - dist(b))[0];
      const rivals = pw.filter(c => c !== def).sort((a, b) => realmStrength(b.id) - realmStrength(a.id));
      const att = rivals[0];
      const targets = [...new Set(volC && w.realmOf[vol] === def.id ? [vol].concat(borderOf(def, att).slice(0, 3)) : borderOf(def, att).slice(0, 4))];
      chron('world', `Ano ${w.year} AGT: começa a Guerra da Montanha de Lava. As potências anãs e fhuarvas de Fhuartyr — ${pw.map(c => realmName(c)).join(', ')} — lutam pelo controlo do vulcão Fireseed, do seu calor, metal e poder sagrado; clãs orcs aproveitam o caos para atacar.`, { c: pw.map(c => c.id), k: vol ? [vol] : [] }, 3);
      const war = canonWar(att, def, 'claim', targets, { name: 'Guerra da Montanha de Lava', minEnd: w.year + 5, forceEnd: w.year + 12 });
      if (war) {
        // the others take sides
        rivals.slice(1).forEach((c, k) => { if (k % 2 === 0) { if (!war.dAll.includes(c.id)) war.dAll.push(c.id); } else if (!war.aAll.includes(c.id)) war.aAll.push(c.id); });
      }
      // orc clans raid the dwarven lands while they fight
      const clans = [...w.realms.keys()].map(getC).filter(c => c && !c.liege && orcish(c.race) && w.realms.get(c.id).counties.some(ci => fh.includes(ci)));
      for (const o of clans.slice(0, 4)) { const tg = pw.find(p => [...w.realms.get(o.id).nbs.keys()].includes(p.id)); if (tg) addRel(o.id, tg.id, -30); }
      w.scheduled.push({ y: w.year + 13, type: 'fireseed', members: pw.map(c => c.id), cul: pw.map(c => c.cul) });
    },
    rendal() {
      refreshRealms();
      let r = largestOf((c, rr) => c.cul === 'og_rendalian' && rr.counties.some(ci => w.counties[ci].region === 'og_region_rheinnor'));
      if (!r) r = largestOf((c, rr) => c.race === 'human' && rr.counties.some(ci => w.counties[ci].region === 'og_region_rheinnor'));
      if (!r) {
        const land = regionSplit('og_region_rheinnor', c => c.cul === 'og_rendalian').slice(0, 8);
        if (!land.length) return;
        r = makeChar({ cul: 'og_rendalian', fai: w.counties[land[0]].fai, race: 'human', fem: false, born: now() - 35, dyn: newDynasty('og_rendalian'), tr: ['ambitious', 'diligent', 'arbitrary'] });
        seize(land, r, {});
      }
      refreshRealms();
      const t = makeTitle('e_rendal', 'e', 'Rendal', [150, 40, 40], w.realms.get(r.id).counties, r.id, 'imperial');
      t.created = w.year;
      r.bonusAggr = { y: w.year + 400, m: 1.7 };
      r.bonus = { y: w.year + 150, m: 1.25 };
      w.flags.rendal = r.id;
      chron('world', `Ano ${w.year} AGT: ${fullName(r)} proclama o Império de Rendal. Convencidos de que a ordem tem de ser imposta a um mundo partido, os seus exércitos lançam-se sobre Rheinnór${w.flags.morphicca ? ' e voltam-se contra Morphicca, o refúgio dos Morphiccanos que os seus antepassados perseguiram' : ' — e começam a caçar os Morphiccanos'}.`, { c: [r.id], t: ['e_rendal'] }, 3);

    },
    morphicca() {
      w.flags.morphicca = w.year;
      if (!MORPHICCA.length) return;
      const cap = w.counties[MORPHICCA[0]];
      const ruler = makeChar({ cul: 'og_morphiccan', fai: 'og_artists_devotion', race: 'morphiccan', fem: chance(0.5), born: now() - randInt(30, 55), dyn: newDynasty('og_morphiccan'), tr: ['patient', 'honest', 'paranoid'] });
      // the hidden Morphiccans of Rheinnór flock to the refuge
      let flock = 0;
      for (const ci of regionSplit('og_region_rheinnor', () => true)) { const c = w.counties[ci]; for (const g of c.pops) if (g.r === 'morphiccan') { flock += g.n * 0.7; g.n *= 0.3; } tidyPops(c); }
      seize(MORPHICCA, ruler, { people: { r: 'morphiccan', c: 'og_morphiccan', fill: 0.3 }, dev: 20, mod: 'Floresta viva' });
      for (const ci of MORPHICCA) addPop(w.counties[ci], 'morphiccan', 'og_morphiccan', flock / MORPHICCA.length);
      for (const ci of MORPHICCA) tidyPops(w.counties[ci]);
      const t = T('k_morphicca'); if (t) { setHolder('k_morphicca', ruler.id); t.gov = 'sanctuary'; for (const dk of t.kids) setHolder(dk, ruler.id); }
      w.scheduled.push({ y: w.year + 5, type: 'claims', list: MORPHICCA });
      chron('world', `Ano ${w.year} AGT: perseguidos pelos Rendalianos, os Morphiccanos fundam Morphicca na floresta indomada, em torno de Orinkeep, o refúgio sagrado erguido por São Orin — um santuário e uma declaração de sobrevivência. ${fullName(ruler)} reina sobre o novo reino.`, { c: [ruler.id], t: ['k_morphicca'], k: [cap.i] }, 3);
    },
    atlantean() {
      w.flags.atlantean = w.year;
      if (!ATLANTIS.length) return;
      for (const ci of ATLANTIS) w.counties[ci].hidden = false;
      refreshAdjacency();
      const cap = w.counties[ATLANTIS[0]];
      const ruler = makeChar({ cul: 'og_atlantean', fai: 'og_artists_devotion', race: 'atlantean', fem: chance(0.5), born: now() - randInt(30, 55), dyn: newDynasty('og_atlantean') });
      seize(ATLANTIS, ruler, { people: { r: 'atlantean', c: 'og_atlantean', fill: 0.6 }, dev: 30, mod: 'Abundância atlante' });
      const t = T('k_atlantis'); if (t) { setHolder('k_atlantis', ruler.id); t.gov = 'feudal'; for (const dk of t.kids) setHolder(dk, ruler.id); }
      ruler.gold += 300;
      w.scheduled.push({ y: w.year + 5, type: 'claims', list: ATLANTIS });
      chron('world', `Ano ${w.year} AGT: a Tempestade Atlante — as Ilhas Atlantes, submersas no seu mundo, emergem em parte nos mares do sudeste. ${styledName(ruler)} reina sobre o povo atlante, que terá de se adaptar à vida debaixo de água.`, { c: [ruler.id], t: ['k_atlantis'], k: [cap.i] }, 3);
    },
    under_sea() {
      refreshRealms();
      const atl = largestOf(c => c.race === 'atlantean') || holderTop('k_atlantis');
      if (!atl) { chron('world', `Ano ${w.year} AGT: a Guerra Debaixo do Mar não chega a eclodir — não resta nenhum reino atlante nesta história.`, {}, 2); return; }
      const sea = largestOf((c, r) => c !== atl && (prof(c.race).aquatic) && !c.liege);
      const def = sea || [...w.realms.get(atl.id).nbs.keys()].map(getC).filter(Boolean).sort((a, b) => realmStrength(b.id) - realmStrength(a.id))[0];
      if (!def) return;
      chron('world', `Ano ${w.year} AGT: começa a Guerra Debaixo do Mar, entre os Atlantes e ${realmName(def)}, povos ligados aos oceanos e às costas de Ogard.`, { c: [atl.id, def.id] }, 3);
      const dr = w.realms.get(def.id), ar = w.realms.get(atl.id);
      const dz = dr ? dr.counties.filter(ci => w.counties[ci].under) : [];
      const near = dz.filter(ci => w.counties[ci].nb.some(j => w.realmOf[j] === atl.id));
      const tg = (near.length ? near : dz).slice(0, 5);
      const war = canonWar(atl, def, 'historic', tg.length ? tg : borderOf(def, atl).slice(0, 5), { name: 'Guerra Debaixo do Mar', minEnd: w.year + 3 });
      if (war) war.naval = false;
    },
    bloody_clouds() {
      refreshRealms();
      const sky = holderTop('k_aetherea') || largestOf(c => c.race === 'wingedfolk');
      if (!sky) { chron('world', `Ano ${w.year} AGT: a Guerra das Nuvens Sangrentas não acontece — os povoados celestes já não existem nesta história.`, {}, 2); return; }
      const r = w.realms.get(sky.id);
      const def = r ? [...r.nbs.keys()].map(getC).filter(c => c && !c.liege).sort((a, b) => realmStrength(b.id) - realmStrength(a.id))[0] : null;
      if (!def) return;
      chron('world', `Ano ${w.year} AGT: começa a Guerra das Nuvens Sangrentas, que envolve os arquipélagos flutuantes e os povoados celestes (o adversário, ${realmName(def)}, foi escolhido pela simulação).`, { c: [sky.id, def.id] }, 3);
      canonWar(def, sky, 'historic', r.counties.slice(0, 4), { name: 'Guerra das Nuvens Sangrentas', minEnd: w.year + 3 });
    },
    golden() { greatPowersWar('Guerra Dourada'); },
    moon() { greatPowersWar('Guerra da Lua'); },
    renewal() {
      if (loreActive() && !w.flags.loreSettled) settleLore();          // the borders the Age of Renewal inherits
      for (const war of w.wars.slice()) endWar(war, 'white');
      chron('world', 'Ano 5000 AGT termina: fim da Age of Reckoning. Começa a Age of Renewal — séculos de paz relativa, reconstrução e desenvolvimento. A simulação termina aqui.', {}, 3);
    },
    great_war() {
      refreshRealms();
      let r = holderTop('e_rendal');
      if (!r || r.race !== 'human') {
        r = largestOf((c, rr) => c.race === 'human' && rr.counties.some(ci => w.counties[ci].region === 'og_region_rheinnor')) || largestOf(c => c.race === 'human');
        if (!r) return;
        makeTitle('e_rendal', 'e', 'Rendal', [150, 40, 40], w.realms.get(r.id).counties, r.id, 'imperial');
      }
      r.bonus = { y: 5316, m: 1.2 };
      const rr = w.realms.get(r.id);
      const coal = [...rr.nbs.keys()].map(getC).filter(c => c && !c.liege);
      const lead = coal.sort((a, b) => realmStrength(b.id) - realmStrength(a.id))[0];
      if (!lead) return;
      formPact('coalition', 'Aliança contra Rendal', coal.map(c => c.id), 5317, { target: r.id });
      chron('world', 'Ano 5304 AGT: as tensões contra o Império Humano de Rendal explodem em guerra aberta. Começa a Grande Guerra e a Age of Now: muitos povos, nações e velhos rivais unem-se contra Rendal.', { c: [r.id, lead.id] }, 3);
      const war = canonWar(lead, r, 'historic', borderOf(r, lead).slice(0, 8), { name: 'Grande Guerra', minEnd: 5316, forceEnd: 5316, forceResult: 'att', bonusA: 1.3 });
      if (war) for (const c of coal) if (c !== lead && !war.aAll.includes(c.id)) war.aAll.push(c.id);
      w.flags.rendalGW = r.id;
    },
    ogardya() {
      refreshRealms();
      for (const war of w.wars.slice()) if (war.name === 'Grande Guerra') endWar(war, 'att');
      refreshRealms();
      let r = holderTop('e_rendal');
      if (!r || !w.realms.has(r.id)) r = getC(w.flags.rendalGW);
      if (!r || !w.realms.has(r.id)) r = largestOf((c, rr) => rr.counties.some(ci => w.counties[ci].region === 'og_region_rheinnor'));
      if (!r || !w.realms.has(r.id)) { chron('world', 'Ano 5316 AGT: a Grande Guerra termina com a derrota de Rendal.', {}, 3); return; }
      const rc = w.realms.get(r.id).counties;
      const [cx, cy] = centroid(rc);
      const north = rc.filter(ci => w.counties[ci].y < cy).slice(0, Math.max(3, Math.floor(rc.length * 0.4)));
      const cap = w.counties[north[0] || rc[0]];
      const consul = makeChar({ cul: cap.cul, fai: cap.fai, race: pick(['human', 'high_elf', 'dwarf', 'centaur', 'minotaur', 'half_elf']), fem: chance(0.5), born: now() - 50, noDyn: false, dyn: newDynasty(cap.cul) });
      consul.cul = cap.cul;
      seize(north, consul, {});
      const t = makeTitle('k_ogardya', 'k', 'Ogardya', [210, 190, 120], north, consul.id, 'republic');
      t.fixedName = false;
      consul.termStart = w.year;
      r.exh = 0.8; r.infamy = 0;
      w.truces.set(truceKey(r, consul), w.year + 50);
      chron('world', `Ano 5316 AGT: Rendal é derrotado — enfraquecido e dividido, mas não destruído. A aliança vencedora funda Ogardya, uma nação governada por um Senado com representantes de cada raça, para que nenhum poder volte a dominar Ogard.`, { c: [r.id, consul.id], t: ['k_ogardya'] }, 3);
    },
    silmor() {
      refreshRealms();
      const sil = realmByCulture('og_silmoric') || largestOf(c => c.race === 'merfolk');
      let nac = realmByCulture('og_nacrean');
      if (!nac || nac === sil) {
        const land = (T('k_nacreia') ? T('k_nacreia').dj : []).filter(ci => !w.counties[ci].hidden).slice(0, 6);
        if (!land.length || !sil) return;
        nac = makeChar({ cul: 'og_nacrean', fai: w.counties[land[0]].fai, race: 'merfolk', fem: true, born: now() - 40, dyn: newDynasty('og_nacrean') });
        seize(land, nac, {});
      }
      if (!sil) return;
      {
        const nr = w.realms.get(nac.id);
        const seas = new Set();
        if (nr) for (const ci of nr.counties) for (const j of w.counties[ci].wnb.concat(w.counties[ci].under ? w.counties[ci].nb : [])) { const z = w.counties[j]; if (z.under && !z.hidden && w.realmOf[j] !== sil.id) seas.add(j); }
        if (seas.size) seize([...seas].slice(0, 8), nac, { people: { r: 'merfolk', c: 'og_nacrean', fill: 0.3 } });
      }
      if (!/Silmor/.test(realmName(sil))) makeTitle('e_silmor', 'e', 'Silmor', [40, 110, 160], w.realms.get(sil.id).counties, sil.id, 'imperial');
      chron('world', `Ano ${w.year} AGT: rebenta a guerra entre Silmor e o Reino de Nacreia, em Albrynmire.`, { c: [sil.id, nac.id] }, 3);
      canonWar(sil, nac, 'historic', borderOf(nac, sil).slice(0, 6), { name: 'Guerra de Silmor e Nacreia', bonusA: 1.4, minEnd: w.year + 2 });
    },
  };
  function greatPowersWar(name) {
    refreshRealms();
    const big = [...w.realms.values()].filter(r => !govOf(getC(r.top)).protected).sort((a, b) => b.counties.length - a.counties.length).slice(0, 8);
    let pair = null;
    for (const a of big) { for (const [b] of a.nbs) if (big.some(x => x.top === b)) { pair = [getC(a.top), getC(b)]; break; } if (pair) break; }
    if (!pair && big.length >= 2) pair = [getC(big[0].top), getC(big[1].top)];
    if (!pair) return;
    const [A, D] = realmStrength(pair[0].id) >= realmStrength(pair[1].id) ? pair : [pair[1], pair[0]];
    chron('world', `Ano ${w.year} AGT: começa a ${name}, entre ${realmName(A)} e ${realmName(D)} (o cânone não define os participantes; foram escolhidos pela simulação).`, { c: [A.id, D.id] }, 3);
    canonWar(A, D, 'historic', borderOf(D, A).slice(0, 6), { name, minEnd: w.year + 3 });
  }
  function yearEvents() {
    const y = w.year;
    for (const ev of w.scheduled.slice()) if (ev.y <= y) {
      w.scheduled = w.scheduled.filter(x => x !== ev);
      if (ev.type === 'claims') claimsAround(ev.list || [], 200);
      if (ev.type === 'larethil_fall') {
        refreshRealms();
        const lar = getC(w.flags.larethilKing);
        const myn = participant('k_myndor', 'og_myndorian');
        const lands = lar && w.realms.has(lar.id) ? w.realms.get(lar.id).counties.slice() : [];
        for (const war of w.wars.slice()) if (war.name === 'Queda de Larethil') endWar(war, 'att');
        refreshRealms();
        const rest = lar && w.realms.has(lar.id) ? w.realms.get(lar.id).counties.slice() : [];
        for (const ci of rest) { const c = w.counties[ci]; for (const g of c.pops) g.n *= 0.45; c.dev *= 0.5; tidyPops(c); if (myn && chance(0.5) && c.nb.some(j => w.realmOf[j] === myn.id)) setHolder(c.k, myn.id); else releaseCounty(ci); }
        if (lar && alive(lar)) die(lar, 'battle');
        if (T('k_larethil')) { setHolder('k_larethil', null); }
        const gri = participant('k_grianua', 'og_grianuan');
        if (gri && myn) addRel(gri.id, myn.id, -100);
        chron('world', `Ano 49 AGT: Larethil é destruída.${lands.length ? ' As suas terras ficam em ruínas ou nas mãos de Myndor.' : ''} O mundo élfico fica em choque — e Grianua, cuja rainha era parente da casa real de Larethil, jura retribuição.`, { c: [lar, myn, gri].filter(Boolean).map(x => x.id) }, 3);
      }
      if (ev.type === 'fireseed') {
        refreshRealms();
        // whoever now leads each of the four powers
        const mem = (ev.cul || []).map((cul, k) => {
          const old = getC(ev.members[k]);
          if (old && alive(old) && !old.liege && w.realms.has(old.id)) return old;
          let best = null, bn = 0;
          for (const [id, r] of w.realms) { const c = getC(id); if (c && !c.liege && c.cul === cul && r.counties.length > bn) { bn = r.counties.length; best = c; } }
          return best;
        }).filter(Boolean);
        for (const wr of w.wars.slice()) if (mem.some(m => m.id === wr.att) && mem.some(m => m.id === wr.def)) endWar(wr, 'white');
        const union = mem.length >= 2 ? formPact('league', 'União Fireseed', mem.map(c => c.id), null) : null;
        if (union) for (let i2 = 0; i2 < mem.length; i2++) for (let j2 = i2 + 1; j2 < mem.length; j2++) { addRel(mem[i2].id, mem[j2].id, 50); w.truces.set(truceKey(mem[i2], mem[j2]), w.year + 60); }
        // peace between many dwarven and fhuarven communities
        for (const [id] of w.realms) { const c = getC(id); if (c && !c.liege && (c.race === 'dwarf' || c.race === 'fhuarve')) for (const m of mem) if (m !== c) addRel(c.id, m.id, 20); }
        // the volcano stays in the lands of whoever holds it (Drogathar, in the lore): the union only manages access to it
        const vol = T('c_fireseed') && T('c_fireseed').ci;
        if (vol) w.counties[vol].mod = 'Vulcão Fireseed — o acesso é gerido pela União Fireseed';
        chron('world', `Ano ${w.year} AGT: termina a Guerra da Montanha de Lava. ${union ? `${mem.map(c => realmName(c)).join(', ')} formam a União Fireseed, que passa a gerir e proteger o vulcão Fireseed em conjunto — nenhuma potência o poderá dominar — e traz a paz entre muitas comunidades anãs e fhuarvas` : 'Sem vencedor claro, as comunidades anãs e fhuarvas acordam a União Fireseed'}. Fhuartyr, porém, continua por unificar.`, { c: mem.map(c => c.id), k: vol ? [vol] : [] }, 3);
      }
    }
    if (S.canonEvents) {
      elvenWarsPhase();
      for (const a of w.agenda.slice()) {
        if (a.done || a.y > y) continue;
        if (['elven_end', 'korag', 'goblin_mig', 'broken'].includes(a.key) && !w.flags.eclipse) { a.y = y + 10; w.agenda.sort((p, q) => p.y - q.y); continue; }   // only after the Eclipse
        if (a.key === 'korag' && !w.flags.goblinMig) { a.y = y + 10; w.agenda.sort((p, q) => p.y - q.y); continue; }
        if (a.key === 'broken' && w.flags.broken) { a.done = true; continue; }          // already founded under the pressure from the north
        if (a.key === 'eclipse' && y < (CANON_UNTIL.xyarrine || 0) + 5) { a.y = Math.ceil((CANON_UNTIL.xyarrine || 0) + 5 + R() * 120); w.agenda.sort((p, q) => p.y - q.y); continue; }   // not while Xyarrine reigns
        a.done = true;
        try { EVENTS[a.key] && EVENTS[a.key](); } catch (e) { chron('world', `(${a.name}: ${e.message})`, {}, 1); }
        if (['blood_rites', 'shadow_rites', 'eclipse', 'goblin_mig'].includes(a.key)) replanAfter(a.key);
      }
      ashenAfterEclipse();
      const myn = holderTop('k_myndor');
      if (myn && myn.race === 'dark_elf' && (w.flags.bloodRites || w.flags.shadowRites) && !w.flags.eclipse && chance(0.05)) forbiddenArts(myn);
    } else {
      for (const a of w.agenda) if (!a.done && a.y <= y && ['renewal'].includes(a.key)) { a.done = true; EVENTS[a.key](); }
    }
    if (S.plagues && chance(0.03)) plague();
  }
  function forbiddenArts(myn) {
    const vamp = w.flags.bloodRites && w.flags.shadowRites ? chance(0.5) : !!w.flags.bloodRites;
    const ch = makeChar({ cul: vamp ? 'og_bluttadyan' : 'og_umbral', fai: myn.fai, race: vamp ? 'vampire' : 'shadow_elf', fem: chance(0.5), born: now() - (vamp ? randInt(20, 40) : randInt(30, 60)) });
    if (vamp) ch.tr.push('vampiric');
    ch.court = myn.id; ch.bound = vamp ? 'blood' : 'shadow';
    // the rites are not only for a few lords: the servant peoples grow in the seats of the rites
    const seat = w.counties.find(c => c && c.k === (vamp ? 'c_umbrspire' : 'c_ulaedor'));
    if (seat && w.realmOf[seat.i] === myn.id) { addPop(seat, ch.race, ch.cul, vamp ? 15 + seat.pop * 0.002 : 40 + seat.pop * 0.01, myn.fai); tidyPops(seat); }
    chron('world', `Artes proibidas em Myndor: ${fullName(myn)} cria ${vamp ? 'um vampiro' : 'um elfo-sombra'}, ${ch.name}, para servir como arma.`, { c: [myn.id, ch.id] }, 1);
    (w.forbidden = w.forbidden || []).push(ch.id);
  }
  // the Blood Rites and the Shadow Rites: Myndor creates a lord and his thralls, and may give them a seat in the Ashen Peaks
  function myndorRite(vamp) {
    const myn = holderTop('k_myndor');
    if (!myn || myn.race !== 'dark_elf') { chron('world', `Ano ${w.year} AGT: os ${vamp ? 'Ritos de Sangue' : 'Ritos de Sombra'} não acontecem — Myndor já não é governado por elfos negros.`, {}, 2); return null; }
    const cul = vamp ? 'og_bluttadyan' : 'og_umbral', race = vamp ? 'vampire' : 'shadow_elf';
    w.flags[vamp ? 'bloodRites' : 'shadowRites'] = w.year;
    const lord = makeChar({ cul, fai: myn.fai, race, fem: chance(0.5), born: now() - randInt(120, 300), dyn: newDynasty(cul), tr: ['ambitious', 'vengeful'] });
    if (vamp) lord.tr.push('vampiric');
    lord.bound = vamp ? 'blood' : 'shadow'; lord.court = myn.id; lord.riteLord = vamp ? 'blood' : 'shadow';
    (w.forbidden = w.forbidden || []).push(lord.id);
    for (let i = 0; i < 3; i++) {
      const th = makeChar({ cul, fai: myn.fai, race, fem: chance(0.5), born: now() - randInt(40, 200) });
      if (vamp) th.tr.push('vampiric');
      th.bound = lord.bound; th.court = myn.id; w.forbidden.push(th.id);
    }
    refreshRealms();
    const seatK = vamp ? 'c_umbrspire' : 'c_ulaedor', duchyK = vamp ? 'd_umbrspire' : 'd_ulaedor';
    const seat = T(seatK) && T(seatK).ci ? w.counties[T(seatK).ci] : null;
    let granted = false;
    if (seat && w.realmOf[seat.i] === myn.id && chance(0.7)) {
      const old = getC(seat.holder);
      setHolder(seatK, lord.id);
      if (T(duchyK)) setHolder(duchyK, lord.id);
      setLiege(lord, myn.id); lord.court = null;
      if (old && old !== myn && !old.titles.some(k => T(k).ci)) for (const k of old.titles.slice()) setHolder(k, null);
      granted = true;
    }
    if (seat) { addPop(seat, race, cul, vamp ? 30 + seat.pop * 0.004 : 80 + seat.pop * 0.03, myn.fai); tidyPops(seat); }
    myn.dread = (myn.dread || 0) + (vamp ? 15 : 10);
    chron('world', `Ano ${w.year} AGT: ${vamp ? 'os Ritos de Sangue — com magia de sangue proibida, ' + fullName(myn) + ' cria os primeiros vampiros' : 'os Ritos de Sombra — com artes de sombra, ' + fullName(myn) + ' cria os primeiros elfos-sombra'}, ligados a Myndor por juramento. ${granted ? `${fullName(lord)} recebe ${T(duchyK) ? deN(T(duchyK).n) : seat.n} como assento, vassalo de Myndor.` : `${fullName(lord)} fica na corte de Myndor, sem terras.`}`, { c: [myn.id, lord.id], k: seat ? [seat.i] : [] }, 3);
    return lord;
  }
  function plague() {
    const seeds = []; for (let i = 1; i <= NC; i++) if (w.counties[i].pop > 0) seeds.push(i);
    const seed = pick(seeds);
    const hit = new Set([seed]); let frontier = [seed];
    const size = randInt(6, 40);
    while (hit.size < size && frontier.length) {
      const nf = [];
      for (const i of frontier) for (const j of w.counties[i].nb.concat(chance(0.3) ? w.counties[i].snb : [])) if (!hit.has(j) && chance(0.55)) { hit.add(j); nf.push(j); }
      frontier = nf;
    }
    const sev = 0.08 + R() * 0.22;
    for (const i of hit) { const c = w.counties[i]; for (const g of c.pops) g.n *= 1 - sev * (0.6 + R() * 0.6) * (ELVES.has(g.r) || g.r === 'treefolk' || g.r === 'dryad' ? 0.4 : 1); tidyPops(c); }
    for (const ch of w.landed || []) {
      const cap = capitalCounty(ch);
      if (cap && hit.has(cap.i) && chance(sev * 0.25 * (ELVES.has(ch.race) ? 0.3 : 1))) die(ch, 'plague');
    }
    const s = w.counties[seed];
    chron('plague', `Uma peste irrompe em ${s.n} e alastra a ${hit.size} territórios (${Math.round(sev * 100)}% de mortalidade).`, { k: [...hit].slice(0, 12) }, hit.size > 20 ? 2 : 1);
  }

  // a culture's faith follows its people: if most of them come to believe otherwise, the culture changes faith
  function yearVampires() {
    for (const [id, r] of w.realms) {
      const ch = getC(id); if (!ch || ch.race !== 'vampire') continue;
      for (const ci of r.counties) {
        const c = w.counties[ci]; if (!c.pop) continue;
        const v = c.pops.filter(g => g.r === 'vampire').reduce((a, g) => a + g.n, 0);
        if (v >= c.pop * 0.08) continue;                  // vampires need many more living than themselves
        const prey = c.pops.filter(g => g.r !== 'vampire' && !['giant', 'treefolk', 'dryad'].includes(g.r));
        for (const g of prey) { const mv = g.n * 0.0015; if (mv > 0.5) { g.n -= mv; addPop(c, 'vampire', 'og_bluttadyan', mv, cultureFaith('og_bluttadyan') || ch.fai); } }
        tidyPops(c);
      }
    }
  }
  function yearCultureFaith() {
    if (w.year % 10) return;
    const tot = {};
    for (let i = 1; i <= NC; i++) for (const g of w.counties[i].pops) { const t = (tot[g.c] = tot[g.c] || { n: 0, f: {} }); t.n += g.n; t.f[g.f] = (t.f[g.f] || 0) + g.n; }
    for (const cul in tot) {
      const cu = w.cultures[cul]; if (!cu) continue;
      const [bf, bn] = Object.entries(tot[cul].f).sort((a, b) => b[1] - a[1])[0];
      const pf = peopleFaith(cul);
      if (bf && bf !== cu.fai && bn > tot[cul].n * 0.6 && faithFits(bf, cul) && (!pf || bf === pf)) {
        const old = cu.fai; cu.fai = bf;
        if (tot[cul].n > 20000) chron('culture', `A cultura ${cu.name} abraça a fé ${w.faiths[bf] ? w.faiths[bf].name : bf}${old && w.faiths[old] ? ` (antes ${w.faiths[old].name})` : ''}.`, {}, 2);
      }
    }
  }

  // ------------------------------------------------------------ cultural divergence
  function yearDivergence() {
    if (!S.divergence || w.year % 25 !== 0 || loreActive()) return;   // the peoples of the Age of Now are already who they are
    refreshRealms();
    const groups = new Map();
    for (let i = 1; i <= NC; i++) {
      const c = w.counties[i]; if (c.hidden || c.wild || !c.realmKey) continue;
      if (w.year - c.realmSince < 300) continue;
      let g = groups.get(c.cul); if (!g) { g = new Map(); groups.set(c.cul, g); }
      let l = g.get(c.realmKey); if (!l) { l = []; g.set(c.realmKey, l); }
      l.push(i);
    }
    for (const [cul, g] of groups) {
      const base = w.cultures[cul]; if (!base) continue;
      if (base.lastSplit && w.year - base.lastSplit < 500) continue;
      let total = 0; for (let i = 1; i <= NC; i++) if (w.counties[i].cul === cul) total++;
      for (const [rk, list] of g) {
        if (list.length < 10 || list.length > total * 0.6) continue;
        if (!chance(0.15)) continue;
        const rt = T(rk); if (!rt) continue;
        const key = cul + '_' + rk.slice(2) + '_' + w.year;
        const col = base.color.map(v => clamp(Math.round(v + (R() - 0.5) * 90), 20, 235));
        w.cultures[key] = Object.assign(JSON.parse(JSON.stringify(base)), { name: `${deN(rt.n)} ${base.name}`, color: col, parent: cul, born: w.year });
        base.lastSplit = w.year; w.cultures[key].lastSplit = w.year;
        if (CULTURE_GOV[cul]) CULTURE_GOV[key] = CULTURE_GOV[cul];
        const inList = new Set(list);
        for (const i of list) { const c = w.counties[i]; for (const gr of c.pops) if (gr.c === cul) gr.c = key; tidyPops(c); }
        for (const ch of w.living) {
          if (ch.cul !== cul || !ch.titles.length) continue;
          const ck = ch.titles.find(k => T(k).ci);
          if (ck && inList.has(T(ck).ci)) ch.cul = key;
        }
        chron('culture', `Após séculos de separação, a cultura ${base.name} em ${deN(rt.n)} diverge e dá origem à cultura ${w.cultures[key].name} — partilhada por todos os povos que lá vivem.`, { t: [rk], k: list.slice(0, 8) }, 2);
        break;
      }
    }
  }

  // ------------------------------------------------------------ stats
  function snapshot() {
    refreshRealms();
    const top = [...w.realms.values()].filter(r => getC(r.top)).sort((a, b) => b.counties.length - a.counties.length);
    const byRace = {}; let pop = 0, owned = 0, visible = 0;
    for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (c.hidden) continue; visible++; if (c.holder) owned++; for (const g of c.pops) { byRace[g.r] = (byRace[g.r] || 0) + g.n; pop += g.n; } }
    w.stats.push({ y: w.year, realms: top.length, pop: Math.round(pop), wars: w.wars.length, living: w.living.length, owned: owned / Math.max(1, visible),
      top: top.slice(0, 6).map(r => [r.title, r.counties.length]), race: Object.fromEntries(Object.entries(byRace).map(([k, v]) => [k, Math.round(v)])) });
    if (w.stats.length > 4000) w.stats = w.stats.filter((_, i) => i % 2 === 0);
  }

  // ------------------------------------------------------------ main loop
  function tickMonth() {
    if (w.prof) { const t = Date.now(); monthWars(); w.prof.wars = (w.prof.wars || 0) + Date.now() - t; } else monthWars();
    w.month++;
    canonLivesTick();
    if (w.month >= MONTHS) {
      w.month = 0; w.year++;
      const P = w.prof;
      const ph = (n, f) => { if (!P) return f(); const t = Date.now(); f(); P[n] = (P[n] || 0) + Date.now() - t; };
      ph('demo', yearDemography);
      ph('marr', yearMarriages);
      ph('pop', yearPopulation);
      ph('econ', yearEconomy);
      ph('titles', yearTitles);
      ph('elect', yearElections);
      ph('settle', yearSettlement);
      ph('revolts', yearRevolts);
      ph('frag', yearFragmentation);
      ph('exclaves', yearExclaves);
      ph('diplo', yearDiplomacy);
      ph('warai', yearWarAI);
      ph('raids', yearRaids);
      ph('events', yearEvents);
      ph('div', yearDivergence);
      ph('cfaith', yearCultureFaith);
      ph('vamp', yearVampires);
      ph('nations', yearNations);
      ph('lore', yearLore);
      if (w.year % 5 === 0) ph('prune', prune);
      if (w.year % 5 === 0) snapshot();
    }
  }

  // ------------------------------------------------------------ start of the world
  for (const t of w.titles.values()) if (t.holder && !getC(t.holder).liege) t.gov = t.gov || null;
  const ASHEN = regionCounties.og_region_ashen_peaks || [];
  const DTEAR = T('k_dragons_tear') ? T('k_dragons_tear').dj.slice() : [];
  {
    refreshRealms();
    const riv = holderTop('k_myndor');
    if (riv) for (const ci of ASHEN) {
      const c = w.counties[ci]; if (c.hidden) continue;
      const h = getC(c.holder);
      if (!h) { setHolder(c.k, riv.id); continue; }
      const top = topLiege(h);
      if (top === riv) continue;
      if (top.titles.every(k => { const tt = T(k); return !tt.ci || ASHEN.includes(tt.ci); })) setLiege(top, riv.id);
      else setHolder(c.k, riv.id);
    }
    // Dragon's Tear: a sacred autonomous sanctuary of the Order of the Three Sisters, not a kingdom
    if (DTEAR.length) {
      const cap = w.counties[DTEAR[0]];
      const gm = makeLocalRuler(cap, { cul: 'og_tearfolk', race: 'human', femChance: 0.5, noDyn: true });
      gm.born = now() - randInt(45, 65); gm.life = drawLife('human', ageOf(gm)); gm.st[4] += 4;
      for (const ci of DTEAR) { const c = w.counties[ci]; const h = getC(c.holder); setHolder(c.k, gm.id); if (h && !h.titles.some(k => T(k).ci)) for (const k of h.titles.slice()) setHolder(k, null); }
      const t = T('k_dragons_tear'); setHolder('k_dragons_tear', gm.id); t.gov = 'theocracy'; t.rank = 'Santuário'; t.created = 0;
      for (const dk of t.kids) setHolder(dk, gm.id);
      setLiege(gm, null);
    }
    // Aetherea: the Wingedfolk cloud-cities, there since the dawn of the age; Fersturm stays unowned
    if (AETHEREA.length) {
      const ruler = makeChar({ cul: 'og_aetherean', fai: 'og_artists_devotion', race: 'wingedfolk', fem: chance(0.5), born: now() - randInt(30, 50), dyn: newDynasty('og_aetherean') });
      seize(AETHEREA, ruler, { people: { r: 'wingedfolk', c: 'og_aetherean', fill: 0.45 }, dev: 14, mod: 'Cidades nas nuvens' });
      const t = T('k_aetherea'); if (t) { setHolder('k_aetherea', ruler.id); t.gov = 'league'; t.created = 0; }
      setLiege(ruler, null);
    }
  }
  dissolveHumanRealms();
  refreshRealms();
  for (const [id] of w.realms) {
    const ch = getC(id); const p = primaryTitle(ch);
    if (!p || p.gov === 'theocracy') continue;
    p.gov = TRIBAL_START.has(ch.cul) || orgOf(ch.race) < 2 ? (prof(ch.race).nomadic ? 'nomadic' : 'tribal') : PRESTATE.has(ch.cul) ? 'feudal' : defaultGov(ch.cul);
    if (p.gov === 'imperial' && (w.realms.get(id) || { counties: [] }).counties.length < 25) p.gov = 'feudal';
    if (GOV[p.gov].maxTier < TIER[p.t] && p.gov !== 'tribal') p.gov = 'feudal';
  }
  breakOrkish(true);                                   // the Orkish Territory: clans, not a nation
  // harsh frontier lands far from any seat of power start without a lord
  refreshRealms();
  for (const [id, r] of w.realms) {
    if (r.counties.length < 2) continue;
    const capC = capitalCounty(getC(id));
    for (const ci of r.counties) {
      const c = w.counties[ci];
      if (capC && ci === capC.i) continue;
      if (ASHEN.includes(ci) || DTEAR.includes(ci) || c.sky) continue;
      const harsh = ['mountains', 'desert', 'desert_mountains', 'taiga', 'jungle', 'wetlands', 'drylands'].includes(c.terr);
      const far = capC ? Math.hypot(c.x - capC.x, c.y - capC.y) > 70 : true;
      if (harsh && far && chance(0.5)) releaseCounty(ci);
    }
  }
  for (const ch of w.living) if (ch.titles.length && !ch.titles.some(k => T(k).ci)) for (const k of ch.titles.slice()) setHolder(k, null);
  absorbEnclaves();
  for (let i = 1; i <= NC; i++) { const c = w.counties[i]; if (!c.holder && !c.hidden && !c.wild) { for (const g of c.pops) g.n *= 0.5; tidyPops(c); } }
  refreshRealms();
  for (let i = 1; i <= NC; i++) {
    const z = w.counties[i]; if (!z.under || z.hidden || !z.seaS) continue;   // the first underwater settlements: south and south-east of Albrynmire
    let best = null, bw = 0;
    for (const j of z.nb) {
      const o = w.counties[j]; if (o.under || !o.pop) continue;
      const aq = o.pops.filter(g => prof(g.r).aquatic);
      const n = aq.reduce((a, g) => a + g.n, 0);
      if (n < o.pop * 0.15) continue;
      for (const g of aq) addPop(z, g.r, g.c, z.capBase * 0.35 * (g.n / o.pop), g.f);
      if (n > bw) { bw = n; best = o; }
    }
    tidyPops(z); derive(z);
    if (best && best.holder) {
      const top = getC(w.realmOf[best.i]);
      if (top && prof(top.race).aquatic) { setHolder(z.k, best.holder); z.realmSince = w.year; }
    }
  }
  w.agenda = buildAgenda();
  initCanonLives();
  chron('world', `Início da simulação: ${dateStr()} — ${ageName()}. A Grande Tempestade acabou: os humanos, recém-chegados da Terra, vivem em comunidades dispersas; muitas terras não têm dono.`, {}, 3);
  // Pact of the Elven Summits (mod v0.9.6): the elven realms, except Myndor, swear not to fight each other for 60 years;
  // Larethil, Thessaryn, Selandor, Talvenn and Scathur stand together; Grianua and Korallea keep only the peace
  {
    refreshRealms();
    const elves = [...w.realms.keys()].map(getC).filter(c => c && !c.liege && ELVES.has(c.race) && c.race !== 'dark_elf' && c.race !== 'shadow_elf' && !c.titles.includes('k_myndor'));
    if (elves.length >= 2) formPact('nap', 'Pacto das Cimeiras Élficas', elves.map(c => c.id), 61);
    const core = ['k_larethil', 'k_thessaryn', 'k_selandor', 'k_talvenn', 'k_scathur'].map(k => holderTop(k)).filter(Boolean);
    if (core.length >= 2) { formPact('alliance', 'Liga das Cimeiras', core.map(c => c.id), null); for (const a of core) for (const b of core) if (a !== b) addRel(a.id, b.id, 30); }
  }
  // standing leagues at the dawn of the age
  yearDiplomacy();
  if (w.year >= 11 && S.canonEvents) {
    for (const a of w.agenda) if (a.y <= w.year && a.y !== 11) a.done = true;
    const ew = w.agenda.find(a => a.key === 'elven_wars'); if (ew) { ew.done = true; EVENTS.elven_wars(); }
  }
  refreshRealms();
  snapshot();

  // ------------------------------------------------------------ public API
  const api = {
    w, S, demo, PROF, GOV, RACE_PROFILE,
    step(n) { for (let i = 0; i < n; i++) { if (ended()) break; tickMonth(); } },
    ended, END_YEAR,
    refresh: refreshRealms,
    helpers: { now, ageOf, alive, getC, T, topLiege, primaryTitle, tierOf, fullName, styledName, realmName, rulerTitle, dateStr,
      shortDate, ageName, ageYear, deN, fmtAge, causePT, realmStrength, opinion, heirsOf, successionLaw, originRace, isAdult, vassalsOf, allies,
      govKey, govOf, relation, honor, patience, pactsOf, habitat, capacity, realmRaceShare, titleName, titleRank, cultureFaith, accepts, orgOf, subRealmSize: ch => (w.sub && w.sub.get(ch.id)) || 0 },
    consts: { MONTH_NAMES, DOZEN, TIER, TIER_PT, RULER_PT, STATS, STAT_PT, TRAIT_PT, TERRAIN_PT, CB_PT, ELVES, HUMANLIKE, GOV, CULTURE_GOV, RACE_ORG },
    serialize() {
      return JSON.stringify({
        v: 4, S, rng: rng.s, year: w.year, month: w.month, nextId: w.nextId, warSeq: w.warSeq, pactSeq: w.pactSeq, flags: w.flags,
        chars: [...w.chars.values()],
        dynTitles: w.dynTitles.map(k => { const t = T(k); return { k, t: t.t, n: t.n, c: t.c, dj: t.dj, cap: t.cap, fixedName: t.fixedName }; }),
        titles: [...w.titles.values()].map(t => [t.k, t.holder, t.created, t.gov, t.alias || null, t.rank || null]),
        counties: w.counties.slice(1).map(c => [c.pops.map(g => [g.r, g.c, Math.round(g.n), g.f]), c.fai, +c.dev.toFixed(2), c.wild ? 1 : 0, c.hidden || 0, c.occ, c.realmSince, c.realmKey, c.mod || null]),
        dyns: [...w.dyns.values()], cultures: w.cultures, wars: w.wars, chron: w.chron, pacts: w.pacts, rel: [...w.rel], agenda: w.agenda,
        claims: [...w.claims].map(([d, m]) => [d, [...m]]), truces: [...w.truces], stats: w.stats, scheduled: w.scheduled, forbidden: w.forbidden || [], canon: w.canon || {}, canonIdx: w.canonIdx || 0, canonLater: w.canonLater || [], lore: w.lore || null,
      });
    },
    load(json) {
      const s = typeof json === 'string' ? JSON.parse(json) : json;
      if (s.v !== 4) throw new Error('Este ficheiro é de uma versão anterior do simulador e não é compatível.');
      if (!s.counties || s.counties.length !== NC) throw new Error('Este ficheiro foi guardado com outro mapa (outra versão dos dados do simulador) e não é compatível.');
      Object.assign(S, s.S); Object.assign(demo, s.S.raceDemo || {});
      rng.s = s.rng; w.year = s.year; w.month = s.month; w.nextId = s.nextId; w.warSeq = s.warSeq; w.pactSeq = s.pactSeq; w.flags = s.flags || {};
      w.chars = new Map(s.chars.map(c => [c.id, Object.assign(c, { life: c.life == null ? -1 : c.life })]));
      for (const d of s.dynTitles || []) if (!T(d.k)) { w.titles.set(d.k, { k: d.k, t: d.t, n: d.n, p: null, c: d.c, cap: d.cap, holder: null, dj: d.dj, kids: [], created: null, gov: null, dyn: true, fixedName: d.fixedName }); w.dynTitles.push(d.k); }
      for (const [k, h, cr, gov, alias, rank] of s.titles) { const t = T(k); if (t) { t.holder = h; t.created = cr; t.gov = gov || null; t.alias = alias || null; t.rank = rank || null; } }
      s.counties.forEach((a, i) => { const c = w.counties[i + 1]; c.pops = a[0].map(([r, cu, n, f]) => ({ r, c: cu, n, f })); c.fai = a[1]; c.dev = a[2]; c.wild = !!a[3]; c.hidden = a[4] || false; c.occ = a[5] || 0; c.realmSince = a[6]; c.realmKey = a[7]; c.mod = a[8]; c.holder = T(c.k).holder; derive(c); });
      refreshAdjacency();
      w.dyns = new Map(s.dyns.map(d => [d.id, d]));
      w.cultures = s.cultures; w.wars = s.wars; w.chron = s.chron; w.stats = s.stats; w.scheduled = s.scheduled || [];
      w.pacts = s.pacts || []; w.rel = new Map(s.rel || []); w.agenda = s.agenda || []; w.forbidden = s.forbidden || []; w.canon = s.canon || {}; w.canonIdx = s.canonIdx != null ? s.canonIdx : CANON_LIVES.length; w.canonLater = s.canonLater || [];   // saves from before the canonical lives skip them
      w.lore = s.lore || null;
      if (w.lore && w.lore.of) for (const id in w.lore.of) if (LORE_DEF[w.lore.of[id]]) loreStyle(w.lore.of[id]);
      w.claims = new Map(s.claims.map(([d, m]) => [d, new Map(m)])); w.truces = new Map(s.truces);
      w.living = [...w.chars.values()].filter(c => c.dead == null && !c.gone);
      w.dirty = true; refreshRealms();
      if (w.lore && loreActive()) { loreTint(); w.dirty = true; refreshRealms(); }
    },
  };
  return api;
}

const OgardEngine = { END_YEAR, create, defaultRaceDemo, raceProfile, RACE_PROFILE, GOV, CULTURE_GOV, MONTH_NAMES, DOZEN };
if (typeof module !== 'undefined' && module.exports) module.exports = OgardEngine;
else root.OgardEngine = OgardEngine;
})(typeof window !== 'undefined' ? window : globalThis);
