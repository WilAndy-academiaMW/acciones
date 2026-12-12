// =============================================================================
// INDICADOR: VOLUMEN EN VENTANA PROPIA (MÁS ARRIBA + PICOS CONTROLADOS)
// =============================================================================

window.volumenSeries = window.volumenSeries || null;
window.volumenActivo = window.volumenActivo || false;

const ESCALA_VOLUMEN_ID = 'volumen_panel';

function configurarEscalasPanelVolumen(activo) {
    if (!window.chart) return;

    // Deja espacio libre en la parte baja para el panel de volumen subido
    window.chart.priceScale('right').applyOptions({
        scaleMargins: activo
            ? { top: 0.04, bottom: 0.40 }
            : { top: 0.08, bottom: 0.08 }
    });

    // Panel de volumen más arriba (entre 60% y 84% de la altura del gráfico)
    window.chart.priceScale(ESCALA_VOLUMEN_ID).applyOptions({
        scaleMargins: {
            top: 0.60,
            bottom: 0.16
        },
        mode: 0,
        borderVisible: true,
        entireTextOnly: false
    });
}

function calcularVolumenPanel(datos) {
    if (!Array.isArray(datos) || datos.length === 0) return [];

    // 1. Extraer volúmenes base válidos
    const bases = datos.map(vela => {
        if (!vela || vela.close === undefined || vela.open === undefined) return 0;
        const open = Number(vela.open);
        const close = Number(vela.close);
        let vol = Number(vela.volume);
        if (!Number.isFinite(vol) || vol <= 0) {
            vol = (Math.abs(close - open) * 10) + 1;
        }
        return vol;
    }).filter(v => v > 0);

    if (bases.length === 0) return [];

    // 2. Calcular promedio para limitar picos extremos (ej. máximo 3.2x el promedio)
    const promedio = bases.reduce((acc, v) => acc + v, 0) / bases.length;
    const topeSuave = promedio * 3.2;

    const volData = [];

    for (let i = 0; i < datos.length; i++) {
        const vela = datos[i];
        if (!vela || vela.close === undefined || vela.open === undefined || vela.time === undefined) {
            continue;
        }

        const open = Number(vela.open);
        const close = Number(vela.close);
        const esAlcista = close >= open;

        let volBruto = Number(vela.volume);
        if (!Number.isFinite(volBruto) || volBruto <= 0) {
            volBruto = (Math.abs(close - open) * 10) + 1;
        }

        // Compresión suave: evita que un pico gigante aplaste el resto,
        // pero conserva la diferencia visual entre volumen normal y volumen fuerte
        const volLimitado = Math.min(volBruto, topeSuave);
        const volEscala = Math.pow(volLimitado, 0.72);
        const esPicoFuerte = volBruto >= promedio * 1.8;

        volData.push({
            time: vela.time,
            value: volEscala,
            color: esAlcista
                ? (esPicoFuerte ? '#00e676' : 'rgba(38, 166, 154, 0.65)')
                : (esPicoFuerte ? '#ff5252' : 'rgba(239, 83, 80, 0.65)')
        });
    }

    return volData;
}

window.refrescarVolumenPanel = function() {
    if (!window.volumenActivo || !window.volumenSeries || !window.seriesData) return;
    window.volumenSeries.setData(calcularVolumenPanel(window.seriesData));
};

window.toggleVolumen = function() {
    if (!window.chart) {
        console.warn("⚠️ window.chart no está disponible.");
        return;
    }

    if (window.volumenSeries || window.volumenActivo) {
        if (window.volumenSeries) {
            window.chart.removeSeries(window.volumenSeries);
            window.volumenSeries = null;
        }
        window.volumenActivo = false;
        configurarEscalasPanelVolumen(false);
        console.log("❌ Volumen eliminado");
        return;
    }

    if (!Array.isArray(window.seriesData) || window.seriesData.length === 0) {
        console.warn("⚠️ No hay datos de velas cargadas para Volumen.");
        return;
    }

    window.volumenSeries = window.chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: ESCALA_VOLUMEN_ID,
        lastValueVisible: false,
        priceLineVisible: false
    });

    window.volumenActivo = true;
    configurarEscalasPanelVolumen(true);
    window.volumenSeries.setData(calcularVolumenPanel(window.seriesData));
    console.log("✅ Volumen subido y con control de picos dibujado");
};

const esperarGraficoVolumen = setInterval(() => {
    if (window.candlestickSeries && typeof window.candlestickSeries.setData === 'function' && !window.__volumenHooked) {
        window.__volumenHooked = true;
        clearInterval(esperarGraficoVolumen);

        const oldSetDataVol = window.candlestickSeries.setData;
        window.candlestickSeries.setData = function(data) {
            const res = oldSetDataVol.call(this, data);

            if (window.volumenActivo) {
                setTimeout(() => {
                    window.refrescarVolumenPanel();
                }, 150);
            }
            return res;
        };

        console.log("✅ [Volumen] Enganchado al gráfico.");
    }
}, 100);