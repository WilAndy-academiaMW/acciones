// ==========================================
// INDICADOR: HISTOGRAMA DE DELTA + DIVERGENCIAS
// ==========================================
window.deltaHistSeries = window.deltaHistSeries || null;

// Factor para agrandar las barras verticalmente (1 = normal, 1.5 = 50% más grandes)
const DELTA_SCALE_FACTOR = 1.5;

window.toggleDeltaHist = function() {
    // Si ya existe, lo eliminamos
    if (window.deltaHistSeries) {
        window.chart.removeSeries(window.deltaHistSeries);
        window.deltaHistSeries = null;
        console.log("❌ Histograma de Delta eliminado");
        return;
    }

    if (!window.seriesData || window.seriesData.length === 0) return;

    // 1. Crear el Histograma
    window.deltaHistSeries = window.chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'delta',
        lastValueVisible: false,
        priceLineVisible: false,
    });

    // 2. Escala del panel: menos margen superior = barras más altas
    window.chart.priceScale('delta').applyOptions({
        scaleMargins: { top: 0.6, bottom: 0 }, // antes 0.8 → ahora 0.6 (más espacio)
    });

    // 3. Calcular datos
    const histData = calcularDelta(window.seriesData);

    // 4. Pintar
    window.deltaHistSeries.setData(histData);
    console.log("✅ Histograma de Delta dibujado (sin SMA)");
};

function calcularDelta(datos) {
    let histData = [];
    let deltasParaMedia = [];

    for (let i = 0; i < datos.length; i++) {
        const vela = datos[i];
        if (vela.close === undefined) continue;

        // Calcular volumen y si es alcista o bajista
        const vol = (vela.volume && vela.volume > 0)
            ? vela.volume
            : (Math.abs(vela.close - vela.open) * 10) + 1;

        const esAlcista = vela.close >= vela.open;
        const deltaValue = esAlcista ? vol : -vol;

        // --- LÓGICA DE DIVERGENCIA (Simplificada) ---
        let esDivergencia = false;
        if (i > 3) {
            const velaAnt = datos[i - 3];
            const deltaAnt = deltasParaMedia[deltasParaMedia.length - 3] || 0;

            // Divergencia Bajista: Precio sube, Delta baja
            if (vela.high > velaAnt.high && deltaValue < deltaAnt && esAlcista) {
                esDivergencia = true;
            }
            // Divergencia Alcista: Precio baja, Delta sube
            if (vela.low < velaAnt.low && deltaValue > deltaAnt && !esAlcista) {
                esDivergencia = true;
            }
        }

        // Color: naranja si hay divergencia, verde/rojo normal si no
        let colorBarra;
        if (esDivergencia) {
            colorBarra = '#f97316'; // Naranja brillante
        } else {
            colorBarra = esAlcista
                ? 'rgba(38, 166, 154, 0.6)'
                : 'rgba(239, 83, 80, 0.6)';
        }

        histData.push({
            time: vela.time,
            value: deltaValue * DELTA_SCALE_FACTOR, // 👈 barras más grandes
            color: colorBarra
        });

        // Guardamos el delta "real" (sin factor) solo para la lógica de divergencia
        deltasParaMedia.push(deltaValue);
    }

    return histData;
}