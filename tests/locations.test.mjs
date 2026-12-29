import test from 'node:test';
import assert from 'node:assert/strict';
import { STATES, STATE_LABELS, TOWNS_BY_STATE, availableStates, availableTowns, matchPlace, projectPlaces, stateForTown, townSuggestions } from '../public/js/model.js';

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

test('Nama tempat only offers distinct saved areas for the selected state', () => {
  const places = [
    { state: 'Johor', area: '  Permas Jaya ' },
    { state: 'Johor', area: 'permas jaya' },
    { state: ' JOHOR ', area: 'Muar' },
    { state: 'Selangor', area: 'Klang' },
    { state: 'Terengganu', area: '  ' }, { state: 'Terengganu' },
    { state: '', area: 'Unassigned town' }
  ];
  assert.deepEqual(availableTowns(places), ['Klang', 'Muar', 'Permas Jaya', 'Unassigned town']);
  assert.deepEqual(availableTowns(places, { state: 'Johor' }), ['Muar', 'Permas Jaya']);
  assert.deepEqual(availableTowns(places, { state: 'Selangor' }), ['Klang']);
  assert.deepEqual(availableTowns(places, { state: 'Terengganu' }), []);
  assert.deepEqual(availableTowns([]), []);
  assert.ok(townSuggestions('Johor', places).includes('Kluang'));
  assert.ok(!availableTowns(places, { state: 'Johor' }).includes('Kluang'));
});

test('town choices stay scoped to the current list without hiding alternatives during search', () => {
  const places = [
    { state: 'Johor', area: 'Ayer Hitam', favourite: true },
    { state: 'Kedah', area: 'Ayer Hitam', collection: 'North' },
    { state: 'Johor', area: 'Kulai', collection: 'South' },
    { state: 'Johor', area: 'Segamat', deleted_at: '2026-11-07', favourite: true }
  ];
  const filters = { state: 'Johor', area: 'Ayer Hitam', query: 'ayer', status: 'planned' };
  assert.deepEqual(availableTowns(places, filters), ['Ayer Hitam', 'Kulai']);
  assert.deepEqual(availableTowns(places, { ...filters, view: 'favourites' }), ['Ayer Hitam']);
  assert.deepEqual(availableTowns(places, { ...filters, collection: 'South' }), ['Kulai']);
  assert.deepEqual(availableTowns(places, { ...filters, collection: 'North' }), []);
  assert.deepEqual(availableTowns(places, { ...filters, view: 'trash' }), ['Segamat']);
  assert.deepEqual(availableTowns(places, { view: 'trash', state: 'Kedah' }), []);
  assert.deepEqual(availableTowns(places), ['Ayer Hitam', 'Kulai']);
  for (const area of availableTowns(places, filters)) {
    assert.ok(places.some(place => matchPlace(place, { state: 'Johor', area })));
  }
});

test('offline additions, edits and removal of the last place update saved towns', () => {
  const places = [{ id: 'a', state: 'Selangor', area: 'Klang', media: [] }];
  const jobs = [];
  const towns = state => availableTowns(projectPlaces(places, jobs), { state });
  jobs.push({ order: 1, kind: 'create', placeId: 'b', data: { state: 'Selangor', area: 'Kajang' } });
  assert.deepEqual(towns('Selangor'), ['Kajang', 'Klang']);
  jobs.push({ order: 2, kind: 'patch', placeId: 'b', data: { state: 'Johor', area: 'Muar' } });
  assert.deepEqual(towns('Selangor'), ['Klang']);
  assert.deepEqual(towns('Johor'), ['Muar']);
  jobs.push({ order: 3, kind: 'trash', placeId: 'a', createdAt: '2026-11-07' });
  assert.deepEqual(towns('Selangor'), []);
  jobs.push({ order: 4, kind: 'restore', placeId: 'a' });
  assert.deepEqual(towns('Selangor'), ['Klang']);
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
