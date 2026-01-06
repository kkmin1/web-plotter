const canvas = document.getElementById('graphCanvas');
const ctx = canvas.getContext('2d');
const scaleDisplay = document.getElementById('scaleValue');
const statusEl = document.getElementById('statusMessage');

let state = {
    scale: 50,
    offsetX: 0,
    offsetY: 0,
    isDragging: false,
    lastMouseX: 0,
    lastMouseY: 0
};

const inputs = [
    { element: document.getElementById('func1'), color: '#00bcd4' },
    { element: document.getElementById('func2'), color: '#ff4081' },
    { element: document.getElementById('func3'), color: '#ffd740' }
];

function showStatus(msg, isError = false) {
    if (statusEl) {
        statusEl.textContent = msg;
        statusEl.style.color = isError ? '#ff5252' : '#4caf50';
        if (!isError) setTimeout(() => { if (statusEl.textContent === msg) statusEl.textContent = ''; }, 3000);
    }
}

// Custom power function that handles negative bases with fractional exponents
function safePow(base, exponent) {
    // For negative base and fractional exponent
    if (base < 0 && exponent !== Math.floor(exponent)) {
        // Check if it's an odd root (denominator is odd when in lowest terms)
        // For simplicity, handle common cases like 1/3, 1/5, etc.
        const tolerance = 1e-10;

        // Check for 1/n form (nth roots)
        for (let n = 2; n <= 100; n++) {
            if (Math.abs(exponent - 1 / n) < tolerance) {
                if (n % 2 === 1) { // Odd root
                    return -Math.pow(-base, 1 / n);
                }
                break;
            }
        }

        // Check for m/n form where n is odd
        for (let n = 3; n <= 20; n += 2) { // Only odd denominators
            for (let m = 1; m < n; m++) {
                if (Math.abs(exponent - m / n) < tolerance) {
                    const root = Math.pow(-base, 1 / n);
                    return -Math.pow(root, m);
                }
            }
        }

        // If we can't determine it's a valid odd root, return NaN
        return NaN;
    }

    return Math.pow(base, exponent);
}

function createEvaluator(expression) {
    if (typeof math !== 'undefined') {
        try {
            // For math.js, we need to handle negative bases with fractional exponents
            // by transforming the expression to use cbrt for cube roots, etc.
            let transformedExpr = expression;

            // Replace x^(1/3) with cbrt(x) for proper negative handling
            transformedExpr = transformedExpr.replace(/\(?\s*x\s*\)?\s*\^\s*\(\s*1\s*\/\s*3\s*\)/g, 'cbrt(x)');

            const compiled = math.compile(transformedExpr);
            compiled.evaluate({ x: 0 });
            return (x) => {
                const result = compiled.evaluate({ x });
                // If result is a complex number with zero imaginary part, return the real part
                if (typeof result === 'object' && result.re !== undefined && Math.abs(result.im || 0) < 1e-10) {
                    return result.re;
                }
                return result;
            };
        } catch (e) { }
    }
    try {
        let jsExpr = expression
            .replace(/\bsin\b/g, 'Math.sin')
            .replace(/\bcos\b/g, 'Math.cos')
            .replace(/\btan\b/g, 'Math.tan')
            .replace(/\babs\b/g, 'Math.abs')
            .replace(/\bsqrt\b/g, 'Math.sqrt')
            .replace(/\blog\b/g, 'Math.log')
            .replace(/\bpi\b/gi, 'Math.PI')
            .replace(/\be\b/gi, 'Math.E')
            .replace(/\^/g, '**');

        // Replace ** with safePow for proper handling of negative bases
        jsExpr = jsExpr.replace(/([^\s]+)\s*\*\*\s*([^\s]+)/g, 'safePow($1, $2)');

        const f = new Function('x', `return ${jsExpr};`);
        f(0.1);
        return f;
    } catch (e) { return null; }
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    draw();
}

function drawGrid(width, height, centerX, centerY) {
    ctx.strokeStyle = '#2a2d35';
    ctx.lineWidth = 1;
    const startX = centerX % state.scale;
    for (let x = startX; x < width; x += state.scale) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    const startY = centerY % state.scale;
    for (let y = startY; y < height; y += state.scale) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
}

function drawAxes(width, height, centerX, centerY) {
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, centerY); ctx.lineTo(width, centerY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(centerX, 0); ctx.lineTo(centerX, height); ctx.stroke();
}

function drawPoint(x, y, color, label) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '12px Inter, sans-serif';
    ctx.shadowColor = 'black'; ctx.shadowBlur = 4;
    ctx.fillText(label, x + 8, y - 8);
    ctx.restore();
}

function drawFunction(width, height, centerX, centerY) {
    let activeFunctions = 0;

    inputs.forEach(inputObj => {
        const expression = inputObj.element.value.trim();
        if (!expression) return;

        const evaluateFunc = createEvaluator(expression);
        if (!evaluateFunc) {
            inputObj.element.style.color = '#ff5252';
            return;
        }
        inputObj.element.style.color = 'var(--text-color)';
        activeFunctions++;

        ctx.strokeStyle = inputObj.color;
        ctx.lineWidth = 3;

        // Y-Intercept (x=0)
        try {
            const yInt = evaluateFunc(0);
            if (isFinite(yInt)) {
                const screenY = centerY - (yInt * state.scale);
                if (screenY >= -50 && screenY <= height + 50) {
                    drawPoint(centerX, screenY, inputObj.color, `${yInt.toFixed(2)}`);
                }
            }
        } catch (e) { }

        // Adaptive sampling for better curve quality
        const points = [];
        const clampY = (y) => Math.max(-height * 3, Math.min(height * 3, y));

        for (let pixelX = 0; pixelX < width; pixelX += 0.5) {
            const mathX = (pixelX - centerX) / state.scale;
            const nextMathX = ((pixelX + 0.5) - centerX) / state.scale;

            let mathY;
            try {
                mathY = evaluateFunc(mathX);
            } catch (err) {
                points.push({ x: pixelX, y: null, isValid: false });
                continue;
            }

            // X-Intercept detection
            try {
                const nextMathY = evaluateFunc(nextMathX);
                if (isFinite(mathY) && isFinite(nextMathY)) {
                    if ((mathY >= 0 && nextMathY < 0) || (mathY <= 0 && nextMathY > 0) || mathY === 0) {
                        if (Math.abs(mathX) > 0.1) {
                            const fraction = Math.abs(mathY) / (Math.abs(mathY) + Math.abs(nextMathY));
                            const rootX = mathX + fraction * (nextMathX - mathX);
                            const screenX = pixelX + fraction * 0.5;
                            drawPoint(screenX, centerY, inputObj.color, `${rootX.toFixed(2)}`);
                        }
                    }
                }
            } catch (e) { }

            if (!isFinite(mathY)) {
                points.push({ x: pixelX, y: null, isValid: false });
                continue;
            }

            const pixelY = clampY(centerY - (mathY * state.scale));
            points.push({ x: pixelX, y: pixelY, isValid: true, mathY: mathY });
        }

        // Draw the function with smart discontinuity detection
        ctx.beginPath();
        let pathStarted = false;

        for (let i = 0; i < points.length; i++) {
            const point = points[i];

            if (!point.isValid) {
                if (pathStarted) {
                    ctx.stroke();
                    pathStarted = false;
                }
                continue;
            }

            if (!pathStarted) {
                ctx.beginPath();
                ctx.moveTo(point.x, point.y);
                pathStarted = true;
                continue;
            }

            const prevPoint = points[i - 1];
            if (!prevPoint.isValid) {
                ctx.beginPath();
                ctx.moveTo(point.x, point.y);
                pathStarted = true;
                continue;
            }

            // Detect discontinuities (like 1/x at x=0 or tan at π/2)
            const screenDist = Math.abs(point.y - prevPoint.y);
            const mathDist = Math.abs(point.mathY - prevPoint.mathY);

            // If the function jumps more than 2x screen height or has extreme gradient
            const isDiscontinuity = screenDist > height * 2 ||
                (mathDist > 100 && screenDist > height * 0.5);

            if (isDiscontinuity) {
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(point.x, point.y);
            } else {
                ctx.lineTo(point.x, point.y);
            }
        }

        if (pathStarted) {
            ctx.stroke();
        }
    });

    if (activeFunctions === 0 && inputs.some(i => i.element.value.trim())) {
        showStatus("No valid functions to plot", true);
    }
}

function draw() {
    const width = canvas.width;
    const height = canvas.height;
    ctx.fillStyle = '#0f1115';
    ctx.fillRect(0, 0, width, height);
    const centerX = width / 2 + state.offsetX;
    const centerY = height / 2 + state.offsetY;
    drawGrid(width, height, centerX, centerY);
    drawAxes(width, height, centerX, centerY);
    drawFunction(width, height, centerX, centerY);
    if (scaleDisplay) scaleDisplay.textContent = Math.round(state.scale);
}

window.addEventListener('resize', resizeCanvas);
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = 1 + (0.1 * (e.deltaY < 0 ? 1 : -1));
    const newScale = state.scale * factor;
    if (newScale > 10 && newScale < 10000) {
        const mouseX = e.clientX;
        const mouseY = e.clientY;
        const centerX = canvas.width / 2 + state.offsetX;
        const centerY = canvas.height / 2 + state.offsetY;
        const mathX = (mouseX - centerX) / state.scale;
        const mathY = (centerY - mouseY) / state.scale;
        state.scale = newScale;
        state.offsetX = mouseX - (mathX * state.scale) - canvas.width / 2;
        state.offsetY = (mouseY + (mathY * state.scale)) - canvas.height / 2;
        draw();
    }
});
canvas.addEventListener('mousedown', (e) => {
    state.isDragging = true;
    state.lastMouseX = e.clientX;
    state.lastMouseY = e.clientY;
    canvas.style.cursor = 'grabbing';
});
window.addEventListener('mouseup', () => { state.isDragging = false; canvas.style.cursor = 'crosshair'; });
window.addEventListener('mousemove', (e) => {
    if (state.isDragging) {
        state.offsetX += e.clientX - state.lastMouseX;
        state.offsetY += e.clientY - state.lastMouseY;
        state.lastMouseX = e.clientX;
        state.lastMouseY = e.clientY;
        draw();
    }
});
inputs.forEach(inp => {
    inp.element.addEventListener('keydown', (e) => { if (e.key === 'Enter') draw(); });
    inp.element.addEventListener('input', draw);
});
document.querySelectorAll('.btn-draw').forEach(btn => btn.addEventListener('click', draw));
document.querySelectorAll('.btn-clear').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const input = document.getElementById(e.target.getAttribute('data-target'));
        if (input) { input.value = ''; draw(); }
    });
});
if (typeof math === 'undefined') showStatus('Ready (Fallback Mode)'); else showStatus('Ready');
resizeCanvas();