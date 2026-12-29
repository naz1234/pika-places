import test from 'node:test';
import assert from 'node:assert/strict';
import { STATES, STATE_LABELS, TOWNS_BY_STATE, availableStates, matchPlace, projectPlaces, stateForTown, townSuggestions } from '../public/js/model.js';

test('browse states are unique, ordered and restricted to places in the current list', () => {
  const places = [
    { state: 'Kuala Lumpur', favourite: true, collection: 'Weekend' },
    { state: 'Selangor', collection: 'Weekend' },
    { state: 'Penang', favourite: true },
    { state: '  SELANGOR  ' },
    { state: 'Johor', favourite: true, collection: 'Weekend', deleted_at: '2026-11-07' },
    { state: '' }, { state: '   ' }, {}
  ];
  assert.deepEqual(availableStates(places), ['Penang', 'Selangor', 'Kuala Lumpur']);
  assert.deepEqual(availableStates(places, { view: 'favourites' }), ['Penang', 'Kuala Lumpur']);
  assert.deepEqual(availableStates(places, { collection: 'Weekend' }), ['Selangor', 'Kuala Lumpur']);
  assert.deepEqual(availableStates(places, { view: 'trash' }), ['Johor']);
  assert.deepEqual(availableStates(places, { collection: 'Empty' }), []);
  assert.deepEqual(availableStates([]), []);
  assert.ok(matchPlace({ state: '' }, { state: '' }));
});

test('a selected state, area, search or visit filter does not hide alternative saved states', () => {
  const places = [{ state: 'Johor', area: 'Kluang', status: 'visited' }, { state: 'Kedah', area: 'Kulim' }];
  const filters = { state: 'Johor', area: 'Kluang', query: 'kluang', status: 'visited' };
  assert.deepEqual(availableStates(places, filters), ['Johor', 'Kedah']);
  assert.deepEqual(places.filter(place => matchPlace(place, filters)), [places[0]]);
});

test('offline additions, edits, trash and restore update the list of available states', () => {
  const places = [{ id: 'a', state: 'Perak', media: [] }];
  const jobs = [];
  const states = () => availableStates(projectPlaces(places, jobs));
  jobs.push({ order: 1, kind: 'create', placeId: 'b', data: { state: 'Sabah' } });
  assert.deepEqual(states(), ['Perak', 'Sabah']);
  jobs.push({ order: 2, kind: 'patch', placeId: 'a', data: { state: 'Sabah' } });
  assert.deepEqual(states(), ['Sabah']);
  jobs.push({ order: 3, kind: 'trash', placeId: 'b', createdAt: '2026-11-07' });
  assert.deepEqual(states(), ['Sabah']);
  jobs.push({ order: 4, kind: 'trash', placeId: 'a', createdAt: '2026-11-07' });
  assert.deepEqual(states(), []);
  jobs.push({ order: 5, kind: 'restore', placeId: 'b' });
  assert.deepEqual(states(), ['Sabah']);
});

test('all 13 Malaysian states and 3 federal territories have town and district options', () => {
  const examples = {
    Johor: 'Kluang', Kedah: 'Alor Setar', Kelantan: 'Kuala Krai', Melaka: 'Jasin',
    'Negeri Sembilan': 'Bahau', Pahang: 'Kuala Lipis', Penang: 'George Town', Perak: 'Ipoh',
    Perlis: 'Kangar', Sabah: 'Kalabakan', Sarawak: 'Bukit Mabong', Selangor: 'Kajang',
    Terengganu: 'Kuala Nerus', 'Kuala Lumpur': 'Kuala Lumpur', Labuan: 'Labuan', Putrajaya: 'Putrajaya'
  };
  assert.equal(STATES.length,16);
  assert.deepEqual(new Set(STATES),new Set(Object.keys(examples)));
  assert.deepEqual(new Set(Object.keys(TOWNS_BY_STATE)),new Set(STATES));
  for (const [state, example] of Object.entries(examples)) {
    const towns = townSuggestions(state);
    assert.ok(towns.includes(example),`${example} must be available under ${state}`);
    assert.equal(towns.length,new Set(towns.map(town => town.trim().toLowerCase())).size);
    assert.ok(towns.every(town => town === town.trim() && town.length <= 80));
  }
  assert.equal(STATE_LABELS.Penang,'Pulau Pinang');
  assert.equal(STATE_LABELS['Kuala Lumpur'],'W.P. Kuala Lumpur');
});

test('state and nama tempat combine without confusing towns that share a name', () => {
  const johor = {state:'Johor',area:'  Ayer Hitam  ',status:'want',category:'Food'};
  const kedah = {...johor,state:'Kedah',area:'Ayer Hitam'};
  assert.ok(matchPlace(johor,{state:'Johor',area:'ayer hitam',status:'want'}));
  assert.ok(!matchPlace(kedah,{state:'Johor',area:'Ayer Hitam'}));
  assert.ok(!matchPlace(johor,{state:'Johor',area:'Kluang'}));
  assert.ok(!matchPlace(johor,{state:'Johor',area:'Ayer Hitam',status:'visited'}));
  assert.ok(!matchPlace({state:'Perlis',area:'Kangar'},{area:'Perlis'}));
  assert.ok(matchPlace(kedah,{area:'Ayer Hitam'}));
  assert.ok(matchPlace({...johor,favourite:true},{view:'favourites',state:'Johor',area:'Ayer Hitam'}));
  assert.ok(matchPlace({...johor,deleted_at:'2026-01-01'},{view:'trash',state:'Johor',area:'Ayer Hitam'}));
});

test('custom areas stay available under their own state and ambiguous towns do not infer a state', () => {
  const places = [{state:'Johor',area:'  Permas Jaya  '},{state:'Johor',area:'permas jaya'}];
  assert.equal(townSuggestions('Johor',places).filter(town => town.toLowerCase() === 'permas jaya').length,1);
  assert.ok(!townSuggestions('Melaka',places).includes('Permas Jaya'));
  assert.equal(stateForTown('Kluang'),'Johor');
  assert.equal(stateForTown('Ayer Hitam'),'');
  assert.equal(stateForTown('Kepala Batas'),'');
  assert.equal(stateForTown('Permas Jaya',places),'Johor');
});
