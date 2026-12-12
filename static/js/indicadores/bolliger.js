// =============================================================================
// INDICADOR: BANDAS DE BOLLINGER (BB) - ACTUALIZACIÓN AUTOMÁTICA (LWC v4)
// =============================================================================

window.bbActivo = window.bbActivo || false;
window.bbUpperSeries = window.bbUpperSeries || null;
window.bbMiddleSeries = window.bbMiddleSeries || null;
window.bbLowerSeries = window.bbLowerSeries || null;
window.bbPeriodo = window.bbPeriodo || 20;
window.bbMult = window.bbMult || 2;

function calcularBollinger(data, period = 20, stdDevMultiplier = 2) {
    if (!Array.isArray(data) || data.length < period) {
        return { upperData: [], middleData: [], lowerData: [] };
    }

    const upperData = [];
    const middleData = [];
    const lowerData = [];

    for (let i = period - 1; i < data.length; i++) {
        const velaActual = data[i];
        if (!velaActual || velaActual.time === undefined) continue;

        const slice = data.slice(i - period + 1, i + 1);
        const closes = slice
            .map(d => Number(d && d.close))
            .filter(c => Number.isFinite(c));

        if (closes.length < period) continue;

        const sma = closes.reduce((a, b) => a + b, 0) / period;
        const variance = closes.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / period;
        const stdDev = Math.sqrt(variance);

        const time = velaActual.time;
        upperData.push({ time, value: sma + (stdDevMultiplier * stdDev) });
        middleData.push({ time, value: sma });
        lowerData.push({ time, value: sma - (stdDevMultiplier * stdDev) });
    }

    return { upperData, middleData, lowerData };
}

function asegurarSeriesBB() {
    if (!window.chart) return false;

    const lineOptions = {
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
    };

    if (!window.bbUpperSeries) {
        window.bbUpperSeries = window.chart.addLineSeries({
            ...lineOptions, color: '#2196f3', lineWidth: 1
        });
    }
    if (!window.bbMiddleSeries) {
        window.bbMiddleSeries = window.chart.addLineSeries({
            ...lineOptions, color: '#ff9800', lineWidth: 1, lineStyle: 2
        });
    }
    if (!window.bbLowerSeries) {
        window.bbLowerSeries = window.chart.addLineSeries({
            ...lineOptions, color: '#2196f3', lineWidth: 1
        });
    }

    return true;
}

window.refrescarBB = function(
    datosExternos = null,
    period = window.bbPeriodo,
    stdDevMultiplier = window.bbMult
) {
    if (!window.bbActivo || !window.chart) return;

    const fuente = Array.isArray(datosExternos) && datosExternos.length > 0
        ? datosExternos
        : window.seriesData;

    if (!Array.isArray(fuente) || fuente.length < period) return;

    const { upperData, middleData, lowerData } = calcularBollinger(fuente, period, stdDevMultiplier);
    if (!upperData.length) return;

    if (!asegurarSeriesBB()) return;

    window.bbUpperSeries.setData(upperData);
    window.bbMiddleSeries.setData(middleData);
    window.bbLowerSeries.setData(lowerData);
};

window.toggleBB = function(period = 20, stdDevMultiplier = 2) {
    window.bbPeriodo = period;
    window.bbMult = stdDevMultiplier;

    if (window.bbActivo) {
        window.desactivarBB();
        return;
    }

    const data = window.seriesData;
    if (!Array.isArray(data) || data.length < period) {
        console.warn(`⚠️ No hay suficientes datos (mínimo ${period} necesarios para Bollinger).`);
        return;
    }

    window.bbActivo = true;
    window.refrescarBB(data, period, stdDevMultiplier);
    actualizarBotonBB(true);
    console.log("✅ Bandas de Bollinger activadas con actualización automática.");
};

window.desactivarBB = function() {
    if (window.bbUpperSeries && window.chart) {
        try { window.chart.removeSeries(window.bbUpperSeries); } catch (_) {}
        window.bbUpperSeries = null;
    }
    if (window.bbMiddleSeries && window.chart) {
        try { window.chart.removeSeries(window.bbMiddleSeries); } catch (_) {}
        window.bbMiddleSeries = null;
    }
    if (window.bbLowerSeries && window.chart) {
        try { window.chart.removeSeries(window.bbLowerSeries); } catch (_) {}
        window.bbLowerSeries = null;
    }
    window.bbActivo = false;
    actualizarBotonBB(false);
    console.log("🧹 Bandas de Bollinger removidas del gráfico.");
};

function actualizarBotonBB(activo) {
    const btn = document.getElementById('btnBB');
    if (!btn) return;
    btn.classList.toggle('bg-blue-600', activo);
    btn.classList.toggle('bg-gray-800', !activo);
}

// Enganche automático al cambiar de activo o temporalidad
function engancharBBVelas() {
    if (!window.candlestickSeries || typeof window.candlestickSeries.setData !== 'function') {
        return false;
    }

    if (!window.__bbHookedSeries || window.__bbHookedSeries !== window.candlestickSeries) {
        window.__bbHookedSeries = window.candlestickSeries;
        const originalSetData = window.candlestickSeries.setData.bind(window.candlestickSeries);

        window.candlestickSeries.setData = function(data) {
            const res = originalSetData(data);

            if (window.bbActivo) {
                const nuevasVelas = Array.isArray(data) && data.length > 0 ? data : window.seriesData;
                setTimeout(() => {
                    window.refrescarBB(nuevasVelas);
                }, 60);
            }

            return res;
        };
    }

    return true;
}

const intervaloBB = setInterval(() => {
    if (engancharBBVelas()) {
        clearInterval(intervaloBB);
        console.log("✅ [Bollinger] Enganchado a cambios de activo y temporalidad.");
    }
}, 100);

window.toggleBB = window.toggleBB;
window.desactivarBB = window.desactivarBB;