export const termLibrary = [
  { id: 'T_trans', label: '½ m v²', description: 'Translational kinetic energy' },
  { id: 'T_rot', label: '½ I ω²', description: 'Rotational kinetic energy' },
  { id: 'V_gravity', label: 'm g Δy', description: 'Gravitational potential' },
  { id: 'W_nonconservative', label: 'Σ W_nc', description: 'Non-conservative work' },
  { id: 'W_motor', label: 'W_motor', description: 'Motor input work' },
  { id: 'zero', label: '0', description: 'Term equals zero' },
];

export const scenarios = [
  {
    id: 'rolling-drum',
    title: 'Rolling Drum on Incline',
    description:
      'A 40 kg drum of 0.4 m radius starts from rest and rolls without slipping down a 10° slope for 6 m.',
    diagramHint: 'Show drum on incline with weight, normal, and friction.',
    givens: [
      { label: 'Mass', value: '40 kg' },
      { label: 'Radius', value: '0.4 m' },
      { label: 'Inertia', value: 'I = 0.5 m r²' },
      { label: 'Initial speed', value: '0 m/s' },
    ],
    target: 'final translational speed',
    datumNote: 'Datum at position 2 (bottom of ramp), so V₂ = 0 there and T₁ = 0 at release.',
    availableTerms: ['T_trans', 'T_rot', 'V_gravity', 'W_nonconservative'],
    requiredTerms: ['T_trans', 'T_rot', 'V_gravity'],
    qualitativeCheck:
      'Without the rotational term, the drum would accelerate too quickly compared to reality.',
    calcParams: {
      mass: 40,
      radius: 0.4,
      distance: 6,
      inclineDeg: 10,
      inertiaCoeff: 0.5, // I = k m r^2
    },
  },
  {
    id: 'swinging-door',
    title: 'Door Hit by Impulse',
    description:
      'A 25 kg door, width 0.9 m, is struck by a 5 N·s impulse at its edge, hinge is frictionless.',
    diagramHint: 'Door top view with hinge at left, impulse arrow at right edge.',
    givens: [
      { label: 'Mass', value: '25 kg' },
      { label: 'Width', value: '0.9 m' },
      { label: 'Impulse', value: '5 N·s' },
      { label: 'Initial ω', value: '0 rad/s' },
    ],
    target: 'angular speed after impact',
    datumNote: 'Hinge height is reference; gravitational potential stays constant.',
    availableTerms: ['T_rot', 'W_nonconservative'],
    requiredTerms: ['T_rot', 'W_nonconservative'],
    qualitativeCheck:
      'This door pivots, so all kinetic energy is rotational. Only the impulse work feeds it.',
    calcParams: {
      mass: 25,
      width: 0.9,
      impulse: 5,
    },
  },
];
