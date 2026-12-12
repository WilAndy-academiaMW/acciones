// =============================================================================
// MACD - EJE VISIBLE EN EL LADO IZQUIERDO + ACTUALIZACIÓN AUTOMÁTICA (LWC v4)
// =============================================================================

window.macdActivo = window.macdActivo || false;
window.macdSeries = window.macdSeries || null;
window.macdSignalSeries = window.macdSignalSeries || null;
window.macdHistSeries = window.macdHistSeries || null;
window.macdFast = window.macdFast || 12;
window.macdSlow = window.macdSlow || 26;
window.macdSignal = window.macdSignal || 9;

const ESCALA_MACD_ID = 'left';

function configurarEscalasMACD(activo) {
    if (!window.chart) return;

    if (activo) {
        window.chart.applyOptions({
            rightPriceScale: {
                visible: true,
                borderColor: '#485c7b',
                autoScale: true,
                scaleMargins: { top: 0.04, bottom: 0.32 }
            },
            leftPriceScale: {
                visible: true,
                borderColor: '#485c7b',
                autoScale: true,
                scaleMargins: { top: 0.72, bottom: 0.02 }
            }
        });
    } else if (!window.rsiActivo) {
        window.chart.applyOptions({
            rightPriceScale: {
                visible: true,
                borderColor: '#485c7b',
                autoScale: true,
                scaleMargins: { top: 0.1, bottom: 0.1 }
            },
            leftPriceScale: {
                visible: false
            }
        });
    }
}

function asegurarSeriesMACD() {
    if (!window.chart) return false;

    configurarEscalasMACD(true);

    if (!window.macdHistSeries) {
        window.macdHistSeries = window.chart.addHistogramSeries({
            color: '#26a69a',
            priceScaleId: ESCALA_MACD_ID,
            title: 'Hist',
            priceLineVisible: false,
            lastValueVisible: false
        });
    }

    if (!window.macdSeries) {
        window.macdSeries = window.chart.addLineSeries({
            color: '#2196F3',
            lineWidth: 2,
            priceScaleId: ESCALA_MACD_ID,
            title: 'MACD',
            priceLineVisible: false,
            lastValueVisible: true
        });
    }

    if (!window.macdSignalSeries) {
        window.macdSignalSeries = window.chart.addLineSeries({
            color: '#FF5252',
            lineWidth: 2,
            priceScaleId: ESCALA_MACD_ID,
            title: 'Signal',
            priceLineVisible: false,
            lastValueVisible: false
        });
    }

    return true;
}

window.refrescarMACD = function(
    datosExternos = null,
    fast = window.macdFast,
    slow = window.macdSlow,
    signal = window.macdSignal
) {
    if (!window.macdActivo || !window.chart) return;

    const fuente = Array.isArray(datosExternos) && datosExternos.length > 0
        ? datosExternos
        : window.seriesData;

    if (!Array.isArray(fuente) || fuente.length === 0) return;

    const { macdData, signalData, histData } = calcularLogicaMCDE(fuente, fast, slow, signal);
    if (macdData.length === 0) return;

    if (!asegurarSeriesMACD()) return;

    window.macdSeries.setData(macdData);
    window.macdSignalSeries.setData(signalData);
    window.macdHistSeries.setData(histData);
};

window.toggleMCDE = function(fast = 12, slow = 26, signal = 9) {
    window.macdFast = fast;
    window.macdSlow = slow;
    window.macdSignal = signal;

    if (window.macdActivo) {
        window.desactivarMACD();
        return;
    }

    if (!Array.isArray(window.seriesData) || window.seriesData.length === 0) {
        console.warn('⚠️ No hay datos para calcular el MACD');
        return;
    }

    const { macdData } = calcularLogicaMCDE(window.seriesData, fast, slow, signal);
    if (macdData.length === 0) {
        console.warn('⚠️ No hay suficientes datos para el MACD');
        return;
    }

    window.macdActivo = true;
    window.refrescarMACD(window.seriesData, fast, slow, signal);
    console.log('✅ MACD activado con eje izquierdo y actualización automática.');
};

// Lógica matemática
function calcularLogicaMCDE(data, fast, slow, signal) {
    const validData = data.filter(d => d && d.close !== undefined && d.close !== null && d.time !== undefined);
    if (validData.length < slow) return { macdData: [], signalData: [], histData: [] };

    const prices = validData.map(d => Number(d.close));

    const calcEMA = (arr, period) => {
        const k = 2 / (period + 1);
        const out = [arr[0]];
        for (let i = 1; i < arr.length; i++) {
            out.push(arr[i] * k + out[i - 1] * (1 - k));
        }
        return out;
    };

    const emaFast = calcEMA(prices, fast);
    const emaSlow = calcEMA(prices, slow);
    const macdLine = emaFast.map((f, i) => f - emaSlow[i]);
    const signalLine = calcEMA(macdLine, signal);

    const macdData = [];
    const signalData = [];
    const histData = [];

    for (let i = 0; i < validData.length; i++) {
        const time = validData[i].time;
        const macd = macdLine[i];
        const sig = signalLine[i];
        const hist = macd - sig;
        const prevHist = i > 0 ? (macdLine[i - 1] - signalLine[i - 1]) : 0;

        const color = hist > 0
            ? (hist >= prevHist ? '#26a69a' : '#b2dfdb')
            : (hist <= prevHist ? '#ef5350' : '#ffcdd2');

        macdData.push({ time, value: macd });
        signalData.push({ time, value: sig });
        histData.push({ time, value: hist, color });
    }

    return { macdData, signalData, histData };
}

window.desactivarMACD = function() {
    if (window.macdSeries && window.chart) {
        try { window.chart.removeSeries(window.macdSeries); } catch (_) {}
        window.macdSeries = null;
    }
    if (window.macdSignalSeries && window.chart) {
        try { window.chart.removeSeries(window.macdSignalSeries); } catch (_) {}
        window.macdSignalSeries = null;
    }
    if (window.macdHistSeries && window.chart) {
        try { window.chart.removeSeries(window.macdHistSeries); } catch (_) {}
        window.macdHistSeries = null;
    }

    window.macdActivo = false;
    configurarEscalasMACD(false);
    console.log('🧹 MACD removido del gráfico.');
};

// Enganche automático al cambiar de activo o temporalidad
function engancharMACDVelas() {
    if (!window.candlestickSeries || typeof window.candlestickSeries.setData !== 'function') {
        return false;
    }

    if (!window.__macdHookedSeries || window.__macdHookedSeries !== window.candlestickSeries) {
        window.__macdHookedSeries = window.candlestickSeries;
        const originalSetData = window.candlestickSeries.setData.bind(window.candlestickSeries);

        window.candlestickSeries.setData = function(data) {
            const res = originalSetData(data);

            if (window.macdActivo) {
                const nuevasVelas = Array.isArray(data) && data.length > 0 ? data : window.seriesData;
                setTimeout(() => {
                    window.refrescarMACD(nuevasVelas);
                }, 60);
            }

            return res;
        };
    }

    return true;
}

const intervaloMACD = setInterval(() => {
    if (engancharMACDVelas()) {
        clearInterval(intervaloMACD);
        console.log('✅ [MACD] Enganchado a cambios de activo y temporalidad.');
    }
}, 100);