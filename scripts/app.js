import { scenarios, termLibrary } from './scenarios.js';

const scenarioTitle = document.getElementById('scenario-title');
const scenarioDetails = document.querySelector('.scenario-description');
const scenarioGivens = document.getElementById('scenario-givens');
const scenarioTarget = document.getElementById('scenario-target');
const scenarioDatum = document.getElementById('scenario-datum');
const termPool = document.getElementById('term-pool');
const simulationCanvas = document.getElementById('simulation-canvas');
const simulationCaption = document.getElementById('simulation-caption');
const energyCanvas = document.getElementById('energy-canvas');
const energyCtx = energyCanvas ? energyCanvas.getContext('2d') : null;
const simCtx = simulationCanvas ? simulationCanvas.getContext('2d') : null;
const feedbackMessage = document.getElementById('feedback-message');
const resultReadout = document.getElementById('result-readout');
const cycleScenarioBtn = document.getElementById('cycle-scenario');
const dropZones = Array.from(document.querySelectorAll('.drop-zone'));
const checkEquationBtn = document.getElementById('check-equation');
const simulateBtn = document.getElementById('simulate-motion');
const scoreValue = document.getElementById('score-value');
const streakValue = document.getElementById('streak-value');

const G = 9.81;

let activeScenarioIndex = 0;
let draggedTerm = null;
let equationReady = false;
let score = 0;
let rotationStreak = 0;
let attemptsForScenario = 0;
let animationHandle = null;
let energyHistory = [];
let energyTotal = 0;

function getTermMeta(termId) {
  return termLibrary.find((term) => term.id === termId);
}

function clearDropZones() {
  dropZones.forEach((zone) => {
    setZonePlaceholder(zone);
    zone.classList.remove('filled', 'zeroed');
    zone.dataset.terms = JSON.stringify([]);
    zone.dataset.zero = 'false';
  });
}

function setZonePlaceholder(zone) {
  zone.innerHTML = '<span class="zone-placeholder">Drop term</span>';
}

function createChip(label) {
  const chip = document.createElement('span');
  chip.className = 'term-chip';
  chip.textContent = label;
  return chip;
}

function getZoneTerms(zone) {
  try {
    const raw = zone.dataset.terms;
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (error) {
    return [];
  }
}

function addTermToZone(zone, termId) {
  if (isZoneZeroed(zone)) {
    feedbackMessage.textContent = 'Double-click to clear the zero term before adding others.';
    return;
  }
  if (termId === 'zero') {
    zone.dataset.zero = 'true';
    zone.dataset.terms = JSON.stringify(['zero']);
    zone.classList.remove('filled');
    zone.classList.add('zeroed');
    zone.innerHTML = '';
    zone.appendChild(createChip('0'));
    feedbackMessage.textContent = `Marked ${zone.parentElement.dataset.slot} as zero.`;
    return;
  }
  const terms = getZoneTerms(zone);
  if (terms.includes(termId)) {
    feedbackMessage.textContent = 'Term already placed in this slot.';
    return;
  }

  const meta = getTermMeta(termId);
  if (!meta) return;

  if (!terms.length) {
    zone.innerHTML = '';
  }

  const chip = createChip(meta.label);
  zone.appendChild(chip);

  const updatedTerms = [...terms, termId];
  zone.dataset.terms = JSON.stringify(updatedTerms);
  zone.classList.add('filled');
  feedbackMessage.textContent = `Placed ${meta.label} into ${zone.parentElement.dataset.slot}.`;
}

function resetZone(zone) {
  setZonePlaceholder(zone);
  zone.dataset.terms = JSON.stringify([]);
  zone.dataset.zero = 'false';
  zone.classList.remove('filled', 'zeroed');
}

function isZoneZeroed(zone) {
  return zone.dataset.zero === 'true';
}

function createTermCard(meta) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'term-card';
  card.draggable = true;
  card.dataset.termId = meta.id;
  card.innerHTML = `<strong>${meta.label}</strong><small>${meta.description}</small>`;
  card.addEventListener('dragstart', (event) => {
    draggedTerm = meta.id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', meta.id);
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => {
    draggedTerm = null;
    card.classList.remove('dragging');
  });
  return card;
}

function renderTermPool(termIds) {
  termPool.innerHTML = '';
  const uniqueIds = Array.from(new Set(termIds));

  uniqueIds.forEach((termId) => {
    const meta = getTermMeta(termId);
    if (!meta) return;
    termPool.appendChild(createTermCard(meta));
  });

  const zeroMeta = getTermMeta('zero');
  if (zeroMeta) {
    termPool.appendChild(createTermCard(zeroMeta));
  }

  if (!termPool.children.length) {
    termPool.textContent = 'No terms available for this scenario yet.';
  }
}

function supportsEnergyGraph(scenario) {
  return scenario?.id === 'rolling-drum';
}

function resetEnergyGraph(scenario) {
  energyHistory = [];
  energyTotal = 0;
  drawEnergyGraph(scenario);
}

function renderScenario(index) {
  const scenario = scenarios[index];
  if (!scenario) {
    feedbackMessage.textContent = 'No scenarios defined yet. Add one to begin!';
    return;
  }

  scenarioTitle.textContent = `Scenario: ${scenario.title}`;
  scenarioDetails.textContent = scenario.description;
  scenarioGivens.innerHTML = '';
  scenario.givens.forEach((item) => {
    const li = document.createElement('li');
    li.textContent = `${item.label}: ${item.value}`;
    scenarioGivens.appendChild(li);
  });
  scenarioTarget.textContent = scenario.target;
  scenarioDatum.textContent = scenario.datumNote || 'Not specified yet.';
  renderTermPool(scenario.availableTerms);
  clearDropZones();
  attemptsForScenario = 0;
  equationReady = false;
  simulateBtn.disabled = true;
  resultReadout.textContent =
    'Solver placeholder – enter numbers after verifying your equation.';
  feedbackMessage.textContent =
    'Drag the appropriate energy/work terms into the equation slots to start.';
  cancelSimulationAnimation();
  const previewLabel = scenario.diagramHint
    ? `${scenario.diagramHint} – static preview`
    : 'Static preview';
  simulationCaption.textContent = previewLabel;
  drawScenarioScene(scenario, 0);
  resetEnergyGraph(scenario);
}

function setupDragAndDrop() {
  dropZones.forEach((zone) => {
    zone.addEventListener('dragover', (event) => {
      if (!draggedTerm) return;
      event.preventDefault();
      zone.classList.add('active');
    });

    zone.addEventListener('dragleave', () => {
      zone.classList.remove('active');
    });

    zone.addEventListener('drop', (event) => {
      if (!draggedTerm) return;
      event.preventDefault();
      addTermToZone(zone, draggedTerm);
      zone.classList.remove('active');
    });

    zone.addEventListener('dblclick', () => {
      resetZone(zone);
    });
  });
}

function cycleScenario() {
  activeScenarioIndex = (activeScenarioIndex + 1) % scenarios.length;
  renderScenario(activeScenarioIndex);
}

function degToRad(degrees) {
  return (degrees * Math.PI) / 180;
}

function formatNumber(value, decimals = 2) {
  return Number.parseFloat(value).toFixed(decimals);
}

function runScenarioCalculation(scenario) {
  const { calcParams } = scenario;
  if (!calcParams) {
    return null;
  }

  switch (scenario.id) {
    case 'rolling-drum': {
      const { radius, distance, inclineDeg, inertiaCoeff } = calcParams;
      const dropHeight = distance * Math.sin(degToRad(inclineDeg));
      const v = Math.sqrt((2 * G * dropHeight) / (1 + inertiaCoeff));
      const omega = v / radius;
      return {
        headline: `v ≈ ${formatNumber(v)} m/s`,
        detail: `Using m g Δy = ½ m v² (1 + k) with k = ${inertiaCoeff}, the drum reaches ${formatNumber(
          v,
        )} m/s and ω = ${formatNumber(
          omega,
        )} rad/s because T₁ = 0 at release and V₂ = 0 at the datum (bottom of ramp).`,
        data: { v, omega },
      };
    }
    case 'swinging-door': {
      const { mass, width, impulse } = calcParams;
      const inertia = (mass * width * width) / 3;
      const angularImpulse = impulse * width;
      const omega = angularImpulse / inertia;
      return {
        headline: `ω ≈ ${formatNumber(omega)} rad/s`,
        detail: `Angular impulse J·b = ${formatNumber(
          angularImpulse,
        )} N·m·s equals Δ( I ω ) with I = (1/3) m b² = ${formatNumber(
          inertia,
        )} kg·m², so ω ≈ ${formatNumber(omega)} rad/s.`,
        data: { omega, inertia, angularImpulse },
      };
    }
    default:
      return null;
  }
}

function computeEnergySnapshot(scenario, progress) {
  if (!scenario) return null;
  switch (scenario.id) {
    case 'rolling-drum': {
      const { mass, distance, inclineDeg, inertiaCoeff } = scenario.calcParams || {};
      if (
        typeof mass !== 'number' ||
        typeof distance !== 'number' ||
        typeof inclineDeg !== 'number' ||
        typeof inertiaCoeff !== 'number'
      ) {
        return null;
      }
      const dropHeight = distance * Math.sin(degToRad(inclineDeg));
      const totalEnergy = mass * G * dropHeight;
      const dropSoFar = dropHeight * progress;
      const remainingHeight = Math.max(dropHeight - dropSoFar, 0);
      const vSquared = Math.max((2 * G * dropSoFar) / (1 + inertiaCoeff), 0);
      const translational = 0.5 * mass * vSquared;
      const rotational = 0.5 * inertiaCoeff * mass * vSquared;
      const potential = mass * G * remainingHeight;
      return {
        T_trans: translational,
        T_rot: rotational,
        V_gravity: potential,
        totalEnergy,
      };
    }
    default:
      return null;
  }
}

function buildEnergyHistory(scenario, segments = 80) {
  const history = [];
  let total = 0;
  if (!supportsEnergyGraph(scenario)) {
    return { history, total };
  }
  for (let step = 0; step <= segments; step += 1) {
    const progress = step / segments;
    const snapshot = computeEnergySnapshot(scenario, progress);
    if (!snapshot) continue;
    const { totalEnergy, ...energies } = snapshot;
    if (!total && totalEnergy) {
      total = totalEnergy;
    }
    history.push({ progress, energies });
  }
  return { history, total };
}


function getSelectedTerms() {
  const terms = [];
  dropZones.forEach((zone) => {
    terms.push(...getZoneTerms(zone));
  });
  return terms.filter((term) => term && term !== 'zero');
}

function containsTerm(terms, targetId) {
  return terms.includes(targetId);
}

function updateScoreboard() {
  scoreValue.textContent = score;
  streakValue.textContent = rotationStreak;
}

function handleEquationCheck() {
  const scenario = scenarios[activeScenarioIndex];
  const selectedTerms = getSelectedTerms();
  attemptsForScenario += 1;

  const emptySlots = dropZones.filter(
    (zone) => getZoneTerms(zone).length === 0 && !isZoneZeroed(zone),
  );
  if (emptySlots.length) {
    feedbackMessage.textContent = `Fill all equation slots before checking (missing ${emptySlots.length}).`;
    resultReadout.textContent = 'Equation incomplete – ensure each slot has a term.';
    rotationStreak = 0;
    updateScoreboard();
    return;
  }

  const uniqueSelection = [...new Set(selectedTerms)];
  const missingTerms = scenario.requiredTerms.filter((termId) => !containsTerm(uniqueSelection, termId));

  if (missingTerms.length) {
    const missingLabels = missingTerms
      .map((id) => getTermMeta(id)?.label || id)
      .join(', ');
    const missedRotation = missingTerms.includes('T_rot');
    feedbackMessage.textContent = `Not quite. Missing: ${missingLabels}${
      missedRotation ? ' — remember rotational kinetic energy!' : ''
    }`;
    resultReadout.textContent = scenario.qualitativeCheck || 'Review which energy modes are active.';
    rotationStreak = 0;
    updateScoreboard();
    equationReady = false;
    simulateBtn.disabled = true;
    return;
  }

  equationReady = true;
  const efficiencyBonus = attemptsForScenario === 1 ? 5 : 2;
  score += 10 + efficiencyBonus;
  if (containsTerm(uniqueSelection, 'T_rot')) {
    rotationStreak += 1;
  }
  updateScoreboard();
  simulateBtn.disabled = false;
  feedbackMessage.textContent =
    'Equation looks balanced! Run the simulation to visualize the motion.';
  resultReadout.textContent = 'Validated structure: ready for numerical substitution.';
}

function handleSimulation() {
  if (!equationReady) {
    feedbackMessage.textContent = 'Validate your equation before running the simulation.';
    return;
  }
  const scenario = scenarios[activeScenarioIndex];
  const calcResult = runScenarioCalculation(scenario);
  const selectedTerms = getSelectedTerms()
    .map((id) => getTermMeta(id)?.label || id)
    .join(' + ');

  if (!calcResult) {
    resultReadout.innerHTML = `
      <strong>No solver for this scenario yet.</strong>
      <p>You selected: ${selectedTerms}</p>
      <p>Future updates will animate this motion.</p>
    `;
    simulationCaption.textContent = 'Animation unavailable for this scenario';
    return;
  }

  resultReadout.innerHTML = `
    <strong>${calcResult.headline}</strong>
    <p>${calcResult.detail}</p>
    <p class="selected-terms">Equation terms used: ${selectedTerms}</p>
  `;
  feedbackMessage.textContent = 'Simulation computed. Compare this speed/ω with the physical animation later.';
  startSimulationAnimation(scenario, calcResult);
}

function clearCanvas() {
  if (!simCtx || !simulationCanvas) return;
  simCtx.clearRect(0, 0, simulationCanvas.width, simulationCanvas.height);
  simCtx.fillStyle = '#f8fafc';
  simCtx.fillRect(0, 0, simulationCanvas.width, simulationCanvas.height);
}

function drawRollingDrumScene(progress = 0, data = {}, state = {}) {
  if (!simCtx || !simulationCanvas) return;
  clearCanvas();
  const ctx = simCtx;
  const width = simulationCanvas.width;
  const height = simulationCanvas.height;
  const slopeStart = { x: width * 0.2, y: height * 0.2 };
  const slopeEnd = { x: width * 0.85, y: height * 0.85 };

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(slopeStart.x, slopeStart.y);
  ctx.lineTo(slopeEnd.x, slopeEnd.y);
  ctx.stroke();

  ctx.strokeStyle = '#cbd5f5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(slopeEnd.x, slopeEnd.y);
  ctx.lineTo(slopeEnd.x, height - 15);
  ctx.stroke();

  const tangent = {
    x: slopeEnd.x - slopeStart.x,
    y: slopeEnd.y - slopeStart.y,
  };
  const tangentLength = Math.hypot(tangent.x, tangent.y) || 1;
  const normal = {
    x: -tangent.y / tangentLength,
    y: tangent.x / tangentLength,
  };
  if (normal.y > 0) {
    normal.x *= -1;
    normal.y *= -1;
  }

  const baseX = slopeStart.x + tangent.x * progress;
  const baseY = slopeStart.y + tangent.y * progress;
  const radius = 20;
  const normalYMagnitude = Math.max(Math.abs(normal.y), 0.0001);
  const offsetAlongNormal = radius / normalYMagnitude;
  const x = baseX + normal.x * offsetAlongNormal;
  const y = baseY + normal.y * offsetAlongNormal;
  ctx.fillStyle = '#4c6ef5';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  const omega = state.currentOmega ?? data.omega ?? 4;
  const spinAngle = state.spinAngle ?? progress * (data.omega ?? 4);
  const spin = spinAngle % (Math.PI * 2);
  ctx.strokeStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + radius * Math.cos(spin), y + radius * Math.sin(spin));
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '12px "Segoe UI", sans-serif';
  ctx.fillText('Incline 10°', slopeStart.x + 10, slopeStart.y + 20);
}

function drawSwingingDoorScene(progress = 0, data = {}) {
  if (!simCtx || !simulationCanvas) return;
  clearCanvas();
  const ctx = simCtx;
  const width = simulationCanvas.width;
  const height = simulationCanvas.height;
  const pivotX = width * 0.25;
  const pivotY = height * 0.7;
  const doorWidth = width * 0.5;
  const doorHeight = height * 0.4;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, height - 30, width, 30);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY - doorHeight / 2 - 15);
  ctx.lineTo(pivotX, pivotY + doorHeight / 2 + 15);
  ctx.stroke();

  const maxAngle = Math.min((data.omega || 2) * 0.25, Math.PI / 2);
  const angle = progress * maxAngle;

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(-angle);
  ctx.fillStyle = '#f97316';
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 2;
  ctx.fillRect(0, -doorHeight / 2, doorWidth, doorHeight);
  ctx.strokeRect(0, -doorHeight / 2, doorWidth, doorHeight);
  ctx.restore();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '12px "Segoe UI", sans-serif';
  ctx.fillText('Impulse', pivotX + doorWidth * 0.7, pivotY - doorHeight * 0.4);
}

function drawGenericScene(progress = 0) {
  if (!simCtx || !simulationCanvas) return;
  clearCanvas();
  const ctx = simCtx;
  const width = simulationCanvas.width;
  const height = simulationCanvas.height;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(width * 0.2, height * 0.3, width * 0.6, height * 0.4);

  const angle = progress * Math.PI * 2;
  const radius = 20;
  const cx = width / 2;
  const cy = height / 2;
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(angle) * 40, cy + Math.sin(angle) * 20, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawScenarioScene(scenario, progress = 0, data = {}, state = {}) {
  if (!scenario) {
    drawGenericScene(progress);
    return;
  }
  switch (scenario.id) {
    case 'rolling-drum':
      drawRollingDrumScene(progress, data, state);
      break;
    case 'swinging-door':
      drawSwingingDoorScene(progress, data);
      break;
    default:
      drawGenericScene(progress);
      break;
  }
}

function cancelSimulationAnimation() {
  if (animationHandle) {
    cancelAnimationFrame(animationHandle);
    animationHandle = null;
  }
}

function startSimulationAnimation(scenario, calcResult) {
  if (!simCtx || !simulationCanvas) return;
  cancelSimulationAnimation();
  const data = (calcResult && calcResult.data) || {};
  let duration = 2600;
  simulationCaption.textContent = 'Running simulation...';
  const start = performance.now();
  let physicsDriver = null;
  if (scenario.id === 'rolling-drum') {
    const params = scenario.calcParams || {};
    const distance = params.distance || 1;
    const finalVelocity = data.v || 1;
    const radius = params.radius || 0.4;
    const acceleration = distance > 0 ? (finalVelocity * finalVelocity) / (2 * distance) : 0;
    const timeToFinish = acceleration > 0 ? finalVelocity / acceleration : 2.6;
    const angularAcceleration = radius > 0 ? acceleration / radius : 0;
    duration = Math.max(timeToFinish * 1000, 1200);
    physicsDriver = (elapsedSec) => {
      const clampedTime = Math.min(elapsedSec, timeToFinish);
      const displacement = 0.5 * acceleration * clampedTime * clampedTime;
      const progress = distance ? Math.min(displacement / distance, 1) : 0;
      const spinAngle = 0.5 * angularAcceleration * clampedTime * clampedTime;
      const currentOmega = angularAcceleration * clampedTime;
      return { progress, spinAngle, currentOmega };
    };
  }
  if (supportsEnergyGraph(scenario)) {
    const energySeries = buildEnergyHistory(scenario, 120);
    energyHistory = energySeries.history;
    energyTotal = energySeries.total;
    drawEnergyGraph(scenario, 0);
  } else {
    energyHistory = [];
    energyTotal = 0;
    drawEnergyGraph(scenario);
  }

  const step = (timestamp) => {
    const elapsedMs = timestamp - start;
    const elapsedSec = elapsedMs / 1000;
    let progress = Math.min(elapsedMs / duration, 1);
    let state = {};
    if (physicsDriver) {
      const physicsState = physicsDriver(elapsedSec);
      progress = physicsState.progress;
      state = { spinAngle: physicsState.spinAngle, currentOmega: physicsState.currentOmega };
    }
    drawScenarioScene(scenario, progress, data, state);
    if (supportsEnergyGraph(scenario)) {
      drawEnergyGraph(scenario, progress);
    }
    if (progress < 1) {
      animationHandle = requestAnimationFrame(step);
    } else {
      animationHandle = null;
      simulationCaption.textContent = 'Simulation complete';
    }
  };

  animationHandle = requestAnimationFrame(step);
}

function drawEnergyGraph(scenario, currentProgress = null) {
  if (!energyCtx || !energyCanvas) return;
  const ctx = energyCtx;
  const width = energyCanvas.width;
  const height = energyCanvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  if (!supportsEnergyGraph(scenario)) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.fillText('Energy graph unavailable for this scenario.', 20, height / 2);
    return;
  }

  if (!energyHistory.length) {
    ctx.fillStyle = '#cbd5f5';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.fillText('Run the simulation to view energy changes.', 20, height / 2);
    return;
  }

  const padding = 35;
  const graphWidth = width - padding * 2;
  const graphHeight = height - padding * 2;
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding, padding);
  ctx.lineTo(padding, padding + graphHeight);
  ctx.lineTo(padding + graphWidth, padding + graphHeight);
  ctx.stroke();

  let maxEnergy = energyTotal;
  if (!maxEnergy) {
    energyHistory.forEach(({ energies }) => {
      Object.values(energies).forEach((value) => {
        if (value > maxEnergy) maxEnergy = value;
      });
    });
  }
  if (!maxEnergy) {
    maxEnergy = 1;
  }

  const colors = {
    T_trans: '#38bdf8',
    T_rot: '#fbbf24',
    V_gravity: '#4ade80',
  };
  const labels = {
    T_trans: '½ m v²',
    T_rot: '½ I ω²',
    V_gravity: 'm g Δy',
  };
  ctx.lineWidth = 2;
  Object.keys(colors).forEach((key) => {
    ctx.strokeStyle = colors[key];
    ctx.beginPath();
    energyHistory.forEach((snapshot, index) => {
      const val = snapshot.energies[key] || 0;
      const normalized = Math.min(val / maxEnergy, 1);
      const x = padding + snapshot.progress * graphWidth;
      const y = padding + graphHeight - normalized * graphHeight;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });

  const legendX = padding + graphWidth - 120;
  const legendY = padding + 5;
  const lineHeight = 16;
  let idx = 0;
  Object.keys(colors).forEach((key) => {
    ctx.fillStyle = colors[key];
    ctx.fillRect(legendX, legendY + idx * lineHeight - 8, 18, 4);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.fillText(labels[key], legendX + 24, legendY + idx * lineHeight);
    idx += 1;
  });

  if (typeof currentProgress === 'number') {
    const markerX = padding + currentProgress * graphWidth;
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(markerX, padding);
    ctx.lineTo(markerX, padding + graphHeight);
    ctx.stroke();
  }
}

export function initializeApp() {
  if (!scenarios.length) {
    feedbackMessage.textContent = 'No scenarios defined yet. Add one to begin!';
    return;
  }

  setupDragAndDrop();
  renderScenario(activeScenarioIndex);
  cycleScenarioBtn.addEventListener('click', cycleScenario);
  checkEquationBtn.addEventListener('click', handleEquationCheck);
  simulateBtn.addEventListener('click', handleSimulation);
}

document.addEventListener('DOMContentLoaded', initializeApp);
