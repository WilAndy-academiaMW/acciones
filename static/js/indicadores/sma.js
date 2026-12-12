// =============================================================================
// INDICADOR: TRIPLE MEDIA (20, 50, 200) - ACTUALIZACIÓN AUTOMÁTICA (LWC v4)
// - Pinta las 3 medias juntas (20, 50 y 200) por defecto en SMA (o EMA si indicas 'EMA')
// - Recalcula automáticamente las 3 series al cambiar de activo o temporalidad
// =============================================================================

window.emaActivo = window.emaActivo || false;
window.smaSeries20 = window.smaSeries20 || null;
window.smaSeries50 = window.smaSeries50 || null;
window.smaSeries200 = window.smaSeries200 || null;
window.smaPeriodos = window.smaPeriodos || [20, 50, 200];
window.smaTipo = window.smaTipo || 'SMA'; // 'SMA' o 'EMA'

const COLORES_TRIPLE_MA = {
    20: '#f59e0b',   // Ámbar / naranja
    50: '#38bdf8',   // Azul cielo
    200: '#a855f7'   // Morado
};

function calcularSMA(velas, periodo) {
    const p = Math.max(1, parseInt(periodo, 10) || 20);
    if (!Array.isArray(velas) || velas.length < p) return [];

    const out = [];
    let suma = 0;

    for (let i = 0; i < velas.length; i++) {
        const vela = velas[i];
        if (!vela || vela.time === undefined) continue;
        const close = Number(vela.close);
        if (!Number.isFinite(close)) continue;

        suma += close;
        if (i >= p) {
            const prevClose = Number(velas[i - p] && velas[i - p].close);
            if (Number.isFinite(prevClose)) suma -= prevClose;
        }
        if (i >= p - 1) {
            out.push({ time: vela.time, value: suma / p });
        }
    }

    return out;
}

function calcularEMA(velas, periodo) {
    const p = Math.max(1, parseInt(periodo, 10) || 20);
    if (!Array.isArray(velas) || velas.length < p) return [];

    const validas = velas
        .filter(v => v && v.time !== undefined && Number.isFinite(Number(v.close)))
        .map(v => ({ time: v.time, close: Number(v.close) }));

    if (validas.length < p) return [];

    const k = 2 / (p + 1);
    let sumaInicial = 0;
    for (let i = 0; i < p; i++) {
        sumaInicial += validas[i].close;
    }

    let emaPrev = sumaInicial / p;
    const out = [{ time: validas[p - 1].time, value: emaPrev }];

    for (let i = p; i < validas.length; i++) {
        emaPrev = (validas[i].close * k) + (emaPrev * (1 - k));
        out.push({ time: validas[i].time, value: emaPrev });
    }

    return out;
}

function calcularSerieMA(velas, periodo, tipo = 'SMA') {
    return tipo === 'EMA'
        ? calcularEMA(velas, periodo)
        : calcularSMA(velas, periodo);
}

function crearOActualizarLineaMA(serieActual, periodo, tipo, colorDefecto) {
    if (!window.chart) return null;
    const titulo = `${tipo} ${periodo}`;
    const color = COLORES_TRIPLE_MA[periodo] || colorDefecto;

    if (!serieActual) {
        return window.chart.addLineSeries({
            color,
            lineWidth: periodo === 200 ? 2 : 1.5,
            priceScaleId: 'right',
            lastValueVisible: false,
            priceLineVisible: false,
            crosshairMarkerVisible: false,
            title: titulo
        });
    }

    serieActual.applyOptions({
        color,
        lineWidth: periodo === 200 ? 2 : 1.5,
        title: titulo
    });
    return serieActual;
}

function asegurarSeriesTripleMA(tipo = window.smaTipo) {
    if (!window.chart) return false;

    const [p1, p2, p3] = window.smaPeriodos;
    window.smaSeries20 = crearOActualizarLineaMA(window.smaSeries20, p1, tipo, '#f59e0b');
    window.smaSeries50 = crearOActualizarLineaMA(window.smaSeries50, p2, tipo, '#38bdf8');
    window.smaSeries200 = crearOActualizarLineaMA(window.smaSeries200, p3, tipo, '#a855f7');

    return Boolean(window.smaSeries20 && window.smaSeries50 && window.smaSeries200);
}

window.refrescarEMA = function(datosExternos = null, periodos = window.smaPeriodos, tipo = window.smaTipo) {
    if (!window.emaActivo || !window.chart) return;

    if (Array.isArray(periodos) && periodos.length >= 3) {
        window.smaPeriodos = periodos;
    }
    window.smaTipo = tipo;

    const fuente = Array.isArray(datosExternos) && datosExternos.length > 0
        ? datosExternos
        : window.seriesData;

    if (!Array.isArray(fuente) || fuente.length === 0) return;
    if (!asegurarSeriesTripleMA(tipo)) return;

    const [p1, p2, p3] = window.smaPeriodos;
    const d1 = calcularSerieMA(fuente, p1, tipo);
    const d2 = calcularSerieMA(fuente, p2, tipo);
    const d3 = calcularSerieMA(fuente, p3, tipo);

    if (window.smaSeries20) window.smaSeries20.setData(d1);
    if (window.smaSeries50) window.smaSeries50.setData(d2);
    if (window.smaSeries200) window.smaSeries200.setData(d3);
};

window.desactivarEMA = function() {
    const series = [window.smaSeries20, window.smaSeries50, window.smaSeries200];
    series.forEach(s => {
        if (s && window.chart) {
            try { window.chart.removeSeries(s); } catch (_) {}
        }
    });

    window.smaSeries20 = null;
    window.smaSeries50 = null;
    window.smaSeries200 = null;
    window.emaActivo = false;
    console.log("🧹 Triple media (20, 50, 200) removida del gráfico.");
};

window.toggleEMA = function(periodos = [20, 50, 200], tipo = 'SMA') {
    const listaPeriodos = Array.isArray(periodos) ? periodos : [20, 50, 200];

    if (window.emaActivo && window.smaTipo === tipo) {
        window.desactivarEMA();
        return;
    }

    if (!Array.isArray(window.seriesData) || window.seriesData.length === 0) {
        console.warn("⚠️ No hay datos de velas cargadas para calcular las medias.");
        return;
    }

    window.emaActivo = true;
    window.smaPeriodos = listaPeriodos;
    window.smaTipo = tipo;
    window.refrescarEMA(window.seriesData, listaPeriodos, tipo);
    console.log(`✅ Triple ${tipo} (${listaPeriodos.join(', ')}) activada con actualización automática.`);
};

window.toggleSMA = function(periodos = [20, 50, 200]) {
    window.toggleEMA(periodos, 'SMA');
};

// Enganche automático al cambiar de activo o temporalidad
function engancharTripleMAAVelas() {
    if (!window.candlestickSeries || typeof window.candlestickSeries.setData !== 'function') {
        return false;
    }

    if (!window.__tripleMAHookedSeries || window.__tripleMAHookedSeries !== window.candlestickSeries) {
        window.__tripleMAHookedSeries = window.candlestickSeries;
        const originalSetData = window.candlestickSeries.setData.bind(window.candlestickSeries);

        window.candlestickSeries.setData = function(data) {
            const res = originalSetData(data);

            if (window.emaActivo) {
                const nuevasVelas = Array.isArray(data) && data.length > 0 ? data : window.seriesData;
                setTimeout(() => {
                    window.refrescarEMA(nuevasVelas);
                }, 60);
            }

            return res;
        };
    }

    return true;
}

const intervaloTripleMA = setInterval(() => {
    if (engancharTripleMAAVelas()) {
        clearInterval(intervaloTripleMA);
        console.log("✅ [Triple MA 20/50/200] Enganchada a cambios de activo y temporalidad.");
    }
}, 100);