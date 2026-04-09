const { createFFmpeg, fetchFile } = FFmpeg;
const ffmpeg = createFFmpeg({ log: true });

const imageInput = document.getElementById('imageInput');
const fragmentInput = document.getElementById('fragmentInput');
const canvas = document.getElementById('renderCanvas');
const ctx = canvas.getContext('2d');
const renderBtn = document.getElementById('renderBtn');
const btnText = document.querySelector('.btn-text');

const bpmInput = document.getElementById('bpmInput');
const bpmVal = document.getElementById('bpmVal');
const timeInput = document.getElementById('timeInput');
const timeVal = document.getElementById('timeVal');
const presetInput = document.getElementById('presetInput');

const sliders = [
    { range: document.getElementById('modClarity'), num: document.getElementById('valClarity') },
    { range: document.getElementById('modAberration'), num: document.getElementById('valAberration') },
    { range: document.getElementById('modGeometry'), num: document.getElementById('valGeometry') },
    { range: document.getElementById('modTonal'), num: document.getElementById('valTonal') },
    { range: document.getElementById('modArtifacts'), num: document.getElementById('valArtifacts') },
    { range: document.getElementById('modShape'), num: document.getElementById('valShape') },
    { range: document.getElementById('modAcid'), num: document.getElementById('valAcid') },
    { range: document.getElementById('modFragCount'), num: document.getElementById('valFragCount') },
    { range: document.getElementById('modFragAlpha'), num: document.getElementById('valFragAlpha') }
];

let currentImage = null;
let customFragmentImage = null;
let animationId = null;
let startTime = 0;

const stutterCanvas = document.createElement('canvas');
const stutterCtx = stutterCanvas.getContext('2d');
let isStuttering = false;
let stutterFramesLeft = 0;

const grainCanvas = document.createElement('canvas');
let isGrainGenerated = false;

const shapeMaskCanvas = document.createElement('canvas');
const shapeMaskCtx = shapeMaskCanvas.getContext('2d');
let maskDataArray = new Uint8Array(0);

const cutoutCanvas = document.createElement('canvas');
const cutoutCtx = cutoutCanvas.getContext('2d');

const effectBuffer = document.createElement('canvas');
const effectCtx = effectBuffer.getContext('2d');

let lastSixteenth = -1;
let activeFragments = [];

function updateFaderFill(input) {
    const min = input.min || 0;
    const max = input.max || 100;
    const val = input.value;
    const percentage = ((val - min) / (max - min)) * 100;
    input.style.setProperty('--fill', `${percentage}%`);
}

function bindSliderGroup(rangeInput, numInput) {
    rangeInput.addEventListener('input', () => {
        numInput.value = rangeInput.value;
        updateFaderFill(rangeInput);
    });
    numInput.addEventListener('input', () => {
        let val = parseInt(numInput.value) || 0;
        if (val < rangeInput.min) val = rangeInput.min;
        if (val > rangeInput.max) val = rangeInput.max;
        rangeInput.value = val;
        updateFaderFill(rangeInput);
    });
    updateFaderFill(rangeInput);
}

bindSliderGroup(bpmInput, bpmVal);
bindSliderGroup(timeInput, timeVal);

sliders.forEach(s => {
    bindSliderGroup(s.range, s.num);
});

document.querySelectorAll('.reset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const targetId = e.target.getAttribute('data-target');
        const rangeObj = sliders.find(s => s.range.id === targetId);
        if (rangeObj) {
            rangeObj.range.value = 0;
            rangeObj.num.value = 0;
            updateFaderFill(rangeObj.range);
        }
    });
});

// Added an extra 0 to the presets array to accommodate the split fragment sliders [Count, Alpha]
const presets = {
    "stark_reality": { name: "01. STARK REALITY", vals: [100, 0, 0, 0, 10, 0, 0, 0, 0], vibe: { kaleido: false, ripple: false, glitch: 0.0 } },
    "hayes_code": { name: "02. HAYES CODE", vals: [80, 20, 10, 0, 30, 50, 0, 20, 40], vibe: { kaleido: false, ripple: false, glitch: 0.2 } },
    "vhs_nightmare": { name: "03. VHS NIGHTMARE", vals: [40, 80, 20, 10, 100, 0, 0, 60, 80], vibe: { kaleido: false, ripple: true, glitch: 0.8 } },
    "acid_rain": { name: "04. ACID RAIN", vals: [60, 50, 0, 80, 20, 0, 80, 0, 0], vibe: { kaleido: false, ripple: true, glitch: 0.5 } },
    "minimal_symmetry": { name: "05. MINIMAL SYMMETRY", vals: [50, 0, 90, 0, 0, 80, 0, 0, 0], vibe: { kaleido: true, ripple: false, glitch: 0.0 } },
    "dark_wave": { name: "06. DARK WAVE", vals: [90, 10, 0, 40, 20, 0, 30, 0, 0], vibe: { kaleido: false, ripple: true, glitch: 0.1 } },
    "pulse_clarity": { name: "07. PULSE CLARITY", vals: [100, 50, 0, 0, 0, 0, 0, 0, 0], vibe: { kaleido: false, ripple: false, glitch: 0.0 } },
    "ghost_machine": { name: "08. GHOST MACHINE", vals: [20, 30, 40, 60, 50, 70, 0, 50, 70], vibe: { kaleido: true, ripple: false, glitch: 0.4 } },
    "chromatic_surge": { name: "09. CHROMATIC SURGE", vals: [30, 100, 0, 0, 40, 40, 0, 20, 50], vibe: { kaleido: false, ripple: true, glitch: 0.6 } },
    "monochrome_stutter": { name: "10. MONO STUTTER", vals: [80, 0, 0, 50, 90, 0, 0, 80, 80], vibe: { kaleido: false, ripple: false, glitch: 0.9 } },
    "liquid_lens": { name: "11. LIQUID LENS", vals: [10, 50, 20, 0, 10, 0, 90, 0, 0], vibe: { kaleido: false, ripple: true, glitch: 0.0 } },
    "poster_shock": { name: "12. POSTER SHOCK", vals: [100, 0, 0, 90, 30, 50, 0, 0, 0], vibe: { kaleido: false, ripple: false, glitch: 0.7 } },
    "geometric_bleed": { name: "13. GEOMETRIC BLEED", vals: [50, 60, 100, 0, 0, 60, 0, 0, 0], vibe: { kaleido: true, ripple: true, glitch: 0.0 } },
    "sharp_cut": { name: "14. SHARP CUT", vals: [100, 0, 80, 0, 0, 100, 0, 0, 0], vibe: { kaleido: false, ripple: false, glitch: 0.2 } },
    "blur_bite": { name: "15. BLUR & BITE", vals: [0, 80, 0, 20, 60, 0, 0, 40, 60], vibe: { kaleido: true, ripple: false, glitch: 0.5 } },
    "red_shift": { name: "16. RED SHIFT", vals: [40, 90, 20, 30, 20, 80, 20, 0, 0], vibe: { kaleido: false, ripple: true, glitch: 0.4 } },
    "blue_ocean": { name: "17. BLUE OCEAN", vals: [60, 20, 10, 70, 0, 0, 50, 0, 0], vibe: { kaleido: false, ripple: true, glitch: 0.0 } },
    "analog_decay": { name: "18. ANALOG DECAY", vals: [30, 40, 0, 50, 80, 0, 0, 30, 50], vibe: { kaleido: false, ripple: false, glitch: 0.6 } },
    "digital_crunch": { name: "19. DIGITAL CRUNCH", vals: [100, 90, 50, 0, 70, 0, 0, 90, 90], vibe: { kaleido: false, ripple: true, glitch: 1.0 } },
    "shadow_box": { name: "20. SHADOW BOX", vals: [100, 0, 40, 80, 0, 100, 0, 0, 0], vibe: { kaleido: true, ripple: false, glitch: 0.0 } },
    "total_chaos": { name: "21. TOTAL CHAOS", vals: [80, 80, 80, 80, 80, 50, 80, 80, 100], vibe: { kaleido: true, ripple: true, glitch: 0.9 } }
};

Object.keys(presets).forEach(key => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = presets[key].name;
    presetInput.appendChild(opt);
});

presetInput.addEventListener('change', (e) => {
    const vals = presets[e.target.value].vals;
    sliders.forEach((s, idx) => {
        s.range.value = vals[idx];
        s.num.value = vals[idx];
        updateFaderFill(s.range);
    });
});
presetInput.dispatchEvent(new Event('change'));

function generateShapeMaskAndCutout(sourceCanvas) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;

    shapeMaskCanvas.width = w; shapeMaskCanvas.height = h;
    shapeMaskCtx.drawImage(sourceCanvas, 0, 0);

    const imgData = shapeMaskCtx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let totalLuma = 0;
    for (let i = 0; i < data.length; i += 4) {
        totalLuma += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    }
    const avgLuma = totalLuma / (data.length / 4);
    const threshold = avgLuma * 1.1;

    maskDataArray = new Uint8Array(w * h);

    for (let i = 0; i < data.length; i += 4) {
        const luma = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
        if (luma > threshold) {
            data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255;
            maskDataArray[i / 4] = 1;
        } else {
            data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0;
            maskDataArray[i / 4] = 0;
        }
    }
    shapeMaskCtx.putImageData(imgData, 0, 0);

    cutoutCanvas.width = w; cutoutCanvas.height = h;
    cutoutCtx.drawImage(sourceCanvas, 0, 0);
    cutoutCtx.globalCompositeOperation = 'destination-in';
    cutoutCtx.drawImage(shapeMaskCanvas, 0, 0);
    cutoutCtx.globalCompositeOperation = 'source-over';
}

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
            const MAX_DIM = 1920;
            let scale = 1;
            if (img.width > MAX_DIM || img.height > MAX_DIM) {
                scale = Math.min(MAX_DIM / img.width, MAX_DIM / img.height);
            }

            const optCanvas = document.createElement('canvas');
            optCanvas.width = img.width * scale;
            optCanvas.height = img.height * scale;
            const optCtx = optCanvas.getContext('2d');
            optCtx.drawImage(img, 0, 0, optCanvas.width, optCanvas.height);

            currentImage = optCanvas;
            canvas.width = currentImage.width;
            canvas.height = currentImage.height;
            stutterCanvas.width = currentImage.width;
            stutterCanvas.height = currentImage.height;
            effectBuffer.width = currentImage.width;
            effectBuffer.height = currentImage.height;
            isGrainGenerated = false;

            generateShapeMaskAndCutout(currentImage);

            canvas.style.display = 'block';
            renderBtn.disabled = false;

            startTime = performance.now();
            if (animationId) cancelAnimationFrame(animationId);
            renderLoop();
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
});

fragmentInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file || !currentImage) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
            const fragCanvas = document.createElement('canvas');
            fragCanvas.width = canvas.width;
            fragCanvas.height = canvas.height;
            const fCtx = fragCanvas.getContext('2d');

            const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            fCtx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);

            customFragmentImage = fragCanvas;
            document.querySelector('.fragment-btn').style.color = "#ffffff";
            document.querySelector('.fragment-btn').style.borderColor = "#ffffff";
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
});

function noise(t) { return (Math.sin(t * 1.23) + Math.sin(t * 3.14) + Math.sin(t * 0.74)) / 3; }

function getKickPattern(measureIdx) {
    const seed = Math.abs(Math.sin(measureIdx * 12.9898) * 43758.5453) % 1;
    if (seed > 0.6) return [1, 0, 0, 1];
    if (seed > 0.3) return [1, 0, 0, 0];
    return [0, 0, 1, 0];
}

function spawnFragment(w, h, vShape, isBurst, vFragAlpha) {
    let rx = 0, ry = 0, found = false;
    for (let i = 0; i < 15; i++) {
        rx = Math.floor(Math.random() * w);
        ry = Math.floor(Math.random() * h);
        if (vShape < 0.01 || maskDataArray[ry * w + rx] === 1) {
            found = true; break;
        }
    }
    if (!found) return;

    const size = isBurst ? (0.008 + Math.random() * 0.03) : (0.005 + Math.random() * 0.02);

    activeFragments.push({
        x: rx, y: ry,
        w: w * size, h: h * size,
        age: 0.0,
        speed: isBurst ? (0.02 + Math.random() * 0.03) : (0.03 + Math.random() * 0.15),
        maxAlpha: (0.2 + (Math.random() * 0.6)) * (0.2 + vFragAlpha * 1.5), // Presence control
        srcXRatio: rx / w,
        srcYRatio: ry / h,
        shapeType: Math.floor(Math.random() * 9),
        angle: Math.random() * Math.PI * 2,
        blur: Math.random() < 0.25 ? (2 + Math.random() * 3) : 0
    });
}

function drawFilmGrain(targetCtx, w, h, intensity) {
    if (intensity <= 0) return;
    if (!isGrainGenerated || grainCanvas.width < w) {
        grainCanvas.width = w + 200;
        grainCanvas.height = h + 200;
        const gCtx = grainCanvas.getContext('2d');
        gCtx.fillStyle = '#ffffff';
        const dots = Math.floor((w * h) * 0.005);
        for (let i = 0; i < dots; i++) {
            gCtx.fillRect(Math.random() * grainCanvas.width, Math.random() * grainCanvas.height, 2, Math.random() > 0.5 ? 2 : 4);
        }
        isGrainGenerated = true;
    }
    targetCtx.globalCompositeOperation = 'source-over';
    targetCtx.globalAlpha = intensity * 0.08;
    const offsetX = -(Math.random() * 200);
    const offsetY = -(Math.random() * 200);
    targetCtx.drawImage(grainCanvas, offsetX, offsetY);
    targetCtx.globalAlpha = 1.0;
}

let lastBeat = -1;
let activeKick = 0.0;

function renderLoop(timestamp) {
    if (!currentImage) return;
    if (!timestamp) timestamp = performance.now();

    const elapsedSec = (timestamp - startTime) / 1000;
    const bps = parseFloat(bpmInput.value) / 60.0;
    const totalBeats = elapsedSec * bps;

    const currentBeat = Math.floor(totalBeats);
    const measureIdx = Math.floor(currentBeat / 4);
    const beatInMeasure = currentBeat % 4;
    const currentSixteenth = Math.floor(totalBeats * 4);

    const vClarity = sliders[0].range.value / 100;
    const vAberration = sliders[1].range.value / 100;
    const vGeometry = sliders[2].range.value / 100;
    const vTonal = sliders[3].range.value / 100;
    const vArtifacts = sliders[4].range.value / 100;
    const vShape = sliders[5].range.value / 100;
    const vAcid = sliders[6].range.value / 100;
    const vFragCount = sliders[7].range.value / 100;
    const vFragAlpha = sliders[8].range.value / 100;

    const currentVibe = presets[presetInput.value].vibe;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;

    // Kick Sequencer
    if (currentBeat !== lastBeat) {
        lastBeat = currentBeat;
        const pattern = getKickPattern(measureIdx);
        if (pattern[beatInMeasure] === 1) {
            activeKick = 1.0;
            if (vArtifacts > 0 && Math.random() < vArtifacts) {
                stutterCtx.clearRect(0, 0, w, h);
                stutterCtx.drawImage(canvas, 0, 0, w, h);
                isStuttering = true;
                stutterFramesLeft = Math.floor(3 + (vArtifacts * 3));
            }

            if (vFragCount > 0 && Math.random() < 0.2) {
                const burstCount = Math.floor((4 + Math.random() * 8) * (vFragCount + 0.2) * 2);
                for (let i = 0; i < burstCount; i++) spawnFragment(w, h, vShape, true, vFragAlpha);
            }
        }
    }

    // 16th Note Fragment Sequencer
    if (currentSixteenth !== lastSixteenth) {
        lastSixteenth = currentSixteenth;
        if (vFragCount > 0 && Math.random() < (vFragCount + 0.2)) {
            const count = Math.floor((1 + Math.random() * 3) * (vFragCount + 0.2) * 1.5);
            for (let i = 0; i < count; i++) spawnFragment(w, h, vShape, false, vFragAlpha);
        }
    }

    if (isStuttering) {
        stutterFramesLeft--;
        if (stutterFramesLeft <= 0) isStuttering = false;
    }

    activeKick = Math.max(0, activeKick - 0.04);
    const macroPhase = (totalBeats / 16) * Math.PI * 2;
    const macroWave = (Math.cos(macroPhase + Math.PI) + 1) / 2;
    const noiseWave = noise(elapsedSec * 2.0);

    ctx.clearRect(0, 0, w, h);
    effectCtx.clearRect(0, 0, w, h);
    ctx.drawImage(currentImage, 0, 0);

    // 1. Tonal & Clarity
    const contrast = 100 + (macroWave * vClarity * 100);
    const saturate = 100 - (macroWave * vClarity * 50);
    const invert = macroWave * vTonal * 40;
    effectCtx.filter = `contrast(${contrast}%) saturate(${saturate}%) invert(${invert}%)`;
    effectCtx.drawImage(currentImage, 0, 0);
    effectCtx.filter = 'none';

    // 2. ACID FLOW (Intensified)
    if (vAcid > 0.01) {
        const copies = 4 + Math.floor(vAcid * 2);
        for (let i = 0; i < copies; i++) {
            const phase = ((elapsedSec * (0.4 + vAcid * 0.4)) + (i / copies)) % 1.0;
            const scale = 1.0 + (phase * 2.5 * vAcid); // More aggressive zoom
            const wobbleX = Math.sin((elapsedSec * 2.0) + i) * (w * 0.02 * vAcid); // Wobble X
            const wobbleY = Math.cos((elapsedSec * 2.3) + i) * (h * 0.02 * vAcid); // Wobble Y
            const alpha = Math.sin(phase * Math.PI) * vAcid * 0.6;

            effectCtx.save();
            effectCtx.translate(cx + wobbleX, cy + wobbleY);
            effectCtx.scale(scale, scale);
            effectCtx.globalAlpha = alpha;
            effectCtx.globalCompositeOperation = 'screen';
            effectCtx.drawImage(currentImage, -cx, -cy);
            effectCtx.restore();
        }
    }

    // 3. ORGANIC GEOMETRY
    if (currentVibe.kaleido && vGeometry > 0.01) {
        effectCtx.save();
        effectCtx.translate(w, 0); effectCtx.scale(-1, 1);
        effectCtx.globalAlpha = 0.5 + (vGeometry * 0.4);
        effectCtx.drawImage(currentImage, 0, 0);
        effectCtx.restore();
    }

    if (vGeometry > 0.01) {
        const rotateAmt = (Math.PI / 8) * macroWave * vGeometry;
        effectCtx.save();
        effectCtx.translate(cx, cy); effectCtx.rotate(rotateAmt); effectCtx.translate(-cx, -cy);
        effectCtx.globalAlpha = 0.9;

        effectCtx.drawImage(cutoutCanvas, 0, 0);
        effectCtx.restore();

        if (activeKick > 0.05) {
            const shiftY = (h * 0.05) * activeKick * vGeometry * noiseWave;
            effectCtx.drawImage(currentImage, w * 0.2, 0, w * 0.2, h, w * 0.2, shiftY, w * 0.2, h);
            effectCtx.drawImage(currentImage, w * 0.6, 0, w * 0.2, h, w * 0.6, -shiftY, w * 0.2, h);
        }
    }

    // 4. Aberration
    if (vAberration > 0.01 && activeKick > 0.01) {
        const shift = (w * 0.03) * activeKick * vAberration;
        effectCtx.globalCompositeOperation = 'screen';
        effectCtx.globalAlpha = activeKick * 0.6 * vAberration;
        effectCtx.save(); effectCtx.translate(-shift, 0); effectCtx.filter = 'sepia(100%) hue-rotate(-30deg) saturate(200%)'; effectCtx.drawImage(currentImage, 0, 0); effectCtx.restore();
        effectCtx.save(); effectCtx.translate(shift, 0); effectCtx.filter = 'sepia(100%) hue-rotate(180deg) saturate(200%)'; effectCtx.drawImage(currentImage, 0, 0); effectCtx.restore();
    }
    effectCtx.globalCompositeOperation = 'source-over';
    effectCtx.globalAlpha = 1.0;

    // SHAPE MASKING
    if (vShape > 0.01) {
        effectCtx.globalCompositeOperation = 'destination-in';
        effectCtx.globalAlpha = vShape;
        effectCtx.drawImage(shapeMaskCanvas, 0, 0);
        effectCtx.globalCompositeOperation = 'source-over';
        effectCtx.globalAlpha = 1.0;
    }

    ctx.drawImage(effectBuffer, 0, 0);

    // --- LOCKED, SOFT, THIN FRAGMENTS ---
    if (activeFragments.length > 0 && (vFragCount > 0 || vFragAlpha > 0) && !isStuttering) {
        const srcImg = customFragmentImage || currentImage;
        for (let i = activeFragments.length - 1; i >= 0; i--) {
            let frag = activeFragments[i];

            frag.age += frag.speed;
            if (frag.age >= 1.0) { activeFragments.splice(i, 1); continue; }

            const fadeCurve = Math.sin(frag.age * Math.PI);
            ctx.globalAlpha = Math.min(1.0, frag.maxAlpha * fadeCurve);

            const srcX = frag.srcXRatio * (srcImg.width - frag.w);
            const srcY = frag.srcYRatio * (srcImg.height - frag.h);
            const safeW = Math.min(frag.w, srcImg.width - srcX);
            const safeH = Math.min(frag.h, srcImg.height - srcY);

            if (safeW > 0 && safeH > 0) {
                ctx.save();
                ctx.translate(frag.x, frag.y);
                ctx.rotate(frag.angle);

                const s = safeW; const h_s = safeH;
                if (frag.blur > 0) ctx.filter = `blur(${frag.blur}px)`;

                if (frag.shapeType <= 6) {
                    ctx.globalCompositeOperation = 'overlay';
                    ctx.beginPath();

                    if (frag.shapeType === 0) {
                        ctx.arc(0, 0, s * 0.15, 0, Math.PI * 2);
                        ctx.fillStyle = '#ffffff';
                        ctx.shadowBlur = 4; ctx.shadowColor = '#ffffff';
                        ctx.fill();
                    } else {
                        if (frag.shapeType === 1) { ctx.moveTo(0, -h_s / 2); ctx.lineTo(s / 2, h_s / 2); ctx.lineTo(-s / 2, h_s / 2); ctx.closePath(); }
                        else if (frag.shapeType === 2) { ctx.moveTo(0, -h_s / 2); ctx.lineTo(s / 2, 0); ctx.lineTo(0, h_s / 2); ctx.lineTo(-s / 2, 0); ctx.closePath(); }
                        else if (frag.shapeType === 3) { for (let j = 0; j < 6; j++) ctx.lineTo((s / 2) * Math.cos(j * Math.PI / 3), (h_s / 2) * Math.sin(j * Math.PI / 3)); ctx.closePath(); }
                        else if (frag.shapeType === 4) { ctx.moveTo(0, -h_s / 2); ctx.bezierCurveTo(s / 2, -h_s / 2, s / 2, h_s / 2, 0, h_s / 2); ctx.bezierCurveTo(-s / 4, h_s * 0.4, -s / 2, h_s * 0.1, -s / 2, 0); ctx.bezierCurveTo(-s / 2, -h_s / 4, -s / 4, -h_s / 2, 0, -h_s / 2); }
                        else if (frag.shapeType === 5) { ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.arc(-s / 6, -h_s / 6, s / 2, 0, Math.PI * 2, true); }
                        else if (frag.shapeType === 6) { ctx.moveTo(-s / 2, h_s / 2); ctx.quadraticCurveTo(-s / 2, -h_s / 2, s / 2, -h_s / 2); ctx.quadraticCurveTo(s / 2, h_s / 2, -s / 2, h_s / 2); }
                        ctx.lineWidth = Math.max(0.5, s * 0.05);
                        ctx.strokeStyle = '#ffffff';
                        ctx.shadowBlur = 4; ctx.shadowColor = '#ffffff';
                        ctx.stroke();
                    }
                } else {
                    ctx.globalCompositeOperation = 'screen';
                    ctx.beginPath();
                    if (frag.shapeType === 7) { ctx.arc(0, 0, s / 2, 0, Math.PI * 2); }
                    else { ctx.moveTo(0, -h_s / 2); ctx.lineTo(s / 2, 0); ctx.lineTo(0, h_s / 2); ctx.lineTo(-s / 2, 0); ctx.closePath(); }
                    ctx.clip();
                    if (frag.shapeType === 7) ctx.scale(-1, 1);
                    else if (frag.shapeType === 8) ctx.filter = (frag.blur > 0 ? `blur(${frag.blur}px) ` : '') + 'hue-rotate(180deg) saturate(200%)';
                    ctx.drawImage(srcImg, srcX, srcY, safeW, safeH, -s / 2, -h_s / 2, safeW, safeH);
                }
                ctx.restore();
            }
        }
        ctx.filter = 'none';
        ctx.globalAlpha = 1.0;
        ctx.globalCompositeOperation = 'source-over';
    }

    // FINAL ARTIFACTS
    if (isStuttering && currentVibe.glitch > 0 && vArtifacts > 0) {
        ctx.drawImage(stutterCanvas, 0, 0);
        if (Math.random() < currentVibe.glitch) {
            ctx.fillStyle = Math.random() > 0.5 ? '#ff003c' : '#00f0ff';
            ctx.globalCompositeOperation = 'overlay';
            ctx.globalAlpha = 0.5;
            ctx.fillRect(Math.random() * w, Math.random() * h, w * (0.1 + Math.random() * 0.2), h * 0.02);
            ctx.globalAlpha = 1.0;
            ctx.globalCompositeOperation = 'source-over';
        }
    } else if (isStuttering) {
        ctx.drawImage(stutterCanvas, 0, 0);
    } else {
        if (vArtifacts > 0) {
            const scanY = (elapsedSec * 150) % h;
            ctx.fillStyle = `rgba(0, 0, 0, ${0.1 * vArtifacts})`;
            ctx.fillRect(0, scanY, w, 5);
            drawFilmGrain(ctx, w, h, vArtifacts);
        }
    }

    animationId = requestAnimationFrame(renderLoop);
}

renderBtn.addEventListener('click', async () => {
    const duration = parseFloat(timeInput.value);

    startTime = performance.now();
    lastBeat = -1;
    lastSixteenth = -1;
    activeKick = 0;
    isStuttering = false;
    recordedChunks = [];

    const stream = canvas.captureStream(30);
    const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'video/webm; codecs=vp9',
        videoBitsPerSecond: 12000000
    });

    mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
        btnText.textContent = 'ENCODING MP4...';

        try {
            const webmBlob = new Blob(recordedChunks, { type: 'video/webm' });
            if (!ffmpeg.isLoaded()) await ffmpeg.load();

            ffmpeg.FS('writeFile', 'input.webm', await fetchFile(webmBlob));
            await ffmpeg.run('-i', 'input.webm', '-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-pix_fmt', 'yuv420p', 'output.mp4');

            const data = ffmpeg.FS('readFile', 'output.mp4');
            const mp4Blob = new Blob([data.buffer], { type: 'video/mp4' });

            const url = URL.createObjectURL(mp4Blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `GOZERI1_${Date.now()}.mp4`;
            a.click();
            URL.revokeObjectURL(url);

        } catch (error) {
            console.error(error);
            alert("FFmpeg encoding failed. Ensure you are running the local server script.");
        }

        renderBtn.style.setProperty('--progress', `0%`);
        btnText.textContent = 'RENDER MP4';
        renderBtn.disabled = false;
    };

    renderBtn.disabled = true;
    mediaRecorder.start();

    const progressInterval = setInterval(() => {
        const elapsed = (performance.now() - startTime) / 1000;
        const perc = Math.min((elapsed / duration) * 100, 100);
        renderBtn.style.setProperty('--progress', `${perc}%`);
        btnText.textContent = `RECORDING... ${Math.floor(perc)}%`;

        if (elapsed >= duration) {
            clearInterval(progressInterval);
            mediaRecorder.stop();
        }
    }, 100);
});