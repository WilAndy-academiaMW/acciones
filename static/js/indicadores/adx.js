// =============================================================================
// ADX PRO - EJE IZQUIERDO + ACTUALIZACIÓN AUTOMÁTICA (LWC v4)
// =============================================================================

window.adxActivo = window.adxActivo || false;
window.adxSeries = window.adxSeries || null;
window.plusDISeries = window.plusDISeries || null;
window.minusDISeries = window.minusDISeries || null;
window.adxPeriodo = window.adxPeriodo || 14;

const ESCALA_ADX_ID = 'left';

function configurarEscalasADX(activo) {
    if (!window.chart) return;

    if (activo) {
        window.chart.applyOptions({
            rightPriceScale: {
                visible: true,
                borderColor: '#485c7b',
                autoScale: true,
                scaleMargins: { top: 0.04, bottom: 0.30 }
            },
            leftPriceScale: {
                visible: true,
                borderColor: '#485c7b',
                autoScale: true,
                scaleMargins: { top: 0.75, bottom: 0.02 }
            }
        });
    } else if (!window.rsiActivo && !window.macdActivo) {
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

function asegurarSeriesADX() {
    if (!window.chart) return false;

    configurarEscalasADX(true);

    if (!window.adxSeries) {
        window.adxSeries = window.chart.addLineSeries({
            color: '#ffffff',
            lineWidth: 3,
            priceScaleId: ESCALA_ADX_ID,
            title: 'ADX',
            priceLineVisible: false,
            lastValueVisible: true
        });
    }

    if (!window.plusDISeries) {
        window.plusDISeries = window.chart.addLineSeries({
            color: '#26a69a',
            lineWidth: 1.5,
            priceScaleId: ESCALA_ADX_ID,
            title: '+DI',
            priceLineVisible: false,
            lastValueVisible: false
        });
    }

    if (!window.minusDISeries) {
        window.minusDISeries = window.chart.addLineSeries({
            color: '#ef5350',
            lineWidth: 1.5,
            priceScaleId: ESCALA_ADX_ID,
            title: '-DI',
            priceLineVisible: false,
            lastValueVisible: false
        });
    }

    return true;
}

window.refrescarADX = function(datosExternos = null, period = window.adxPeriodo) {
    if (!window.adxActivo || !window.chart) return;

    const fuente = Array.isArray(datosExternos) && datosExternos.length > 0
        ? datosExternos
        : window.seriesData;

    if (!Array.isArray(fuente) || fuente.length === 0) return;

    const { resultsADX, resultsPlusDI, resultsMinusDI } = calcularLogicaADX(fuente, period);
    if (resultsADX.length === 0 && resultsPlusDI.length === 0) return;

    if (!asegurarSeriesADX()) return;

    window.adxSeries.setData(resultsADX);
    window.plusDISeries.setData(resultsPlusDI);
    window.minusDISeries.setData(resultsMinusDI);
};

window.toggleADX = function(period = 14) {
    window.adxPeriodo = period;

    if (window.adxActivo) {
        window.desactivarADX();
        return;
    }

    if (!Array.isArray(window.seriesData) || window.seriesData.length === 0) {
        console.warn('⚠️ No hay datos para calcular el ADX');
        return;
    }

    const { resultsADX, resultsPlusDI } = calcularLogicaADX(window.seriesData, period);
    if (resultsADX.length === 0 && resultsPlusDI.length === 0) {
        console.warn('⚠️ No hay suficientes datos para el ADX');
        return;
    }

    window.adxActivo = true;
    window.refrescarADX(window.seriesData, period);
    console.log('✅ ADX PRO activado con eje izquierdo y actualización automática.');
};

// LÓGICA MATEMÁTICA COMPLETA
function calcularLogicaADX(data, period) {
    const validData = data.filter(d =>
        d &&
        d.time !== undefined &&
        d.high !== undefined &&
        d.low !== undefined &&
        (d.close !== undefined || d.value !== undefined)
    );
    if (validData.length < period * 2) return { resultsADX: [], resultsPlusDI: [], resultsMinusDI: [] };

    const tr = [], plusDM = [], minusDM = [];
    for (let i = 1; i < validData.length; i++) {
        const high = Number(validData[i].high);
        const low = Number(validData[i].low);
        const prevHigh = Number(validData[i - 1].high);
        const prevLow = Number(validData[i - 1].low);
        const prevClose = Number(validData[i - 1].close !== undefined ? validData[i - 1].close : validData[i - 1].value);

        const upMove = high - prevHigh;
        const downMove = prevLow - low;
        plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
        minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);

        const tr1 = high - low;
        const tr2 = Math.abs(high - prevClose);
        const tr3 = Math.abs(low - prevClose);
        tr.push(Math.max(tr1, tr2, tr3));
    }

    let smoothTR = 0, smoothPlusDM = 0, smoothMinusDM = 0;
    for (let i = 0; i < period; i++) {
        smoothTR += tr[i];
        smoothPlusDM += plusDM[i];
        smoothMinusDM += minusDM[i];
    }

    const resultsADX = [], resultsPlusDI = [], resultsMinusDI = [], dxValues = [];
    for (let i = period; i < tr.length; i++) {
        smoothTR = smoothTR - (smoothTR / period) + tr[i];
        smoothPlusDM = smoothPlusDM - (smoothPlusDM / period) + plusDM[i];
        smoothMinusDM = smoothMinusDM - (smoothMinusDM / period) + minusDM[i];

        const pDI = smoothTR === 0 ? 0 : (smoothPlusDM / smoothTR) * 100;
        const mDI = smoothTR === 0 ? 0 : (smoothMinusDM / smoothTR) * 100;
        const dx = (pDI + mDI) === 0 ? 0 : (Math.abs(pDI - mDI) / (pDI + mDI)) * 100;

        const time = validData[i + 1] ? validData[i + 1].time : validData[i].time;
        resultsPlusDI.push({ time, value: pDI });
        resultsMinusDI.push({ time, value: mDI });
        dxValues.push(dx);

        if (dxValues.length >= period) {
            const adx = dxValues.slice(-period).reduce((a, b) => a + b, 0) / period;
            resultsADX.push({ time, value: adx });
        }
    }

    return { resultsADX, resultsPlusDI, resultsMinusDI };
}

window.desactivarADX = function() {
    if (window.adxSeries && window.chart) {
        try { window.chart.removeSeries(window.adxSeries); } catch (_) {}
        window.adxSeries = null;
    }
    if (window.plusDISeries && window.chart) {
        try { window.chart.removeSeries(window.plusDISeries); } catch (_) {}
        window.plusDISeries = null;
    }
    if (window.minusDISeries && window.chart) {
        try { window.chart.removeSeries(window.minusDISeries); } catch (_) {}
        window.minusDISeries = null;
    }

    window.adxActivo = false;
    configurarEscalasADX(false);
    console.log('🧹 ADX removido del gráfico.');
};

// Enganche automático al cambiar de activo o temporalidad
function engancharADXVelas() {
    if (!window.candlestickSeries || typeof window.candlestickSeries.setData !== 'function') {
        return false;
    }

    if (!window.__adxHookedSeries || window.__adxHookedSeries !== window.candlestickSeries) {
        window.__adxHookedSeries = window.candlestickSeries;
        const originalSetData = window.candlestickSeries.setData.bind(window.candlestickSeries);

        window.candlestickSeries.setData = function(data) {
            const res = originalSetData(data);

            if (window.adxActivo) {
                const nuevasVelas = Array.isArray(data) && data.length > 0 ? data : window.seriesData;
                setTimeout(() => {
                    window.refrescarADX(nuevasVelas);
                }, 60);
            }

            return res;
        };
    }

    return true;
}

const intervaloADX = setInterval(() => {
    if (engancharADXVelas()) {
        clearInterval(intervaloADX);
        console.log('✅ [ADX] Enganchado a cambios de activo y temporalidad.');
    }
}, 100);